import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const USAGE = 'Usage: node .claude/skills/scope-page/collect.mjs <design folder> <ID> <n> [--status <s>] [--mr <n>]\n       node .claude/skills/scope-page/collect.mjs <design folder> --refresh-merged';
const STATUSES = ['todo', 'tests approved', 'in progress', 'review', 'done'];
const KINDS = [
  ['test', /(^|\/)(tests?|__tests__)\/|(^|\/)test_[^/]*$|[._-](test|spec)\.[^/.]+$/],
  ['docs', /(^|\/)docs\/|\.(md|mdx|rst|txt)$/i],
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();
}

function gitOk(...args) {
  return spawnSync('git', args, { stdio: 'ignore' }).status === 0;
}

function refOf(name) {
  return [name, `origin/${name}`].find(ref => gitOk('rev-parse', '--verify', '--quiet', `${ref}^{commit}`));
}

function defaultBranch() {
  const remote = spawnSync('git', ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], { encoding: 'utf8' }).stdout.trim();
  return remote.replace(/^origin\//, '') || ['main', 'master'].find(refOf);
}

function section(text, heading) {
  const body = text.split(/^## /m).find(chunk => chunk.startsWith(heading + '\n'));
  return body ? body.slice(heading.length + 1).trim() : '';
}

function tableRows(body) {
  const rows = body.split('\n').filter(line => line.trim().startsWith('|'))
    .map(line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim()));
  return rows.slice(1).filter(row => !/^[-: ]+$/.test(row[0]));
}

const unquote = cell => cell.replace(/^`|`$/g, '');

function testsOf(body) {
  return body.split('\n').map(line => line.match(/^- `([^`]+)`(?:\s*→\s*(.*))?/)).filter(Boolean)
    .map(m => ({ test: m[1], ts: m[2]?.match(/TS\d+/g) ?? [] }));
}

function readSlice(id, n) {
  const rel = `docs/epics/${id}/slices/${n}.md`;
  if (!fs.existsSync(rel)) fail(`collect.mjs: no slice file ${rel}`);
  const text = fs.readFileSync(rel, 'utf8');
  const field = name => text.match(new RegExp(`^- ${name}: (.*)$`, 'm'))?.[1];
  const branchLine = field('Branch');
  if (!branchLine) fail(`collect.mjs: ${rel} has no "- Branch:" line`);
  const placement = tableRows(section(text, 'Placement'));
  if (!placement.length) fail(`collect.mjs: ${rel} has no ## Placement table`);
  const [branch, stacked] = [...branchLine.matchAll(/`([^`]+)`/g)].map(m => m[1]);
  return {
    rel, branch, stacked,
    layer: field('Layer')?.split(' ')[0],
    stories: field('Stories covered'),
    includes: section(text, 'Expected behaviour'),
    doneWhen: testsOf(section(text, 'Tests')),
    placement: Object.fromEntries(placement.map(row => [unquote(row[1]), row[3]])),
  };
}

function resolveRefs(slice) {
  const head = refOf(slice.branch);
  if (!head) fail(`collect.mjs: branch ${slice.branch} (from ${slice.rel}) not found`);
  const stacked = slice.stacked && refOf(slice.stacked);
  const base = stacked ? slice.stacked : defaultBranch();
  const baseRef = stacked || (base && refOf(base));
  if (!baseRef) fail(`collect.mjs: no base branch for ${slice.branch}; set origin/HEAD or create main`);
  return { head, base, baseRef };
}

function parseCommit(chunk) {
  const [first, ...stats] = chunk.trim().split('\n');
  const [sha, at, subject] = first.split('\x1f');
  const nums = stats.filter(Boolean).map(line => line.split('\t'));
  const sum = i => nums.reduce((total, row) => total + (Number(row[i]) || 0), 0);
  return { sha, at, subject, add: sum(0), del: sum(1) };
}

function commitsOf(range) {
  return git('log', '--reverse', '--no-merges', '--no-renames', '--format=%x1e%h%x1f%aI%x1f%s', '--numstat', range)
    .split('\x1e').slice(1).map(parseCommit);
}

function phasesOf(commits, id, n) {
  const quoted = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const kinds = [
    ['tests', new RegExp(`\\badd slice ${n} tests\\b`, 'i')],
    ['approved', new RegExp(`^docs\\(${quoted}\\): approve slice ${n} tests\\b`)],
    ['built', new RegExp(`\\(${quoted} slice ${n}\\)$`)],
  ];
  let built = false;
  return commits.flatMap(c => {
    const kind = kinds.find(([, re]) => re.test(c.subject))?.[0] ?? (built ? 'fix' : null);
    built = built || kind === 'built';
    return kind ? [{ kind, at: c.at, sha: c.sha }] : [];
  });
}

function mapRows() {
  const file = '.claude/rules/architecture-map.md';
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  return tableRows(section(text, 'Map')).map(row => [row[0], [...row[1].matchAll(/`([^`]+)`/g)].map(m => m[1])]);
}

function rowOf(file, placement, map) {
  return placement[file] ?? map.find(([, globs]) => globs.some(glob => path.matchesGlob(file, glob)))?.[0] ?? 'Other';
}

function linesByRow(range, placement) {
  const added = new Set(git('diff', '--no-renames', '--name-only', '--diff-filter=A', range).split('\n'));
  const files = git('diff', '--no-renames', '--numstat', range).split('\n').filter(Boolean).map(line => line.split('\t'))
    .map(([add, del, file]) => ({ path: file, add: Number(add) || 0, del: Number(del) || 0, new: added.has(file) }));
  const map = mapRows();
  const rows = new Map();
  files.forEach(f => rows.set(rowOf(f.path, placement, map), [...(rows.get(rowOf(f.path, placement, map)) || []), f]));
  const kindOf = file => KINDS.find(([, re]) => re.test(file))?.[0] ?? 'code';
  const total = (list, key) => list.reduce((n, f) => n + f[key], 0);
  const added_by = kind => total(files.filter(f => kindOf(f.path) === kind), 'add');
  return {
    code: added_by('code'), test: added_by('test'), docs: added_by('docs'), del: total(files, 'del'),
    rows: [...rows].map(([row, list]) => ({ row, add: total(list, 'add'), del: total(list, 'del'), files: list })),
  };
}

function mrOf(value) {
  const n = String(value).replace(/\D/g, '');
  const remote = spawnSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).stdout.trim();
  const web = remote.replace(/\.git$/, '').replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\//, 'https://$1/').replace(/\/\/[^@/]+@/, '//');
  const github = /github\.com/.test(web);
  const mr = { mr: (github ? '#' : '!') + n };
  return web ? { ...mr, mr_url: `${web}${github ? '/pull/' : '/-/merge_requests/'}${n}` } : mr;
}

function readJson(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function collect(folder, id, n, opts) {
  if (!id || !n) fail(USAGE);
  if (opts.status && !STATUSES.includes(opts.status)) fail(`collect.mjs: unknown status ${opts.status} (use ${STATUSES.join(', ')})`);
  const slice = readSlice(id, n);
  const { head, base, baseRef } = resolveRefs(slice);
  const out = path.join(folder, '_build', 'progress', `${n}.json`);
  const old = readJson(out) || {};
  const commits = commitsOf(`${baseRef}..${head}`);
  const lines = linesByRow(`${baseRef}...${head}`, slice.placement);
  const progress = {
    ...old, slice: String(n), layer: slice.layer, status: opts.status ?? old.status ?? 'in progress',
    branch: slice.branch, base, head: git('rev-parse', '--short', head), updated: new Date().toISOString(),
    stories: slice.stories, includes: slice.includes, done_when: slice.doneWhen,
    commits, phases: phasesOf(commits, id, n), lines, ...(opts.mr ? mrOf(opts.mr) : {}),
  };
  writeJson(out, progress);
  const fileCount = lines.rows.reduce((total, row) => total + row.files.length, 0);
  console.log(`slice ${n} · ${progress.status} · ${fileCount} files · +${lines.code} −${lines.del} code`);
}

function mergedInto(head, refs) {
  return refs.some(ref => gitOk('merge-base', '--is-ancestor', head, ref));
}

function refreshMerged(folder) {
  const dir = path.join(folder, '_build', 'progress');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f)) : [];
  const all = files.map(f => [path.join(dir, f), readJson(path.join(dir, f))]);
  const branches = new Set(all.map(([, p]) => p.branch));
  const targets = [defaultBranch(), ...all.map(([, p]) => p.base).filter(base => base && !branches.has(base))];
  const refs = [...new Set(targets.filter(Boolean).flatMap(t => [t, `origin/${t}`]))].filter(ref => gitOk('rev-parse', '--verify', '--quiet', `${ref}^{commit}`));
  const merged = all.filter(([, p]) => p.status !== 'done' && p.head && mergedInto(p.head, refs));
  merged.forEach(([file, p]) => writeJson(file, { ...p, status: 'done', updated: new Date().toISOString() }));
  console.log(`refresh-merged: ${merged.length} of ${all.length} slices marked done${merged.map(([, p]) => ' · ' + p.slice).join('')}`);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { status: { type: 'string' }, mr: { type: 'string' }, 'refresh-merged': { type: 'boolean' } },
});
const [folderArg, id, n] = positionals;
if (!folderArg) fail(USAGE);
const folder = path.resolve(folderArg);
process.chdir(git('rev-parse', '--show-toplevel'));
if (values['refresh-merged']) refreshMerged(folder);
else collect(folder, id, n, values);

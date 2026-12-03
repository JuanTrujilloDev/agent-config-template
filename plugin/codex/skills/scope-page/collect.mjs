import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const USAGE = 'Usage: node .claude/skills/scope-page/collect.mjs <design folder> <ID> <n> [--status <s>] [--mr <n>]\n       node .claude/skills/scope-page/collect.mjs <design folder> --refresh-merged';
const STATUSES = ['todo', 'tests approved', 'in progress', 'review', 'done'];
const FILE_KINDS = [
  ['test', /(^|\/)(tests?|__tests__)\/|(^|\/)test_[^/]*$|[._-](test|spec)\.[^/.]+$/],
  ['docs', /(^|\/)docs\/|\.(md|mdx|rst|txt)$/i],
];
const SHOT = /^(.+?)-(\d+)-(\d+)(?:-(.+))?\.(jpe?g|png|webp)$/i;
const SHOT_WARN_BYTES = 300 * 1024;
const MIGRATION = /(^|\/)migrations\/(\d{4}_\w+)\.py$/;
const actionMethod = line => line.match(/methods\s*=\s*\[\s*["'](\w+)/)?.[1] ?? 'get';
const ROUTES = [
  { re: /\b(?:re_)?path\(\s*r?["']([^"']*)["']/, method: () => 'GET', path: m => m[1] },
  { re: /@action\(.*url_path\s*=\s*["']([^"']+)["']/, method: (m, line) => actionMethod(line).toUpperCase(), path: m => m[1] },
  { re: /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)/, method: m => m[1].toUpperCase(), path: m => m[2] },
];
const JSON_REPORTS = [
  { matches: data => 'numPassedTests' in data, counts: data => ({ passed: data.numPassedTests, failed: data.numFailedTests, skipped: data.numPendingTests + (data.numTodoTests ?? 0) }) },
  { matches: data => Array.isArray(data.findings), counts: data => ({ passed: data.passed, findings: data.findings.length }) },
  { matches: data => 'expected' in (data.stats ?? {}), counts: data => ({ passed: data.stats.expected + (data.stats.flaky ?? 0), failed: data.stats.unexpected, skipped: data.stats.skipped }) },
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function warn(message) {
  console.error(`warning: ${message}`);
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();
}

function gitOut(...args) {
  return spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
}

function gitOk(...args) {
  return spawnSync('git', args, { stdio: 'ignore' }).status === 0;
}

function isCommit(ref) {
  return gitOk('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
}

function refOf(name) {
  return [name, `origin/${name}`].find(isCommit);
}

function defaultBranch() {
  const remote = gitOut('symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD');
  return remote.replace(/^origin\//, '') || ['main', 'master'].find(refOf);
}

function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function section(text, heading) {
  const body = text.split(/^## /m).find(chunk => chunk.startsWith(heading + '\n'));
  return body ? body.slice(heading.length + 1).trim() : '';
}

function tableRows(body) {
  const rows = body.split('\n').filter(line => line.trim().startsWith('|'))
    .map(line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|')));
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
  const text = readText(rel);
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
  const stackedRef = slice.stacked && refOf(slice.stacked);
  const base = stackedRef ? slice.stacked : defaultBranch();
  const baseRef = stackedRef || (base && refOf(base));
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
  const phaseKinds = [
    ['tests', new RegExp(`\\badd slice ${n} tests\\b`, 'i')],
    ['approved', new RegExp(`^docs\\(${quoted}\\): approve slice ${n} tests\\b`)],
    ['built', new RegExp(`^feat\\b.*\\(${quoted} slice ${n}\\)$`)],
  ];
  const named = commits.map(c => phaseKinds.find(([, re]) => re.test(c.subject))?.[0]);
  const firstBuilt = named.indexOf('built');
  const kindAt = i => named[i] ?? (firstBuilt >= 0 && i > firstBuilt ? 'fix' : null);
  return commits.flatMap((c, i) => (kindAt(i) ? [{ kind: kindAt(i), at: c.at, sha: c.sha }] : []));
}

function mapRows() {
  const file = '.claude/rules/architecture-map.md';
  const text = fs.existsSync(file) ? readText(file) : '';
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
  files.map(f => [rowOf(f.path, placement, map), f]).forEach(([row, f]) => rows.set(row, [...(rows.get(row) ?? []), f]));
  const total = (list, key) => list.reduce((n, f) => n + f[key], 0);
  const addedBy = kind => total(files.filter(f => fileKind(f.path) === kind), 'add');
  return {
    code: addedBy('code'), test: addedBy('test'), docs: addedBy('docs'), del: total(files, 'del'),
    rows: [...rows].map(([row, list]) => ({ row, add: total(list, 'add'), del: total(list, 'del'), files: list })),
  };
}

function quotedArg(body, key) {
  return body.match(new RegExp(`\\b${key}\\s*=\\s*["']([^"']+)["']`))?.[1];
}

function fileKind(file) {
  return FILE_KINDS.find(([, re]) => re.test(file))?.[0] ?? 'code';
}

function column(name, type, args, state) {
  const fk = args.match(/\bto\s*=\s*["']?([\w.]+)/)?.[1];
  const col = { name, type, state };
  return fk ? { ...col, fk } : col;
}

function tableIn(db, name, state) {
  const found = db.tables.find(t => t.name.toLowerCase() === name.toLowerCase());
  if (found) return found;
  const table = { name, state, columns: [], constraints: [] };
  db.tables.push(table);
  return table;
}

function createModel(db, body) {
  const table = tableIn(db, quotedArg(body, 'name'), 'new');
  const fields = body.split(/\b(?:options|bases|managers)\s*=/)[0];
  const found = [...fields.matchAll(/\(\s*["'](\w+)["']\s*,\s*(?:[\w.]+\.)?(\w+)\(/g)];
  table.state = 'new';
  found.forEach((m, i) => table.columns.push(column(m[1], m[2], fields.slice(m.index, found[i + 1]?.index), 'new')));
}

function changeColumn(db, body, state) {
  const field = body.match(/\bfield\s*=\s*(?:[\w.]+\.)?(\w+)\(/);
  const table = tableIn(db, quotedArg(body, 'model_name'), 'changed');
  table.columns.push(column(quotedArg(body, 'name'), field?.[1], field ? body.slice(field.index) : '', state));
}

const OPERATIONS = {
  CreateModel: createModel,
  AddField: (db, body) => changeColumn(db, body, 'new'),
  AlterField: (db, body) => changeColumn(db, body, 'changed'),
  RemoveField: (db, body) => changeColumn(db, body, 'removed'),
  AddConstraint: (db, body) => tableIn(db, quotedArg(body, 'model_name'), 'changed').constraints.push(quotedArg(body, 'name')),
  RunPython: () => null,
};

const OPERATION = new RegExp(`migrations\\.(${Object.keys(OPERATIONS).join('|')})\\(`, 'g');

function readMigration(db, file, source) {
  const ops = [...source.matchAll(OPERATION)];
  ops.forEach((m, i) => OPERATIONS[m[1]](db, source.slice(m.index, ops[i + 1]?.index)));
  db.migrations.push({ name: file.match(MIGRATION)[2], kind: ops.some(m => m[1] === 'RunPython') ? 'data' : 'schema' });
}

function dbFromMigrations(head, files) {
  const migrations = files.filter(f => f.new && MIGRATION.test(f.path)).map(f => f.path).sort();
  const db = { tables: [], migrations: [] };
  migrations.forEach(file => readMigration(db, file, git('show', `${head}:${file}`)));
  return migrations.length ? db : undefined;
}

function addedLines(range) {
  return git('diff', '-U0', '--no-renames', '--no-color', range).split(/^diff --git /m).flatMap(chunk => {
    const file = chunk.match(/^\+\+\+ b\/(.+)$/m)?.[1];
    return chunk.split('\n').filter(line => line.startsWith('+') && !line.startsWith('+++')).map(line => ({ file, text: line.slice(1) }));
  });
}

function endpointOf({ file, text }) {
  const route = ROUTES.find(candidate => candidate.re.test(text));
  const m = route && text.match(route.re);
  return route && { method: route.method(m, text), path: route.path(m), file };
}

function endpointsFrom(range) {
  return addedLines(range).filter(line => fileKind(line.file) === 'code').map(endpointOf).filter(Boolean);
}

function readJsonReport(file) {
  try {
    return readJson(file);
  } catch (error) {
    warn(`${file}: cannot parse (${error.message})`);
    return null;
  }
}

function junitSuites(xml) {
  const tags = name => [...xml.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'g'))].map(m => m[1]);
  const suites = tags('testsuite');
  return suites.length ? suites : tags('testsuites');
}

function junitCounts(file) {
  const suites = junitSuites(fs.readFileSync(file, 'utf8'));
  if (!suites.length) {
    warn(`${file}: cannot parse (no <testsuite>)`);
    return null;
  }
  const sum = key => suites.reduce((n, attrs) => n + Number(attrs.match(new RegExp(`\\b${key}="(\\d+)"`))?.[1] ?? 0), 0);
  const failed = sum('failures') + sum('errors');
  return { passed: sum('tests') - failed - sum('skipped'), failed, skipped: sum('skipped') };
}

function jsonCounts(file) {
  const data = readJsonReport(file);
  if (!data) return null;
  const reader = JSON_REPORTS.find(report => report.matches(data));
  if (!reader) {
    warn(`${file}: cannot parse (unknown report format)`);
    return null;
  }
  return reader.counts(data);
}

function countsOf(file) {
  return file.endsWith('.xml') ? junitCounts(file) : jsonCounts(file);
}

function testsFromReports(dir) {
  const reports = path.join(dir, 'reports');
  const files = fs.existsSync(reports) ? fs.readdirSync(reports).filter(f => /\.(xml|json)$/.test(f)).sort() : [];
  const counted = files.map(f => [path.basename(f, path.extname(f)), countsOf(path.join(reports, f))]);
  return Object.fromEntries(counted.filter(([, counts]) => counts));
}

function shotOf(dir, file) {
  const m = file.match(SHOT);
  if (!m) return null;
  const bytes = fs.statSync(path.join(dir, file)).size;
  if (bytes > SHOT_WARN_BYTES) warn(`${file} is ${Math.round(bytes / 1024)} KB, over ${SHOT_WARN_BYTES / 1024} KB`);
  const shot = { file, flow: m[1], step: Number(m[2]), width: Number(m[3]) };
  return m[4] ? { ...shot, caption: m[4].replace(/-/g, ' ') } : shot;
}

function shotsFrom(dir) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  return files.map(file => shotOf(dir, file)).filter(Boolean)
    .sort((a, b) => a.flow.localeCompare(b.flow) || a.step - b.step || b.width - a.width);
}

const listOrNone = list => (list.length ? list : undefined);
const objectOrNone = obj => (Object.values(obj).some(v => v !== undefined) ? obj : undefined);
const definedOnly = obj => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

function evidenceOf(folder, n, range, head, files) {
  const dir = path.join(folder, '_build', 'evidence', String(n));
  const notes = readJsonReport(path.join(dir, 'notes.json')) ?? {};
  const shots = shotsFrom(dir);
  return {
    db: dbFromMigrations(head, files),
    endpoints: listOrNone(endpointsFrom(range)),
    tests: objectOrNone({ ...testsFromReports(dir), suite_note: notes.suite_note }),
    fe: objectOrNone({ shots: listOrNone(shots), visual: notes.visual }),
    ...definedOnly({ review: notes.review, access: notes.access, reviews: readJsonReport(path.join(dir, 'review.json')) ?? undefined }),
    shotBytes: shots.reduce((total, shot) => total + fs.statSync(path.join(dir, shot.file)).size, 0),
  };
}

function summary(n, progress, shotBytes) {
  const files = progress.lines.rows.reduce((total, row) => total + row.files.length, 0);
  const passed = Object.values(progress.tests ?? {}).filter(r => Number.isInteger(r?.passed)).map(r => r.passed);
  const shots = progress.fe?.shots?.length ?? 0;
  return [`slice ${n}`, progress.status, `${files} files`, `+${progress.lines.code} −${progress.lines.del} code`,
    passed.length ? `${passed.join('+')} passed` : 'no test reports', `${shots} shots`, `${(shotBytes / 1e6).toFixed(1)} MB of shots`].join(' · ');
}

function webUrl(remote) {
  const scp = remote.replace(/^git@([^:]+):/, 'https://$1/').replace(/^https:\/\/(github\.com|gitlab\.com)-[^/]+\//, 'https://$1/');
  const ssh = scp.replace(/^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\//, 'https://$1/');
  const withoutCredentials = ssh.replace(/\/\/[^@/]+@/, '//');
  return withoutCredentials.replace(/\.git$/, '');
}

function mrOf(value) {
  const n = String(value).replace(/^[#!]/, '');
  if (!/^\d+$/.test(n)) fail(`collect.mjs: --mr takes a PR or MR number, not ${value}`);
  const web = webUrl(gitOut('remote', 'get-url', 'origin'));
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
  const { shotBytes, ...evidence } = evidenceOf(folder, n, `${baseRef}...${head}`, head, lines.rows.flatMap(row => row.files));
  const progress = {
    ...old, slice: String(n), layer: slice.layer, status: opts.status ?? old.status ?? 'in progress',
    branch: slice.branch, base, head: git('rev-parse', '--short', head), updated: new Date().toISOString(),
    stories: slice.stories, includes: slice.includes, done_when: slice.doneWhen,
    commits, phases: phasesOf(commits, id, n), lines, ...evidence, ...(opts.mr ? mrOf(opts.mr) : {}),
  };
  writeJson(out, progress);
  console.log(summary(n, progress, shotBytes));
}

function isOpenWork(progress) {
  return progress.status !== 'done' && Boolean(progress.head) && progress.commits?.length !== 0;
}

function mergedInto(head, refs) {
  return refs.some(ref => gitOk('merge-base', '--is-ancestor', head, ref));
}

function refreshMerged(folder) {
  const dir = path.join(folder, '_build', 'progress');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f)) : [];
  const all = files.map(f => ({ file: path.join(dir, f), progress: readJson(path.join(dir, f)) }));
  const branches = new Set(all.map(s => s.progress.branch));
  const targets = [defaultBranch(), ...all.map(s => s.progress.base).filter(base => base && !branches.has(base))];
  const refs = [...new Set(targets.filter(Boolean).flatMap(t => [t, `origin/${t}`]))].filter(isCommit);
  const merged = all.filter(s => isOpenWork(s.progress) && mergedInto(s.progress.head, refs));
  merged.forEach(s => writeJson(s.file, { ...s.progress, status: 'done', updated: new Date().toISOString() }));
  console.log(`refresh-merged: ${merged.length} of ${all.length} slices marked done${merged.map(s => ' · ' + s.progress.slice).join('')}`);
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

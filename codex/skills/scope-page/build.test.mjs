// Content validation in build.mjs. Run: node --test .claude/skills/scope-page/build.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLE = pathToFileURL(path.join(HERE, 'example/content.mjs')).href;
const CAPTURE = path.join(HERE, 'example/capture.svg');

// The example content after applying `mutation` (JS source acting on C).
function contentModule(mutation) {
  return `import * as ex from ${JSON.stringify(EXAMPLE)};
const C = structuredClone({ ...ex });
C.images.fund.path = ${JSON.stringify(CAPTURE)};
${mutation}
export const { meta, images, css, screens, stories, build, plan, decisions, assumptions, questions } = C;`;
}

function build(mutation, progress) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-page-'));
  const content = path.join(dir, 'content.mjs');
  fs.writeFileSync(content, contentModule(mutation));
  if (progress) {
    fs.mkdirSync(path.join(dir, 'progress'));
    fs.writeFileSync(path.join(dir, 'progress', 'x.json'), typeof progress === 'string' ? progress : JSON.stringify(progress));
  }
  return spawnSync(process.execPath, [path.join(HERE, 'build.mjs'), content, path.join(dir, 'scope')], { encoding: 'utf8' });
}

describe('build.mjs content validation', () => {
  test('builds the example', () => {
    const result = build('');
    assert.equal(result.status, 0, result.stderr);
  });

  const broken = [
    ['step.screen → screens', "C.stories[0].steps[0].screen = 'nope';", 'Story export: missing screen nope'],
    ['story.questions → questions', "C.stories[0].questions = ['nope'];", 'Story export: missing question nope'],
    ['screen.img → images', "C.screens['fund-today'].img = 'nope';", 'Screen fund-today: missing image nope'],
    ['story.related → stories', "C.stories[0].related = ['nope'];", 'Story export: missing related story nope'],
    ['build.diagrams → screens', "C.build.diagrams = ['nope'];", 'Build: diagram nope is not an html screen'],
    ['screen crop', "delete C.screens['fund-today'].crop;", 'Screen fund-today: crop must be [x, y, w, h]'],
    ['screen status', "C.screens['fund-today'].status = 'nope';", 'Screen fund-today: unknown status nope'],
    ['plan flow → stories', "C.plan.slices[0].flows = { nope: [1] };", 'Plan: slice 1 names missing flow nope'],
    ['plan step → story steps', "C.plan.slices[0].flows = { export: [4] };", 'Plan: slice 1 names step 4 of flow export, which has steps 1 to 3'],
    ['plan step as a string', "C.plan.slices[0].flows = { export: ['2'] };", 'Plan: slice 1 names step "2" of flow export'],
    ['plan slice without flows', "delete C.plan.slices[0].flows;", 'Plan: slice 1 needs flows'],
  ];
  for (const [name, mutation, message] of broken) {
    test(`fails on a broken ${name}`, () => {
      const result = build(mutation);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, new RegExp(message.replace(/[[\]]/g, '\\$&')));
    });
  }

  test('fails on a progress file for an unknown slice', () => {
    const result = build('', { slice: '9', status: 'done' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Progress x.json: unknown slice 9/);
  });

  test('names a progress file that is not valid JSON', () => {
    const result = build('', '{"slice": "1",}');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Progress x.json: not valid JSON/);
  });

  test('fails on an unknown progress status', () => {
    const result = build('', { slice: '1', status: 'shipped' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Progress x.json: unknown status shipped/);
  });

  test('writes the plan checklist from progress files', () => {
    const result = build('', { slice: '1', status: 'done', mr: '!12', review: [{ file: 'a.py', why: 'the view' }] });
    assert.equal(result.status, 0, result.stderr);
    const out = result.stdout.match(/wrote (.*)index\.html/)[1];
    const md = fs.readFileSync(path.join(out, 'plan-checklist.md'), 'utf8');
    assert.match(md, /- \[x\] \*\*1 · be\*\* Export job and endpoint · done · !12/);
    assert.match(md, /- \[ \] \*\*2 · fe\*\* Button and notification · todo/);
    assert.match(md, /  - `a.py`: the view/);
  });
});

// A design folder: <design>/_build/content.mjs, progress/<n>.json, plus any other files by path.
function buildDesign({ mutation = '', progress = {}, files = {} } = {}) {
  const design = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-design-'));
  const put = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(design, rel)), { recursive: true });
    fs.writeFileSync(path.join(design, rel), body);
  };
  put('_build/content.mjs', contentModule(mutation));
  Object.entries(progress).forEach(([n, data]) => put(`_build/progress/${n}.json`, JSON.stringify(data)));
  Object.entries(files).forEach(([rel, body]) => put(rel, body));
  const result = spawnSync(process.execPath, [path.join(HERE, 'build.mjs'), path.join(design, '_build/content.mjs')], { encoding: 'utf8' });
  const read = rel => fs.readFileSync(path.join(design, 'scope', rel), 'utf8');
  return { ...result, read };
}

const firstTab = html => html.match(/<button role="tab"[^>]*aria-selected="true"[^>]*>([^<]+)</)?.[1];

describe('build.mjs progress version 2', () => {
  test('test_S10_a_plan_puts_build_progress_first', () => {
    const planned = buildDesign();
    assert.equal(planned.status, 0, planned.stderr);
    assert.match(planned.read('index.html'), /<nav[^>]*>\s*<button role="tab"[^>]*>Build progress</);
    assert.equal(firstTab(planned.read('index.html')), 'Build progress');
    const flowsOnly = buildDesign({ mutation: 'delete C.plan;' });
    assert.equal(flowsOnly.status, 0, flowsOnly.stderr);
    assert.match(flowsOnly.read('index.html'), /<nav[^>]*>\s*<button role="tab"[^>]*>User stories</);
    assert.equal(firstTab(flowsOnly.read('index.html')), 'User stories');
    assert.doesNotMatch(flowsOnly.read('index.html'), />Build progress</);
  });

  test('test_S11_version_1_progress_builds_without_warning', () => {
    const result = buildDesign({ progress: { 1: {
      slice: '1', layer: 'be', status: 'review', branch: 'feature/EX-1-export-be', mr: '!12', head: '9f31c0a',
      review: [{ file: 'app/exports/views.py', why: 'the endpoint' }], dod: 'suite green', updated: '2026-11-20T11:05:00-05:00',
    } } });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    const md = result.read('plan-checklist.md');
    assert.match(md, /- \[ \] \*\*1 · be\*\* Export job and endpoint · review · !12/);
    assert.match(md, /  - `app\/exports\/views.py`: the endpoint/);
    assert.match(md, /  - DoD: suite green/);
    assert.match(result.read('index.html'), /"dod":"suite green"/);
  });

  test('test_S12_a_wrong_version_2_field_names_file_and_field', () => {
    const result = buildDesign({ progress: { 1: { slice: '1', layer: 'be', status: 'review', phases: [{ kind: 'deploy', at: '2026-12-01T10:00:00-05:00', sha: 'abc1234' }] } } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /progress\/1\.json: phases\[0\]\.kind "deploy"/);
    const shot = buildDesign({ progress: { 2: { slice: '2', layer: 'fe', status: 'review', fe: { shots: [{ file: 'export-7-1280.jpg', flow: 'export', step: 7, width: 1280 }] } } } });
    assert.equal(shot.status, 1);
    assert.match(shot.stderr, /progress\/2\.json: fe\.shots\[0\]\.step 7/);
  });

  test('test_S13_a_page_over_12_mb_fails_listing_five_images', () => {
    const names = ['export-1-1280.jpg', 'export-1-390.jpg', 'export-2-1280.jpg', 'export-2-390.jpg', 'export-3-1280.jpg', 'export-3-390.jpg'];
    const shots = names.map(file => ({ file, flow: 'export', step: Number(file.split('-')[1]), width: Number(file.split('-')[2].split('.')[0]) }));
    const files = Object.fromEntries(names.map((file, i) => [`_build/evidence/2/${file}`, Buffer.alloc(1_700_000 + i * 1000)]));
    const result = buildDesign({ progress: { 2: { slice: '2', layer: 'fe', status: 'review', fe: { shots } } }, files });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /index\.html is 1[34]\.\d MB, over the 12 MB budget/);
    for (const name of names.slice(1)) assert.match(result.stderr, new RegExp(`_build/evidence/2/${name.replace('.', '\\.')}`));
    assert.doesNotMatch(result.stderr, /export-1-1280\.jpg/);
  });

  test('test_S16_closeout_counts_qa_results', () => {
    const rows = Array.from({ length: 15 }, (_, i) => `| A${i + 1} | step ${i + 1} | pass |`).join('\n');
    const qa = `# QA results\n\n| Who | When |\n| --- | --- |\n| Reviewer | today |\n\n## Result\n\n| Step | What was checked | Result |\n| --- | --- | --- |\n${rows}\n| A16 | the phone walk | not walked |\n`;
    const result = buildDesign({ files: { 'qa-results.md': qa } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.read('plan-checklist.md'), /^Close-out: 15 pass, 1 not walked$/m);
    assert.match(result.read('index.html'), /15 pass, 1 not walked/);
  });
});

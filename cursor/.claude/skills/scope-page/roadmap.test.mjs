import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLE = pathToFileURL(path.join(HERE, 'example/content.mjs')).href;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function put(root, rel, body) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), body);
}

function designFolder(root, name, { extra = '', progress = {}, files = {} } = {}) {
  const dir = path.join(root, name);
  put(dir, '_build/content.mjs', `import * as ex from ${JSON.stringify(EXAMPLE)};
const C = structuredClone({ ...ex });
${extra}
export const { meta, images, css, screens, stories, build, plan, decisions, assumptions, questions } = C;`);
  Object.entries(progress).forEach(([n, data]) => put(dir, `_build/progress/${n}.json`, JSON.stringify(data)));
  Object.entries(files).forEach(([rel, body]) => put(dir, rel, body));
  return dir;
}

function roadmap(root, epics) {
  const file = path.join(root, 'orchestrator', 'roadmap.json');
  put(root, 'orchestrator/roadmap.json', JSON.stringify({ title: 'Running epics', epics }));
  const result = spawnSync(process.execPath, [path.join(HERE, 'roadmap.mjs'), file], { encoding: 'utf8' });
  const out = path.join(root, 'orchestrator', 'roadmap.html');
  return { ...result, html: fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '' };
}

const columns = html => [...html.matchAll(/<section class="epic[^"]*" data-epic="([^"]+)"[\s\S]*?<\/section>/g)].map(m => ({ id: m[1], body: m[0] }));

describe('roadmap.mjs', () => {
  test('test_S20_one_column_per_listed_epic_with_its_link', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-'));
    const exch = designFolder(root, 'exch-459', {
      progress: {
        1: { slice: '1', layer: 'be', status: 'done' },
        2: { slice: '2', layer: 'fe', status: 'review', fe: { shots: [{ file: 'export-2-1280.png', flow: 'export', step: 2, width: 1280 }] } },
      },
      files: { '_build/evidence/2/export-2-1280.png': PNG },
    });
    const adhoc = designFolder(root, 'adhoc-31');
    const result = roadmap(root, [
      { id: 'EXCH-459', title: 'Exchange all', plane: 'https://plane.example/EXCH-459', design: exch },
      { id: 'ADHOC-31', title: 'Slice evidence', design: '../adhoc-31' },
    ]);
    assert.equal(result.status, 0, result.stderr);
    const cols = columns(result.html);
    assert.deepEqual(cols.map(c => c.id), ['EXCH-459', 'ADHOC-31']);
    assert.match(cols[0].body, /href="\.\.\/exch-459\/scope\/index\.html"/);
    assert.match(cols[1].body, /href="\.\.\/adhoc-31\/scope\/index\.html"/);
    assert.match(cols[0].body, /1 of 2 slices done/);
    assert.match(cols[0].body, /1 waits on you/);
    assert.match(cols[0].body, /src="data:image\/png;base64,/);
    assert.match(cols[1].body, /0 of 2 slices done/);
    assert.doesNotMatch(result.html, /<script\b[^>]*\bsrc=|<link\b[^>]*\bhref="http/);
    assert.ok(fs.existsSync(adhoc));
  });

  test('test_S21_a_plan_less_folder_reads_flows_only', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-'));
    const flows = designFolder(root, 'fund-limits', { extra: 'delete C.plan;' });
    const result = roadmap(root, [{ id: 'EXCH-500', title: 'Fund limits', design: flows }]);
    assert.equal(result.status, 0, result.stderr);
    const [col] = columns(result.html);
    assert.equal(col.id, 'EXCH-500');
    assert.match(col.body, /flows only/);
    assert.match(col.body, /href="\.\.\/fund-limits\/scope\/index\.html"/);

    const missing = roadmap(root, [{ id: 'EXCH-501', design: path.join(root, 'nowhere') }]);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /EXCH-501.*nowhere/);
  });
});

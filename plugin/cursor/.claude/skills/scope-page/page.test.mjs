import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLE = pathToFileURL(path.join(HERE, 'example/content.mjs')).href;
const CAPTURE = path.join(HERE, 'example/capture.svg');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const require = createRequire(path.join(process.cwd(), 'page-test.cjs'));
const installed = name => fs.existsSync(path.join(name, 'package.json')) || require.resolve.paths(name).some(dir => fs.existsSync(path.join(dir, name, 'package.json')));
const PLAYWRIGHT = [process.env.PLAYWRIGHT_MODULE, 'playwright', '@playwright/test', 'playwright-core'].filter(Boolean).find(installed);

function design({ extra = '', progress = {}, files = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-page-ui-'));
  const put = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  };
  put('_build/content.mjs', `import * as ex from ${JSON.stringify(EXAMPLE)};
const C = structuredClone({ ...ex });
C.images.fund.path = ${JSON.stringify(CAPTURE)};
${extra}
export const { meta, images, css, screens, stories, build, plan, guide, decisions, assumptions, questions } = C;`);
  Object.entries(progress).forEach(([name, data]) => put(`_build/progress/${name}.json`, JSON.stringify(data)));
  Object.entries(files).forEach(([rel, body]) => put(rel, body));
  const result = spawnSync(process.execPath, [path.join(HERE, 'build.mjs'), path.join(dir, '_build/content.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return pathToFileURL(path.join(dir, 'scope/index.html')).href;
}

const PHASES = [['tests', '2026-12-01T10:00:00-05:00'], ['approved', '2026-12-01T12:00:00-05:00'], ['built', '2026-12-01T15:00:00-05:00']]
  .map(([kind, at], i) => ({ kind, at, sha: `abc000${i}` }));

describe('page.js Build progress and answers', { skip: !PLAYWRIGHT && 'Playwright not installed (set PLAYWRIGHT_MODULE)' }, () => {
  let browser;
  before(async () => {
    const { chromium } = require(PLAYWRIGHT);
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  });
  after(() => browser?.close());

  async function open(url, width) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);
    return { page, errors };
  }

  const overflows = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

  test('test_S14_timeline_segments_start_at_phase_times', async () => {
    const { page, errors } = await open(design({ progress: { 1: { slice: '1', layer: 'be', status: 'review', phases: PHASES } } }), 1440);
    const segs = '#timeline [data-slice="1"] .seg';
    assert.deepEqual(await page.$$eval(segs, els => els.map(el => el.dataset.start)), PHASES.map(p => p.at));
    const lefts = await page.$$eval(segs, els => els.map(el => el.getBoundingClientRect().left));
    assert.ok(lefts[0] < lefts[1] && lefts[1] < lefts[2], `lefts ${lefts}`);
    assert.ok(Math.abs((lefts[1] - lefts[0]) / (lefts[2] - lefts[1]) - 2 / 3) < 0.05, `lefts ${lefts}`);
    assert.equal(await page.$eval('#timeline', el => el.scrollWidth <= el.clientWidth), true);
    assert.deepEqual(errors, []);
  });

  test('test_S15_db_card_draws_a_new_table_dashed', async () => {
    const db = { tables: [{ name: 'Fund', state: 'new', constraints: [], columns: [{ name: 'status', type: 'CharField', state: 'new' }] }], migrations: [{ name: '0002_fund', kind: 'schema' }] };
    const url = design({ extra: "C.plan.slices[0].layer = 'db';", progress: { 1: { slice: '1', layer: 'db', status: 'review', db } } });
    const { page, errors } = await open(url, 1440);
    const box = '#progress .dbtable[data-table="Fund"]';
    assert.equal(await page.$eval(box, el => getComputedStyle(el).borderTopStyle), 'dashed');
    assert.equal(await page.$eval(`${box} [data-col="status"]`, el => el.classList.contains('new')), true);
    assert.match(await page.textContent('#progress'), /0002_fund/);
    assert.deepEqual(errors, []);
  });

  test('test_S17_built_shot_beside_the_approved_screen', async () => {
    const url = design({
      progress: { 2: { slice: '2', layer: 'fe', status: 'review', fe: { shots: [{ file: 'export-2-1280.png', flow: 'export', step: 2, width: 1280 }] } } },
      files: { '_build/evidence/2/export-2-1280.png': PNG },
    });
    for (const width of [1440, 390]) {
      const { page, errors } = await open(url, width);
      await page.click('#tab-stories');
      await page.click('.story[data-story="export"]');
      assert.equal(await page.isVisible('#built'), false);
      await page.click('#next');
      assert.equal(await page.$eval('#built img', img => img.complete && img.naturalWidth > 0), true);
      const frame = await page.$eval('#pair .frame', el => el.getBoundingClientRect().toJSON());
      const built = await page.$eval('#built', el => el.getBoundingClientRect().toJSON());
      if (width === 1440) assert.ok(built.left >= frame.right - 1 && Math.abs(built.top - frame.top) < 2, `side by side ${JSON.stringify({ frame, built })}`);
      if (width === 390) assert.ok(built.top >= frame.bottom - 1, `stacked ${JSON.stringify({ frame, built })}`);
      assert.equal(await overflows(page), false);
      assert.deepEqual(errors, []);
    }
  });

  test('test_S18_copy_answers_builds_the_next_round_block', async () => {
    const { page, errors } = await open(design({ extra: "C.meta.round = 5; C.meta.reviewer = 'Juan';" }), 1440);
    await page.click('#tab-questions');
    await page.check('[data-q="q-columns"] input[value="answer"]');
    await page.fill('[data-q="q-columns"] textarea', 'Yes, add cost basis.');
    await page.click('#copyanswers');
    const text = await page.$eval('#answersout', el => el.value);
    assert.match(text, /^## Round 6 decisions \(Juan, \d{4}-\d{2}-\d{2}\)\n/);
    assert.match(text, /Should the export include cost basis\?/);
    assert.match(text, /Yes, add cost basis\./);
    assert.deepEqual(errors, []);
  });

  test('test_S19_guide_steps_render_as_a_numbered_checklist', async () => {
    const extra = "delete C.plan; C.guide = { steps: [{ id: 'g1', title: 'Turn on the flag', where: 'config.yaml' }, { id: 'g2', title: 'Restart the bot', where: 'the bot host' }] };";
    const { page, errors } = await open(design({ extra, progress: { g1: { status: 'done', updated: '2026-12-03T10:00:00-05:00' } } }), 390);
    assert.equal(await page.isVisible('#progress'), true);
    const items = await page.$$eval('#guide li', lis => lis.map(li => [li.querySelector('.num').textContent, li.dataset.status]));
    assert.deepEqual(items, [['1.', 'done'], ['2.', 'todo']]);
    assert.equal(await overflows(page), false);
    assert.deepEqual(errors, []);
  });
});

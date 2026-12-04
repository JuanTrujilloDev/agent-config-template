import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COLLECT = path.join(HERE, 'collect.mjs');

const SLICE = `# Slice 1 — be: Fund list

- Layer: be (views)
- Capability group: funds
- Stories covered: S1
- Branch: \`feature/DEMO-funds-be\`
- Status: todo

## Expected behaviour
The fund list returns every fund.

## Tests
- \`test_S1_case\` → TS1

## Placement
| Piece | File | New or edit | Map row |
| --- | --- | --- | --- |
| \`Fund\` | \`apps/demo/models/fund.py\` | new | Model |

## Last-resort error handling
None.
`;

const MAP = `# Architecture map

## Map

| Kind | Lives in | Per module | File name | Check |
| --- | --- | --- | --- | --- |
| Test | \`tests/*.py\` | one module | \`test_<module>\` | — |
`;

function git(cwd, args, date = '2026-12-01T09:00:00-05:00') {
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.invalid', GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  return execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, env, encoding: 'utf8' }).trim();
}

function write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

function commit(root, files, subject, date) {
  for (const [rel, text] of Object.entries(files)) write(root, rel, text);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', subject], date);
  return git(root, ['rev-parse', '--short', 'HEAD']);
}

function lines(n, word) {
  return Array.from({ length: n }, (_, i) => `${word}_${i} = ${i}\n`).join('');
}

function demoRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'collect-'));
  const root = path.join(tmp, 'repo');
  fs.mkdirSync(root);
  git(root, ['init', '-q', '-b', 'main']);
  commit(root, { 'README.md': 'demo\n', 'docs/epics/DEMO/slices/1.md': SLICE, '.claude/rules/architecture-map.md': MAP }, 'chore: start');
  git(root, ['checkout', '-q', '-b', 'feature/DEMO-funds-be']);
  commit(root, { 'tests/test_fund.py': lines(3, 'case') }, 'test(demo): add slice 1 tests for DEMO', '2026-12-01T10:00:00-05:00');
  commit(root, { 'docs/epics/DEMO/slices/1.md': SLICE + '\n## Approved tests\n- `tests/test_fund.py`\n' }, 'docs(DEMO): approve slice 1 tests', '2026-12-01T12:00:00-05:00');
  commit(root, { 'apps/demo/models/fund.py': lines(12, 'field'), 'scripts/tool.sh': lines(2, 'x') }, 'feat(demo): fund list (DEMO slice 1)', '2026-12-01T15:00:00-05:00');
  return { root, design: path.join(tmp, 'design') };
}

function run(root, ...args) {
  return spawnSync(process.execPath, [COLLECT, ...args], { cwd: root, encoding: 'utf8' });
}

function progress(design, n) {
  return JSON.parse(fs.readFileSync(path.join(design, '_build', 'progress', `${n}.json`), 'utf8'));
}

function seed(design, n, data) {
  write(design, `_build/progress/${n}.json`, JSON.stringify(data, null, 2));
}

describe('collect.mjs core', () => {
  test('test_S1_copies_stories_expected_behaviour_and_tests', () => {
    const { root, design } = demoRepo();
    seed(design, 1, { slice: '1', status: 'tests approved', review: [{ file: 'a.py', why: 'the view' }] });
    const result = run(root, design, 'DEMO', '1');
    assert.equal(result.status, 0, result.stderr);
    const p = progress(design, 1);
    assert.equal(p.stories, 'S1');
    assert.equal(p.includes, 'The fund list returns every fund.');
    assert.deepEqual(p.done_when, [{ test: 'test_S1_case', ts: ['TS1'] }]);
    assert.equal(p.layer, 'be');
    assert.equal(p.branch, 'feature/DEMO-funds-be');
    assert.equal(p.base, 'main');
    assert.equal(p.head, git(root, ['rev-parse', '--short', 'feature/DEMO-funds-be']));
    assert.equal(p.status, 'tests approved');
    assert.deepEqual(p.review, [{ file: 'a.py', why: 'the view' }]);
    assert.match(result.stdout, /^slice 1 · tests approved · 4 files/);
  });

  test('test_S1_status_and_mr_are_recorded', () => {
    const { root, design } = demoRepo();
    git(root, ['remote', 'add', 'origin', 'git@github.com:acme/demo.git']);
    assert.equal(run(root, design, 'DEMO', '1', '--status', 'review', '--mr', '7').status, 0);
    let p = progress(design, 1);
    assert.equal(p.status, 'review');
    assert.equal(p.mr, '#7');
    assert.equal(p.mr_url, 'https://github.com/acme/demo/pull/7');
    git(root, ['remote', 'set-url', 'origin', 'https://user:secret@gitlab.com/acme/demo.git']);
    assert.equal(run(root, design, 'DEMO', '1', '--mr', '8').status, 0);
    p = progress(design, 1);
    assert.equal(p.status, 'review');
    assert.equal(p.mr, '!8');
    assert.equal(p.mr_url, 'https://gitlab.com/acme/demo/-/merge_requests/8');
    const bad = run(root, design, 'DEMO', '1', '--status', 'shipped');
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /unknown status shipped/);
  });

  test('test_S2_phases_dated_from_commit_subjects', () => {
    const { root, design } = demoRepo();
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    const p = progress(design, 1);
    assert.deepEqual(p.phases.map(ph => ph.kind), ['tests', 'approved', 'built']);
    assert.deepEqual(p.phases.map(ph => ph.at), ['2026-12-01T10:00:00-05:00', '2026-12-01T12:00:00-05:00', '2026-12-01T15:00:00-05:00']);
    assert.equal(p.commits.length, 3);
    assert.deepEqual(p.commits[2], { sha: p.phases[2].sha, at: p.phases[2].at, subject: 'feat(demo): fund list (DEMO slice 1)', add: 14, del: 0 });

    commit(root, { 'apps/demo/models/fund.py': lines(13, 'field') }, 'fix(demo): one more field', '2026-12-01T16:00:00-05:00');
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    assert.deepEqual(progress(design, 1).phases.map(ph => ph.kind), ['tests', 'approved', 'built', 'fix']);
  });

  test('test_S3_lines_grouped_by_placement_row', () => {
    const { root, design } = demoRepo();
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    const { lines: l } = progress(design, 1);
    const row = name => l.rows.find(r => r.row === name);
    assert.deepEqual(row('Model'), { row: 'Model', add: 12, del: 0, files: [{ path: 'apps/demo/models/fund.py', add: 12, del: 0, new: true }] });
    assert.deepEqual(row('Test').files.map(f => f.path), ['tests/test_fund.py']);
    assert.ok(row('Other').files.some(f => f.path === 'scripts/tool.sh'));
    assert.equal(l.code, 14);
    assert.equal(l.test, 3);
    assert.equal(l.docs, 3);
  });

  test('test_S8_missing_slice_file_stops_and_writes_nothing', () => {
    const { root, design } = demoRepo();
    const result = run(root, design, 'DEMO', '9');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /docs\/epics\/DEMO\/slices\/9\.md/);
    assert.equal(fs.existsSync(design), false);
  });

  test('test_S9_refresh_marks_only_merged_slices_done', () => {
    const { root, design } = demoRepo();
    const merged = git(root, ['rev-parse', '--short', 'HEAD']);
    git(root, ['checkout', '-q', '-b', 'feature/DEMO-funds-fe']);
    const open = commit(root, { 'apps/demo/templates/funds.html': '<ul></ul>\n' }, 'feat(demo): fund page (DEMO slice 2)');
    git(root, ['checkout', '-q', 'main']);
    git(root, ['merge', '-q', '--no-ff', '-m', 'Merge slice 1', 'feature/DEMO-funds-be']);
    seed(design, 1, { slice: '1', status: 'review', branch: 'feature/DEMO-funds-be', base: 'main', head: merged });
    seed(design, 2, { slice: '2', status: 'review', branch: 'feature/DEMO-funds-fe', base: 'feature/DEMO-funds-be', head: open });
    const before = fs.readFileSync(path.join(design, '_build/progress/2.json'), 'utf8');
    const result = run(root, design, '--refresh-merged');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(progress(design, 1).status, 'done');
    assert.equal(fs.readFileSync(path.join(design, '_build/progress/2.json'), 'utf8'), before);
  });

  test('test_S9_merged_into_the_epic_base_counts_as_done', () => {
    const { root, design } = demoRepo();
    const merged = git(root, ['rev-parse', '--short', 'HEAD']);
    git(root, ['checkout', '-q', '-b', 'feature/DEMO-funds-fe']);
    const open = commit(root, { 'apps/demo/templates/funds.html': '<ul></ul>\n' }, 'feat(demo): fund page (DEMO slice 2)');
    git(root, ['checkout', '-q', '-b', 'feature/epic', 'main']);
    git(root, ['merge', '-q', '--no-ff', '-m', 'Merge slice 1', 'feature/DEMO-funds-be']);
    seed(design, 1, { slice: '1', status: 'review', branch: 'feature/DEMO-funds-be', base: 'feature/epic', head: merged });
    seed(design, 2, { slice: '2', status: 'review', branch: 'feature/DEMO-funds-fe', base: 'feature/DEMO-funds-be', head: open });
    assert.equal(run(root, design, '--refresh-merged').status, 0);
    assert.equal(progress(design, 1).status, 'done');
    assert.equal(progress(design, 2).status, 'review');
  });
});

const CREATE_FUND = `from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("demo", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="Fund",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True)),
                ("status", models.CharField(max_length=20)),
                ("owner", models.ForeignKey(on_delete=models.CASCADE, to="accounts.user")),
            ],
        ),
    ]
`;

const ADD_SCORE = `from django.db import migrations, models


def fill_scores(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [("demo", "0002_fund")]

    operations = [
        migrations.AddField(model_name="fund", name="score", field=models.IntegerField(default=0)),
        migrations.RunPython(fill_scores, migrations.RunPython.noop),
    ]
`;

function evidence(design, files) {
  for (const [rel, body] of Object.entries(files)) write(design, `_build/evidence/1/${rel}`, body);
}

describe('collect.mjs layer evidence', () => {
  test('test_S4_create_model_migration_gives_a_new_table', () => {
    const { root, design } = demoRepo();
    commit(root, { 'apps/demo/migrations/0002_fund.py': CREATE_FUND }, 'feat(demo): fund table (DEMO slice 1)');
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    const { db } = progress(design, 1);
    assert.deepEqual(db.tables[0], {
      name: 'Fund', state: 'new', constraints: [], columns: [
        { name: 'id', type: 'BigAutoField', state: 'new' },
        { name: 'status', type: 'CharField', state: 'new' },
        { name: 'owner', type: 'ForeignKey', state: 'new', fk: 'accounts.user' },
      ],
    });
    assert.deepEqual(db.migrations, [{ name: '0002_fund', kind: 'schema' }]);
  });

  test('test_S4_add_field_marks_the_column_new', () => {
    const { root, design } = demoRepo();
    commit(root, { 'apps/demo/migrations/0003_fund_score.py': ADD_SCORE }, 'feat(demo): fund score (DEMO slice 1)');
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    const { db } = progress(design, 1);
    assert.deepEqual(db.tables, [{ name: 'fund', state: 'changed', constraints: [], columns: [{ name: 'score', type: 'IntegerField', state: 'new' }] }]);
    assert.deepEqual(db.migrations, [{ name: '0003_fund_score', kind: 'data' }]);
  });

  test('test_S5_added_route_is_listed', () => {
    const { root, design } = demoRepo();
    commit(root, { 'apps/demo/urls.py': 'from django.urls import path\n' }, 'chore: urls');
    git(root, ['checkout', '-q', 'main']);
    git(root, ['merge', '-q', '--no-ff', '-m', 'urls', 'feature/DEMO-funds-be']);
    git(root, ['checkout', '-q', 'feature/DEMO-funds-be']);
    commit(root, { 'apps/demo/urls.py': 'from django.urls import path\n\nurlpatterns = [\n    path("funds/", fund_list),\n]\n' }, 'feat(demo): fund route (DEMO slice 1)');
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    assert.deepEqual(progress(design, 1).endpoints, [{ method: 'GET', path: 'funds/', file: 'apps/demo/urls.py' }]);
  });

  test('test_S6_junit_report_is_counted', () => {
    const { root, design } = demoRepo();
    evidence(design, {
      'reports/slice.xml': '<?xml version="1.0"?><testsuites><testsuite name="pytest" tests="6" failures="1" errors="0" skipped="0"></testsuite></testsuites>',
      'reports/suite.json': JSON.stringify({ numPassedTests: 10, numFailedTests: 0, numPendingTests: 2 }),
      'reports/verify.json': JSON.stringify({ passed: false, files: 3, findings: ['a.py:3: new try'] }),
      'reports/e2e.json': '{"broken',
    });
    const result = run(root, design, 'DEMO', '1');
    assert.equal(result.status, 0, result.stderr);
    const { tests } = progress(design, 1);
    assert.deepEqual(tests.slice, { passed: 5, failed: 1, skipped: 0 });
    assert.deepEqual(tests.suite, { passed: 10, failed: 0, skipped: 2 });
    assert.deepEqual(tests.verify, { passed: false, findings: 1 });
    assert.equal(tests.e2e, undefined);
    assert.match(result.stderr, /e2e\.json.*cannot parse/);
  });

  test('test_S6_notes_and_review_rounds_are_copied', () => {
    const { root, design } = demoRepo();
    const rounds = [{ round: 1, by: 'code-review', axis: 'Standards', blockers: 0, fixed: 0, note: 'clean' }];
    evidence(design, {
      'notes.json': JSON.stringify({ review: [{ file: 'a.py', why: 'the view' }], visual: 'matches the design', suite_note: '2 fail on the base too', access: [{ who: 'admin', codes: ['200'] }] }),
      'review.json': JSON.stringify(rounds),
    });
    assert.equal(run(root, design, 'DEMO', '1').status, 0);
    const p = progress(design, 1);
    assert.deepEqual(p.review, [{ file: 'a.py', why: 'the view' }]);
    assert.equal(p.fe.visual, 'matches the design');
    assert.equal(p.tests.suite_note, '2 fail on the base too');
    assert.deepEqual(p.access, [{ who: 'admin', codes: ['200'] }]);
    assert.deepEqual(p.reviews, rounds);
  });

  test('test_S7_shots_named_by_flow_step_and_a_large_one_warns', () => {
    const { root, design } = demoRepo();
    evidence(design, { 'accept-2-1280.jpg': Buffer.alloc(400 * 1024), 'post-commit-3-390-menu-open.jpg': Buffer.alloc(1024), 'notes.txt': 'x' });
    const result = run(root, design, 'DEMO', '1');
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(progress(design, 1).fe.shots, [
      { file: 'accept-2-1280.jpg', flow: 'accept', step: 2, width: 1280 },
      { file: 'post-commit-3-390-menu-open.jpg', flow: 'post-commit', step: 3, width: 390, caption: 'menu open' },
    ]);
    assert.match(result.stderr, /accept-2-1280\.jpg.*over 300 KB/);
    assert.match(result.stdout, /2 shots/);
  });
});

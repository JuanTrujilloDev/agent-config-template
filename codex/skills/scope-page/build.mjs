// Builds a self-contained scope walkthrough page from a content module.
// Usage: node .claude/skills/scope-page/build.mjs <path/to/_build/content.mjs> [outDir]
// outDir defaults to ../scope next to the content file's folder. Progress files are read from
// <content folder>/progress/*.json (one per slice, written by the slice's own thread).
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tablesIn } from './markdown.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const contentFile = process.argv[2];
if (!contentFile) throw new Error('Usage: node .claude/skills/scope-page/build.mjs <content.mjs> [outDir]');

const CONTENT = path.resolve(contentFile);
const CONTENT_DIR = path.dirname(CONTENT);
const OUT = path.resolve(process.argv[3] || path.join(CONTENT_DIR, '../scope'));
const C = await import(pathToFileURL(CONTENT).href);
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const STATUS = { today: 'Today', approved: 'Approved design', proposed: 'Proposed' };

const images = {};
for (const [key, img] of Object.entries(C.images || {})) {
  const file = path.resolve(CONTENT_DIR, img.path);
  const mime = MIME[path.extname(file).toLowerCase()];
  if (!mime) throw new Error(`Unsupported image type: ${file}`);
  images[key] = { src: `data:${mime};base64,` + fs.readFileSync(file).toString('base64'), w: img.w, h: img.h, origin: img.origin };
}

// Fail at build time on a broken reference; the page would otherwise throw while rendering.
for (const [id, sc] of Object.entries(C.screens)) {
  if (!STATUS[sc.status]) throw new Error(`Screen ${id}: unknown status ${sc.status} (use ${Object.keys(STATUS).join(', ')})`);
  if (sc.kind === 'html') continue;
  if (!images[sc.img]) throw new Error(`Screen ${id}: missing image ${sc.img}`);
  if (!Array.isArray(sc.crop) || sc.crop.length !== 4) throw new Error(`Screen ${id}: crop must be [x, y, w, h]`);
}
for (const s of C.stories) {
  for (const st of s.steps) {
    if (!C.screens[st.screen]) throw new Error(`Story ${s.id}: missing screen ${st.screen}`);
  }
}
const qids = new Set((C.questions || []).map(q => q.id));
for (const s of C.stories) {
  for (const q of s.questions || []) {
    if (!qids.has(q)) throw new Error(`Story ${s.id}: missing question ${q}`);
  }
}
const storyIds = new Set(C.stories.map(s => s.id));
for (const s of C.stories) {
  for (const r of s.related || []) {
    if (!storyIds.has(r)) throw new Error(`Story ${s.id}: missing related story ${r}`);
  }
}
for (const id of (C.build || {}).diagrams || []) {
  if (C.screens[id]?.kind !== 'html') throw new Error(`Build: diagram ${id} is not an html screen`);
}

// The plan exists once the design is approved: slices, each naming the flow steps it builds.
const SLICE_STATUS = ['todo', 'tests approved', 'in progress', 'review', 'done'];
const plan = C.plan || null;
const guide = plan ? null : C.guide || null;
if (guide && !(Array.isArray(guide.steps) && guide.steps.every(st => st.id && st.title))) throw new Error('Guide: steps must be [{ id, title, where }]');
const hasProgress = Boolean(plan || guide);
const progress = {};
const storyById = Object.fromEntries(C.stories.map(s => [s.id, s]));
for (const sl of plan ? plan.slices : []) {
  if (!sl.flows || typeof sl.flows !== 'object') throw new Error(`Plan: slice ${sl.id} needs flows: { <story id>: [step numbers] }`);
  for (const [flow, steps] of Object.entries(sl.flows)) {
    if (!storyById[flow]) throw new Error(`Plan: slice ${sl.id} names missing flow ${flow}`);
    const n = storyById[flow].steps.length;
    for (const k of steps) if (!(Number.isInteger(k) && k >= 1 && k <= n)) throw new Error(`Plan: slice ${sl.id} names step ${JSON.stringify(k)} of flow ${flow}, which has steps 1 to ${n}`);
  }
}
const PROGRESS = path.join(CONTENT_DIR, 'progress');
function parseProgress(f) {
  const text = fs.readFileSync(path.join(PROGRESS, f), 'utf8');
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Progress ${f}: not valid JSON (${error.message})`);
  }
}
const PHASE_KINDS = ['tests', 'approved', 'built', 'fix'];
const V2_TYPES = {
  stories: 'string', includes: 'string', mr_url: 'string', done_when: 'array', commits: 'array', phases: 'array',
  endpoints: 'array', review: 'array', reviews: 'array', lines: 'object', db: 'object', tests: 'object', fe: 'object',
};
const isFlowStep = (flow, step) => Number.isInteger(step) && step >= 1 && step <= (storyById[flow]?.steps.length ?? 0);
const shotPath = (p, sh) => path.join(CONTENT_DIR, 'evidence', p.slice, sh.file);

function typeOf(value) {
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
}

function typeError(p) {
  const fields = { ...V2_TYPES, ...(p.fe && 'shots' in p.fe ? { 'fe.shots': 'array' } : {}) };
  const valueOf = key => (key === 'fe.shots' ? p.fe.shots : p[key]);
  const wrong = Object.entries(fields).find(([key, type]) => (key in p || key === 'fe.shots') && typeOf(valueOf(key)) !== type);
  return wrong && `${wrong[0]} must be of type ${wrong[1]}, not ${typeOf(valueOf(wrong[0]))}`;
}

const isDate = value => typeof value === 'string' && !Number.isNaN(Date.parse(value));

function phaseError(p) {
  const i = (p.phases || []).findIndex(ph => !PHASE_KINDS.includes(ph?.kind));
  if (i >= 0) return `phases[${i}].kind ${JSON.stringify(p.phases[i]?.kind)} (use ${PHASE_KINDS.join(', ')})`;
  const j = (p.phases || []).findIndex(ph => !isDate(ph.at));
  return j >= 0 && `phases[${j}].at ${JSON.stringify(p.phases[j].at)} is not a date`;
}

function validateRuns(runs) {
  if (!Array.isArray(runs)) throw new Error('progress/runs.json: must be an array of { slice, thread, start, end, kind }');
  const i = runs.findIndex(run => !(run?.slice && run.kind && isDate(run.start) && isDate(run.end)));
  if (i >= 0) throw new Error(`progress/runs.json: [${i}] needs slice, kind and start and end dates`);
  return runs;
}

function shotError(p, sh) {
  if (!isFlowStep(sh?.flow, sh?.step)) return `step ${sh?.step} is not a step of flow ${sh?.flow}`;
  if (!MIME[path.extname(sh.file).toLowerCase()]) return `file ${sh.file} is not an image type the page embeds`;
  return fs.existsSync(shotPath(p, sh)) ? null : `file ${sh.file} is not in _build/evidence/${p.slice}/`;
}

function shotsError(p) {
  const errors = (p.fe?.shots || []).map(sh => shotError(p, sh));
  const i = errors.findIndex(Boolean);
  return i >= 0 && `fe.shots[${i}].${errors[i]}`;
}

function validateV2(f, p) {
  const error = typeError(p) || phaseError(p) || shotsError(p);
  if (error) throw new Error(`progress/${f}: ${error}`);
}

function embedShot(p, sh) {
  const file = shotPath(p, sh);
  const src = `data:${MIME[path.extname(file).toLowerCase()]};base64,` + fs.readFileSync(file).toString('base64');
  return { ...sh, src, bytes: fs.statSync(file).size };
}

function embedShots(p) {
  const shots = (p.fe?.shots || []).map(sh => embedShot(p, sh));
  return shots.length ? { ...p, fe: { ...p.fe, shots } } : p;
}

const sliceIds = new Set((plan ? plan.slices : []).map(sl => sl.id));
for (const f of plan && fs.existsSync(PROGRESS) ? fs.readdirSync(PROGRESS).filter(f => f.endsWith('.json') && f !== 'runs.json').sort() : []) {
  const p = parseProgress(f);
  if (!sliceIds.has(p.slice)) throw new Error(`Progress ${f}: unknown slice ${p.slice}`);
  if (!SLICE_STATUS.includes(p.status)) throw new Error(`Progress ${f}: unknown status ${p.status} (use ${SLICE_STATUS.join(', ')})`);
  validateV2(f, p);
  progress[p.slice] = embedShots(p);
}
function readGuideProgress(id) {
  const p = parseProgress(`${id}.json`);
  if (!SLICE_STATUS.includes(p.status)) throw new Error(`Progress ${id}.json: unknown status ${p.status} (use ${SLICE_STATUS.join(', ')})`);
  progress[id] = p;
}
(guide ? guide.steps.map(st => st.id) : []).filter(id => fs.existsSync(path.join(PROGRESS, `${id}.json`))).forEach(readGuideProgress);

const runs = plan && fs.existsSync(path.join(PROGRESS, 'runs.json')) ? validateRuns(parseProgress('runs.json')) : null;

function closeoutFrom(file) {
  const isResult = cell => /^result$/i.test(cell);
  const table = tablesIn(fs.readFileSync(file, 'utf8')).find(rows => rows[0].some(isResult));
  if (!table) return null;
  const col = table[0].findIndex(isResult);
  const results = table.slice(1).map(row => (row[col] || '').toLowerCase()).filter(Boolean);
  const counts = [...new Set(results)].map(result => ({ result, n: results.filter(r => r === result).length }));
  return { source: path.basename(file), counts, summary: counts.map(c => `${c.n} ${c.result}`).join(', ') };
}
const QA = path.join(CONTENT_DIR, '..', 'qa-results.md');
const closeout = plan && fs.existsSync(QA) ? closeoutFrom(QA) : null;

const DATA = {
  meta: C.meta, images, screens: C.screens, stories: C.stories, build: C.build || {}, plan, guide, progress, runs, closeout,
  decisions: C.decisions || [], assumptions: C.assumptions || [], questions: C.questions || [],
};
const TOKENS = fs.readFileSync(C.meta.tokens ? path.resolve(CONTENT_DIR, C.meta.tokens) : path.join(HERE, 'tokens.css'), 'utf8');
// Page chrome and generic overlay primitives, all on design-system tokens. Scope-specific
// overlay classes go in the content module's `css` export.
const CSS = `
*{box-sizing:border-box}body{margin:0;background:var(--surface-subtle);color:var(--text-body);font:16px/1.55 var(--font-sans)}
button{font:inherit;cursor:pointer;border:1px solid var(--border-strong);background:var(--surface);color:var(--text-heading);padding:10px 16px;border-radius:var(--radius-pill)}
button:hover{background:var(--surface-tint)}button:disabled{opacity:.4;cursor:default}summary{cursor:pointer}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
header{background:linear-gradient(115deg,var(--surface-tint),var(--surface-subtle) 60%,var(--surface-tint));padding:32px 5vw;border-bottom:1px solid var(--border)}
header p{margin-bottom:0;max-width:72ch}.brand{font-weight:800;font-size:22px;color:var(--text-heading)}
h1{font-size:clamp(30px,4vw,46px);line-height:1.12;letter-spacing:-1.2px;margin:22px 0 12px;color:var(--text-heading)}
h2{font-size:28px;line-height:1.2;margin:10px 0 18px;color:var(--text-heading)}h3{line-height:1.3;color:var(--text-heading)}small,.muted{color:var(--text-muted)}
nav{display:flex;gap:8px;padding:14px 5vw;background:var(--surface-subtle);position:sticky;top:0;z-index:5;border-bottom:1px solid var(--border);overflow-x:auto}
nav button{white-space:nowrap}nav button[aria-selected=true]{background:var(--text-heading);color:#fff;border-color:var(--text-heading)}
main{padding:28px 5vw 60px}.layout{display:grid;grid-template-columns:290px minmax(0,1fr);gap:28px}
.sidebar{align-self:start;max-height:84vh;overflow:auto;padding-right:6px;position:sticky;top:76px}
.theme{font-size:12px;text-transform:uppercase;letter-spacing:1.4px;margin:20px 0 8px;color:var(--text-muted);font-weight:700}.theme:first-child{margin-top:0}
.story{display:block;width:100%;text-align:left;margin-bottom:6px;font-size:14px;border-radius:var(--radius-lg);padding:9px 12px}
.story small{display:block;font-size:12px}.story[aria-pressed=true]{background:var(--surface-tint);border-color:var(--action);font-weight:700}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-panel);padding:26px;margin-bottom:20px;box-shadow:var(--shadow-sm)}
.storyhead{max-width:80ch}.storyhead h2{margin-bottom:6px}
.pill{display:inline-block;font-size:12px;font-weight:600;background:var(--surface-tint);color:var(--action);padding:3px 10px;border-radius:var(--radius-pill);margin-right:6px}
.pill.Decided{background:var(--success-surface);color:var(--success-text)}.pill.Open{background:var(--warning-surface);color:var(--warning-text)}
.walk{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;margin-top:18px}.below{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:24px;align-items:start}.below .controls{margin-top:0}
.frame{border:1px solid var(--border-strong);border-radius:14px;background:var(--surface);overflow:hidden;box-shadow:0 18px 35px rgba(16,26,44,.08)}
.chrome{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--border);background:#F9FAFC;font-size:12px;color:var(--text-muted)}
.chrome i{width:9px;height:9px;border-radius:50%;background:#D7DCE4;display:inline-block}.chrome .st{margin-left:auto;font-weight:700;padding:2px 9px;border-radius:var(--radius-pill)}
.st.today{background:#EEF0F4;color:var(--text-muted)}.st.proposed{background:var(--surface-tint);color:var(--action)}.st.approved{background:var(--success-surface);color:var(--success-text)}
.viewport{max-height:72vh;overflow:auto;position:relative}.sizer{position:relative;overflow:hidden}
.layer{position:absolute;left:0;top:0;transform-origin:0 0}.layer img{display:block}
.legend{font-size:12px;margin-top:8px}.legend b{color:var(--action)}
.caption{background:var(--surface-tint);padding:22px;border-radius:14px}.caption h3{font-size:21px;margin:8px 0}.caption p{margin:0;font-size:15px}
.caption .note{display:block;margin-top:10px;font-size:13px;color:var(--warning-text)}
.controls{display:flex;gap:10px;margin:18px 0}.next{background:var(--action);color:#fff;border-color:var(--action);font-weight:700}.next:hover{background:var(--action-hover)}
.outcome{border-left:4px solid var(--success-text);padding:12px 16px;background:var(--success-surface);border-radius:0 10px 10px 0;font-size:15px}
.steps{display:flex;flex-wrap:wrap;gap:5px;margin-top:16px}.steps button{font-size:12px;padding:5px 10px;border-radius:var(--radius-md)}
.steps button[aria-current=step]{background:var(--text-heading);color:#fff}
details{border:1px solid var(--border);border-radius:var(--radius-lg);padding:12px 16px;margin:12px 0;background:var(--surface)}summary{font-weight:650;color:var(--text-heading)}
details p,details li{font-size:14px}.q{background:var(--surface-subtle)}.q .who{font-weight:700;color:var(--action)}
.rel button{font-size:13px;padding:6px 12px;margin:4px 6px 0 0}
table.t{width:100%;border-collapse:collapse;font-size:14px}table.t th,table.t td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--border);vertical-align:top}
table.t th{font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:var(--text-muted)}table.t td.n{text-align:right;white-space:nowrap}table.t code{font-size:12px;word-break:break-word}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-bottom:20px}.grid2 .card{margin:0}
.big{font-size:34px;font-weight:800;color:var(--text-heading);letter-spacing:-1px}.tablewrap{overflow-x:auto}
footer{padding:22px 5vw;border-top:1px solid var(--border);font-size:12px}a{color:var(--action)}[hidden]{display:none!important}
.dia{padding:26px;font-size:14px;background:var(--surface)}
/* overlays: drawn in the capture's own pixel units */
.ov{position:absolute;display:flex;align-items:center;font-family:var(--font-sans);color:var(--text-heading)}
.ov.new{outline:2px dashed var(--action);outline-offset:2px;border-radius:var(--radius-sm)}.ov.raw{display:block;background:none;z-index:3}
.ov-btn{background:var(--action);color:#fff;border-radius:var(--radius-pill);padding:9px 18px;font-size:14px;font-weight:600}
.ov-btn.ghost{background:var(--surface);color:var(--action);border:1px solid var(--border-strong)}
.ov-panel{width:100%;align-self:flex-start;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-panel);box-shadow:var(--shadow-sm);padding:28px 32px}
.ov-info{border:1px solid var(--info-border);background:var(--info-surface);color:var(--action-hover);border-radius:var(--radius-lg);padding:12px 16px;font-size:14px}
.ov-note{border:1px solid var(--warning-border);background:var(--warning-surface);color:var(--warning-text);border-radius:var(--radius-lg);padding:12px 16px;font-size:14px}
.ov-chip{font-size:11px;font-weight:700;color:var(--warning-text);background:var(--warning-surface);border:1px solid var(--warning-border);border-radius:var(--radius-pill);padding:1px 7px}
.ov-tip{background:var(--text-heading);color:#fff;font-size:13px;line-height:1.45;padding:10px 12px;border-radius:var(--radius-md);box-shadow:0 8px 24px rgba(16,26,44,.25)}
.ov-modal{background:var(--surface);border-radius:var(--radius-panel);box-shadow:0 24px 60px rgba(16,26,44,.3);padding:26px 28px;font-size:14.5px}
/* plan: flow → slices and the checklist */
.builtby{margin-top:10px;font-size:13px}.chip{display:inline-block;font-size:12px;font-weight:650;border:1px solid var(--border-strong);border-radius:var(--radius-pill);padding:2px 9px;margin:2px 4px 0 0;background:var(--surface)}
.lay-db{border-color:#C9B6F2;background:#F4EFFD}.lay-be{border-color:var(--info-border);background:var(--info-surface)}.lay-fe{border-color:var(--success-border);background:var(--success-surface)}
.flowrow{display:grid;gap:8px;margin:6px 0}.flowrow .stp{border:1px solid var(--border-strong);border-radius:10px;padding:8px 10px;font-size:13px;background:var(--surface)}.flowrow .stp b{display:block;font-size:11px;color:var(--text-muted)}
.flowrow .bar{border:1px solid var(--border-strong);border-radius:10px;padding:7px 10px;font-size:13px;font-weight:600}.flowrow .bar small{display:block;font-weight:400}
ul.check{list-style:none;margin:0;padding:0}ul.check li.slice{padding:10px 0;border-bottom:1px solid var(--border)}ul.check .box{display:inline-block;width:16px;height:16px;border:1.5px solid var(--border-strong);border-radius:4px;vertical-align:-3px;margin-right:8px;text-align:center;font-size:11px;line-height:13px}
ul.check .box.on{background:var(--success-text);border-color:var(--success-text);color:#fff}ul.check ul{margin:6px 0 0 26px;padding:0;font-size:13px}ul.check code{font-size:12px;word-break:break-word}
.sst{display:inline-block;font-size:11px;font-weight:700;border-radius:var(--radius-pill);padding:1px 8px;background:var(--surface-subtle);color:var(--text-muted)}.sst.done{background:var(--success-surface);color:var(--success-text)}.sst.review{background:var(--warning-surface);color:var(--warning-text)}.sst.progress,.sst.tests{background:var(--info-surface);color:var(--action)}
.slicechips{position:sticky;top:76px;z-index:4;display:flex;flex-wrap:wrap;gap:6px;padding:8px 0 12px;background:var(--surface-subtle)}.slicechips a{text-decoration:none;color:var(--text-heading)}
.tl-row{display:grid;grid-template-columns:64px minmax(0,1fr);gap:10px;align-items:center;margin:6px 0}.tl-label{font-size:13px;font-weight:650}
.tl-track{position:relative;height:18px;background:var(--surface-subtle);border-radius:var(--radius-sm);overflow:hidden}
.seg{position:absolute;top:2px;bottom:2px;min-width:6px;border-radius:4px;background:var(--action)}.seg-key{display:inline-block;width:12px;height:12px;border-radius:3px;margin:0 4px 0 10px;vertical-align:-2px;background:var(--action)}
.k-tests{background:var(--info-border)}.k-approved{background:var(--success-border)}.k-built,.k-build{background:var(--action)}.k-fix,.k-review{background:var(--warning-border)}.k-brief{background:var(--border-strong)}
.tl-axis{display:flex;justify-content:space-between;font-size:12px;margin:4px 0 0 74px}.tl-legend{font-size:12px;margin:6px 0 0}
ul.cards li.slice{padding:16px 0;scroll-margin-top:190px}ul.cards h4{margin:14px 0 6px}ul.cards .cardhead{margin-top:0;font-size:17px}ul.cards details{margin:6px 0;padding:8px 12px}
.dbtables{display:flex;flex-wrap:wrap;gap:12px}.dbtable{border:1.5px solid var(--border-strong);border-radius:var(--radius-md);padding:8px 12px;min-width:160px;background:var(--surface)}.dbtable.new{border-style:dashed;border-color:var(--action)}
.dbtable ul{list-style:none;margin:6px 0 0;padding:0;font-size:13px}.col.new{color:var(--success-text);font-weight:650}.col.new::after{content:' · new';font-size:11px}.col.changed{color:var(--warning-text)}.col.removed{text-decoration:line-through;color:var(--text-muted)}
.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.shots figure{margin:0}.shots figcaption{font-size:12px;color:var(--text-muted)}
.shots img,.built img{width:100%;height:auto;display:block;border:1px solid var(--border);border-radius:var(--radius-md)}
.pair{display:grid;gap:20px;grid-template-columns:minmax(0,1fr)}.pair.on{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.built{margin:0}.built figcaption{font-size:12px;color:var(--text-muted);margin-bottom:6px}
fieldset.answer{border:1px solid var(--border);border-radius:var(--radius-lg);margin:0 0 16px;padding:10px 14px;display:grid;gap:6px;font-size:14px}
fieldset.answer textarea,#answersout{width:100%;font:inherit;font-size:14px;padding:8px;border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--surface)}
ol.guide{list-style:none;padding:0;margin:0}ol.guide li{padding:10px 0;border-bottom:1px solid var(--border)}ol.guide .num{font-weight:800;margin-right:8px}ol.guide pre{white-space:pre-wrap;font-size:12px}
@media(max-width:700px){.pair.on{grid-template-columns:minmax(0,1fr)}.tl-axis{margin-left:0}.slicechips{top:59px}}
@media(max-width:1100px){.layout{grid-template-columns:230px 1fr}.below{grid-template-columns:1fr}}
@media(max-width:700px){header{padding:24px 16px}main{padding:20px 16px}nav{padding:10px 16px;gap:6px}nav button{font-size:13px;padding:8px 12px}
.layout{display:block}.sidebar{position:static;max-height:260px;margin-bottom:18px;border-bottom:1px solid var(--border)}.card{padding:18px}
.grid2{grid-template-columns:1fr}h2{font-size:24px}.viewport{max-height:480px}.flowrow{grid-template-columns:1fr 1fr!important}.flowrow .bar{grid-column:1/-1!important}}
`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const m = C.meta;
const PAGE_BUDGET_BYTES = 12e6;
const TABS = [...(hasProgress ? [['progress', 'Build progress']] : []), ['stories', 'User stories'], ['build', 'How it works &amp; build'], ['questions', 'Questions &amp; next steps']];
const tabButton = ([id, label], i) => `<button role="tab" id="tab-${id}" data-tab="${id}" aria-selected="${i === 0}" aria-controls="${id}"${i ? ' tabindex="-1"' : ''}>${label}</button>`;
const footerLinks = [['source-mapping.json', 'Story source mapping'], ['report.md', 'Review report']];
if (m.scopeMarkdown) footerLinks.push([m.scopeMarkdown, 'Technical scope (markdown)']);

const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(m.title)}</title><style>${TOKENS}${CSS}${C.css || ''}</style></head><body>
<header><div class="brand">${esc(m.product)}</div>
<h1>${esc(m.heading)}</h1><p>${esc(m.intro)}</p><small>${esc(m.byline)}</small></header>
<nav role="tablist" aria-label="Scope sections">
${TABS.map(tabButton).join('\n')}</nav>
<main>
${hasProgress ? `<section id="progress" role="tabpanel" aria-labelledby="tab-progress"></section>\n` : ''}<section id="stories" role="tabpanel" aria-labelledby="tab-stories"${hasProgress ? ' hidden' : ''}><div class="layout"><aside><div class="sidebar" id="storylist"></div></aside>
<div><article class="card"><div class="storyhead" id="storyhead"></div>
<div class="walk"><div class="pair" id="pair"><div><div class="frame"><div class="chrome"><i></i><i></i><i></i><span id="screentitle"></span><span class="st" id="screenstatus"></span></div>
<div class="viewport" id="viewport"><div class="sizer" id="sizer"></div></div></div>
<p class="legend muted" id="legend"></p></div><figure class="built" id="built" hidden></figure></div>
<div class="below"><div class="caption" aria-live="polite" id="caption"></div>
<div><div class="controls"><button id="prev">← Previous</button><button id="next" class="next">Next →</button></div>
<div id="outcome"></div><div id="steps" class="steps" aria-label="Walkthrough steps"></div></div></div></div>
<div id="related" class="rel"></div>
<details id="storyq"><summary>Questions for this story</summary><div id="storyquestions"></div></details>
<details><summary>Screen source</summary><p class="muted" id="source"></p></details></article></div></div></section>
<section id="build" role="tabpanel" aria-labelledby="tab-build" hidden></section>
<section id="questions" role="tabpanel" aria-labelledby="tab-questions" hidden></section>
</main>
<footer>Works offline. ${footerLinks.map(([href, label]) => `<a href="${esc(href)}">${label}</a>`).join(' · ')}</footer>
<script>const D=${JSON.stringify(DATA).replace(/</g, '\\u003c')};</script>
${hasProgress ? `<script>${fs.readFileSync(path.join(HERE, 'progress.js'), 'utf8')}</script>\n` : ''}<script>${fs.readFileSync(path.join(HERE, 'page.js'), 'utf8')}</script></body></html>`;

function checkBudget(html) {
  const bytes = Buffer.byteLength(html);
  if (bytes <= PAGE_BUDGET_BYTES) return;
  const fromDesign = file => path.relative(path.join(CONTENT_DIR, '..'), file);
  const contentImages = Object.values(C.images || {}).map(img => path.resolve(CONTENT_DIR, img.path)).map(file => ({ file: fromDesign(file), bytes: fs.statSync(file).size }));
  const shots = Object.values(progress).flatMap(p => (p.fe?.shots || []).map(sh => ({ file: `_build/evidence/${p.slice}/${sh.file}`, bytes: sh.bytes })));
  const largest = [...contentImages, ...shots].sort((a, b) => b.bytes - a.bytes).slice(0, 5);
  throw new Error(`index.html is ${(bytes / 1e6).toFixed(1)} MB, over the 12 MB budget. Largest images: ${largest.map(i => `${i.file} (${(i.bytes / 1e6).toFixed(1)} MB)`).join(', ')}`);
}

checkBudget(HTML);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), HTML);

const mapping = {
  generated_from: path.basename(CONTENT), code_read: m.codeRead || null,
  images: Object.fromEntries(Object.entries(C.images || {}).map(([k, v]) => [k, { file: v.path, size: [v.w, v.h], origin: v.origin }])),
  stories: C.stories.map(s => ({
    id: s.id, theme: s.theme, actor: s.actor, title: s.title, tag: s.tag || null,
    steps: s.steps.map(st => {
      const sc = C.screens[st.screen];
      return { screen: st.screen, status: sc.status, image: sc.img || null, crop: sc.crop || null, action: st.action };
    }),
    questions: s.questions || [], related: s.related || [],
  })),
  questions: (C.questions || []).map(({ id, who, text }) => ({ id, who, text })),
};
fs.writeFileSync(path.join(OUT, 'source-mapping.json'), JSON.stringify(mapping, null, 2));

// The same checklist as markdown, for reading in a terminal or pasting into a PR.
if (plan) {
  const lines = ['# Plan checklist', '', `Generated from ${path.basename(CONTENT)} and progress/*.json. Slice threads update it; nobody edits it.`, ''];
  for (const sl of plan.slices) {
    const p = progress[sl.id] || { status: 'todo' };
    lines.push(`- [${p.status === 'done' ? 'x' : ' '}] **${sl.id} · ${sl.layer}** ${sl.name} · ${p.status}${p.mr ? ' · ' + p.mr : ''}`);
    for (const r of p.review || []) lines.push(`  - \`${r.file}\`${r.lines ? ' ' + r.lines : ''}: ${r.why}`);
    if (p.dod) lines.push(`  - DoD: ${p.dod}`);
  }
  if (closeout) lines.push('', `Close-out: ${closeout.summary}`);
  fs.writeFileSync(path.join(OUT, 'plan-checklist.md'), lines.join('\n') + '\n');
}
console.log('wrote', path.join(OUT, 'index.html'), (fs.statSync(path.join(OUT, 'index.html')).size / 1e6).toFixed(2) + ' MB');

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const WAITS_ON_YOU = ['review', 'tests approved'];
const STATUS_CLASS = { todo: '', 'tests approved': 'tests', 'in progress': 'progress', review: 'review', done: 'done' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readJson(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

async function readEpic(entry, base) {
  if (!entry.design) fail(`roadmap.mjs: ${entry.id}: no "design" folder in the roadmap list`);
  const design = path.resolve(base, entry.design);
  const content = path.join(design, '_build', 'content.mjs');
  if (!fs.existsSync(content)) fail(`roadmap.mjs: ${entry.id}: no _build/content.mjs in ${design}`);
  const C = await import(pathToFileURL(content).href);
  const plan = C.plan || null;
  const progressFile = sl => path.join(design, '_build', 'progress', `${sl.id}.json`);
  const progress = Object.fromEntries((plan?.slices || []).map(sl => [sl.id, readJson(progressFile(sl)) || { status: 'todo' }]));
  return { ...entry, title: entry.title || C.meta?.title || '', design, plan, progress };
}

function latestShot(epic) {
  const withShots = epic.plan.slices.filter(sl => epic.progress[sl.id].fe?.shots?.length);
  const slice = withShots.at(-1);
  if (!slice) return null;
  const shot = [...epic.progress[slice.id].fe.shots].sort((a, b) => b.width - a.width)[0];
  const file = path.join(epic.design, '_build', 'evidence', slice.id, shot.file);
  const mime = MIME[path.extname(file).toLowerCase()];
  if (!mime || !fs.existsSync(file)) return null;
  return { src: `data:${mime};base64,` + fs.readFileSync(file).toString('base64'), caption: `Slice ${slice.id} · ${shot.flow} step ${shot.step}` };
}

function planBody(epic) {
  const slices = epic.plan.slices;
  const statusOf = sl => epic.progress[sl.id].status || 'todo';
  const done = slices.filter(sl => statusOf(sl) === 'done').length;
  const waits = slices.filter(sl => WAITS_ON_YOU.includes(statusOf(sl))).length;
  const hours = slices.reduce((n, sl) => n + (Number(sl.hours) || 0), 0);
  const chip = sl => `<span class="sst ${STATUS_CLASS[statusOf(sl)] ?? ''}">${esc(sl.id)} · ${esc(sl.layer)} · ${esc(statusOf(sl))}</span>`;
  const shot = latestShot(epic);
  const figure = shot ? `<figure><img src="${shot.src}" alt="${esc(shot.caption)}"><figcaption>${esc(shot.caption)}</figcaption></figure>` : '';
  return `<p class="big">${done} of ${slices.length} slices done</p><p>Estimate ${hours} h${waits ? ` · <b>${waits} waits on you</b>` : ''}</p>
    <div class="chips">${slices.map(chip).join('')}</div>${figure}`;
}

function column(epic, outDir) {
  const link = path.relative(outDir, path.join(epic.design, 'scope', 'index.html')).split(path.sep).join('/');
  const tracker = /^https?:\/\//.test(epic.plane || '') ? ` · <a href="${esc(epic.plane)}">tracker</a>` : '';
  const body = epic.plan ? planBody(epic) : '<p class="muted">flows only</p>';
  return `<section class="epic card" data-epic="${esc(epic.id)}"><h2>${esc(epic.id)}</h2><p>${esc(epic.title)}</p>${body}
    <p><a href="${esc(link)}">Open the scope page</a>${tracker}</p></section>`;
}

const CSS = `*{box-sizing:border-box}body{margin:0;background:var(--surface-subtle);color:var(--text-body);font:16px/1.55 var(--font-sans)}
header{padding:28px 5vw;border-bottom:1px solid var(--border);background:var(--surface-tint)}h1{margin:0;color:var(--text-heading);font-size:clamp(26px,4vw,40px)}
main{padding:24px 5vw 48px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px;align-items:start}
.card{overflow-wrap:anywhere;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-panel);padding:22px;box-shadow:var(--shadow-sm);min-width:0}
h2{margin:0;color:var(--text-heading)}.big{font-size:26px;font-weight:800;color:var(--text-heading);margin:8px 0 0}.muted{color:var(--text-muted)}a{color:var(--action)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.sst{font-size:12px;font-weight:700;border-radius:var(--radius-pill);padding:2px 9px;background:var(--surface-subtle);color:var(--text-muted)}
.sst.done{background:var(--success-surface);color:var(--success-text)}.sst.review,.sst.tests{background:var(--warning-surface);color:var(--warning-text)}.sst.progress{background:var(--info-surface);color:var(--action)}
figure{margin:12px 0 0}figure img{width:100%;height:auto;display:block;border:1px solid var(--border);border-radius:var(--radius-md)}figcaption{font-size:12px;color:var(--text-muted)}
@media(max-width:700px){header,main{padding-left:16px;padding-right:16px}}`;

async function roadmap(file) {
  if (!file) fail('Usage: node .claude/skills/scope-page/roadmap.mjs <roadmap.json>');
  const listFile = path.resolve(file);
  const list = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  const outDir = path.dirname(listFile);
  const epics = [];
  for (const entry of list.epics || []) epics.push(await readEpic(entry, outDir));
  const title = list.title || 'Roadmap';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${fs.readFileSync(path.join(HERE, 'tokens.css'), 'utf8')}${CSS}</style></head><body>
<header><h1>${esc(title)}</h1><p class="muted">${epics.length} epics · built ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC</p></header>
<main>${epics.map(epic => column(epic, outDir)).join('\n')}</main></body></html>`;
  const out = path.join(outDir, 'roadmap.html');
  fs.writeFileSync(out, html);
  console.log('wrote', out, (Buffer.byteLength(html) / 1e6).toFixed(2) + ' MB');
}

await roadmap(process.argv[2]);

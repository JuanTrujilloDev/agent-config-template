(function () {
  'use strict';
  const root = document.getElementById('progress');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const progress = D.progress;
  const STATUS_CLASS = { todo: '', 'tests approved': 'tests', 'in progress': 'progress', review: 'review', done: 'done' };
  const statusOf = id => (progress[id] || {}).status || 'todo';
  const when = iso => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const later = (a, b) => (Date.parse(b) > Date.parse(a) ? b : a);
  const pill = status => `<span class="sst ${STATUS_CLASS[status] ?? ''}">${esc(status)}</span>`;

  function header() {
    const slices = D.plan.slices;
    const done = slices.filter(sl => statusOf(sl.id) === 'done').length;
    const waiting = slices.filter(sl => statusOf(sl.id) === 'review').length;
    const hours = slices.reduce((n, sl) => n + (Number(sl.hours) || 0), 0);
    return `<div class="card" id="progresshead"><p class="big">${done} of ${slices.length} slices done</p><p>Estimate ${hours} h · ${waiting} waiting on review</p></div>`;
  }

  function chips() {
    const chip = sl => `<a class="chip lay-${esc(sl.layer)}" href="#card-${esc(sl.id)}">${esc(sl.id)} · ${esc(sl.layer)} · ${esc(statusOf(sl.id))}</a>`;
    return `<nav class="slicechips" aria-label="Jump to a slice">${D.plan.slices.map(chip).join('')}</nav>`;
  }

  function segmentsOf(sl) {
    const runs = (D.runs || []).filter(r => String(r.slice) === sl.id);
    if (runs.length) return runs.map(r => ({ kind: r.kind, start: r.start, end: r.end }));
    const phases = (progress[sl.id] || {}).phases || [];
    const endOf = (ph, i) => phases[i + 1]?.at ?? later(ph.at, progress[sl.id].updated ?? ph.at);
    return phases.map((ph, i) => ({ kind: ph.kind, start: ph.at, end: endOf(ph, i) }));
  }

  function timeline() {
    const rows = D.plan.slices.map(sl => ({ sl, segs: segmentsOf(sl) })).filter(r => r.segs.length);
    if (!rows.length) return '<div class="card" id="timeline"><h3>Timeline</h3><p class="muted">No phases yet: the timeline starts with the first commit.</p></div>';
    const times = rows.flatMap(r => r.segs.flatMap(s => [Date.parse(s.start), Date.parse(s.end)]));
    const t0 = Math.min(...times);
    const span = Math.max(Math.max(...times) - t0, 1);
    const pct = t => ((Date.parse(t) - t0) / span) * 100;
    const seg = s => `<span class="seg k-${esc(s.kind)}" data-start="${esc(s.start)}" title="${esc(s.kind)} · ${esc(when(s.start))}" style="left:min(${pct(s.start).toFixed(3)}%, calc(100% - 6px));width:${(pct(s.end) - pct(s.start)).toFixed(3)}%"></span>`;
    const row = r => `<div class="tl-row" data-slice="${esc(r.sl.id)}"><span class="tl-label">${esc(r.sl.id)} · ${esc(r.sl.layer)}</span><div class="tl-track">${r.segs.map(seg).join('')}</div></div>`;
    const kinds = [...new Set(rows.flatMap(r => r.segs.map(s => s.kind)))];
    return `<div class="card" id="timeline"><h3>Timeline</h3>${rows.map(row).join('')}
      <p class="tl-axis muted"><span>${esc(when(new Date(t0).toISOString()))}</span><span>${esc(when(new Date(t0 + span).toISOString()))}</span></p>
      <p class="tl-legend">${kinds.map(k => `<span class="seg-key k-${esc(k)}"></span>${esc(k)}`).join(' ')}</p></div>`;
  }

  function reviewList(p) {
    const files = (p.review || []).map(r => `<li><code>${esc(r.file)}</code>${r.lines ? ' ' + esc(r.lines) : ''}: ${esc(r.why)}</li>`);
    const items = p.dod ? [...files, `<li>DoD: ${esc(p.dod)}</li>`] : files;
    return items.length ? `<h4>Files to review</h4><ul>${items.join('')}</ul>` : '';
  }

  function doneWhen(p) {
    const items = (p.done_when || []).map(d => `<li><code>${esc(d.test)}</code>${d.ts?.length ? ' → ' + esc(d.ts.join(', ')) : ''}</li>`);
    return items.length ? `<h4>Done when</h4><ul>${items.join('')}</ul>` : '';
  }

  function linesByRow(p) {
    if (!p.lines) return '';
    const files = row => row.files.map(f => `<li><code>${esc(f.path)}</code> +${f.add} −${f.del}${f.new ? ' · new' : ''}</li>`).join('');
    const rows = (p.lines.rows || []).map(row => `<details><summary>${esc(row.row)} · +${row.add} −${row.del} · ${row.files.length} files</summary><ul>${files(row)}</ul></details>`).join('');
    return `<h4>Lines by row · +${p.lines.code} code, +${p.lines.test} test, +${p.lines.docs} docs, −${p.lines.del}</h4>${rows}`;
  }

  function testsAndReviews(p) {
    const counts = Object.entries(p.tests || {}).filter(([, t]) => typeof t === 'object');
    const verdict = t => `${t.passed ? 'passed' : 'failed'} · ${t.findings} findings`;
    const tally = t => `${t.passed} passed · ${t.failed} failed · ${t.skipped} skipped`;
    const report = ([name, t]) => `<li><b>${esc(name)}</b> ${'findings' in t ? verdict(t) : tally(t)}</li>`;
    const note = p.tests?.suite_note ? `<p class="muted">${esc(p.tests.suite_note)}</p>` : '';
    const round = r => [`Round ${r.round}`, r.by, r.axis, `${r.blockers ?? 0} blockers, ${r.fixed ?? 0} fixed`, r.note].filter(Boolean).map(esc).join(' · ');
    const rounds = (p.reviews || []).map(r => `<li>${round(r)}</li>`);
    const list = counts.length ? `<ul>${counts.map(report).join('')}</ul>` : '';
    const tests = list || note ? `<h4>Tests</h4>${list}${note}` : '<h4>Tests</h4><p class="muted">Not recorded.</p>';
    return tests + (rounds.length ? `<h4>Review rounds</h4><ul>${rounds.join('')}</ul>` : '');
  }

  function dbDiagram(db) {
    const col = c => `<li class="col ${esc(c.state)}" data-col="${esc(c.name)}">${esc(c.name)} <small>${esc(c.type || '')}${c.fk ? ' → ' + esc(c.fk) : ''}</small></li>`;
    const constraints = t => (t.constraints?.length ? `<small>${esc(t.constraints.join(', '))}</small>` : '');
    const table = t => `<div class="dbtable ${esc(t.state)}" data-table="${esc(t.name)}"><b>${esc(t.name)}</b><ul>${(t.columns || []).map(col).join('')}</ul>${constraints(t)}</div>`;
    const migration = m => `${esc(m.name)}${m.kind === 'data' ? ' (data)' : ''}`;
    return `<h4>Tables</h4><div class="dbtables">${(db.tables || []).map(table).join('')}</div><p class="muted">Migrations: ${(db.migrations || []).map(migration).join(', ')}</p>`;
  }

  function endpoints(list) {
    const row = e => `<tr><td>${esc(e.method)}</td><td><code>${esc(e.path)}</code></td><td><code>${esc(e.file)}</code></td></tr>`;
    return `<h4>Endpoints</h4><div class="tablewrap"><table class="t"><tbody>${list.map(row).join('')}</tbody></table></div>`;
  }

  function shots(fe) {
    const shot = sh => `<figure><img src="${sh.src}" alt="Built ${esc(sh.flow)} step ${esc(sh.step)} at ${esc(sh.width)} px"><figcaption>${esc(sh.flow)} · step ${esc(sh.step)} · ${esc(sh.width)} px${sh.caption ? ' · ' + esc(sh.caption) : ''}</figcaption></figure>`;
    const grid = (fe.shots || []).length ? `<div class="shots">${fe.shots.map(shot).join('')}</div>` : '<p class="muted">No captures.</p>';
    return `<h4>Screens</h4>${grid}${fe.visual ? `<p>${esc(fe.visual)}</p>` : ''}`;
  }

  function layerEvidence(p) {
    return (p.db ? dbDiagram(p.db) : '') + (p.endpoints ? endpoints(p.endpoints) : '') + (p.fe ? shots(p.fe) : '');
  }

  function cardHead(sl, p) {
    const plainMr = p.mr ? ' · ' + esc(p.mr) : '';
    const mr = /^https?:\/\//.test(p.mr_url || '') ? ` · <a href="${esc(p.mr_url)}">${esc(p.mr || 'MR')}</a>` : plainMr;
    const facts = [p.branch && `<code>${esc(p.branch)}</code>`, p.head && `head <code>${esc(p.head)}</code>`, p.updated && esc(when(p.updated))].filter(Boolean).join(' · ');
    return `<h4 class="cardhead"><span class="box${p.status === 'done' ? ' on' : ''}">${p.status === 'done' ? '✓' : ''}</span>${esc(sl.id)} · ${esc(sl.layer)} · ${esc(sl.name)}${mr} · ${pill(p.status)}</h4><p class="muted">${facts}</p>`;
  }

  function sliceItem(sl) {
    const p = progress[sl.id];
    if (!p) return `<li class="slice todo" id="card-${esc(sl.id)}"><span class="box"></span><b>${esc(sl.id)} · ${esc(sl.layer)}</b> ${esc(sl.name)} · ${pill('todo')}</li>`;
    const includes = p.includes ? `<p>${esc(p.includes)}</p>` : '';
    return `<li class="slice" id="card-${esc(sl.id)}">${cardHead(sl, p)}${includes}${doneWhen(p)}${linesByRow(p)}${testsAndReviews(p)}${layerEvidence(p)}${reviewList(p)}</li>`;
  }

  function slices() {
    return `<div class="card"><h3>Slices</h3><ul class="check cards" id="plancheck">${D.plan.slices.map(sliceItem).join('')}</ul></div>`;
  }

  function closeout() {
    const c = D.closeout;
    if (!c) return '';
    return `<div class="card" id="closeout"><h3>Close-out</h3><p class="big">${esc(c.summary)}</p><p class="muted">From ${esc(c.source)}.</p></div>`;
  }

  function guideChecklist() {
    const steps = D.guide.steps;
    const item = (st, i) => {
      const p = progress[st.id] || {};
      const status = p.status || 'todo';
      const check = p.check ? `<pre>${esc(p.check)}</pre>` : '';
      return `<li data-status="${esc(status)}"><span class="num">${i + 1}.</span><b>${esc(st.title)}</b>${st.where ? ` <small>${esc(st.where)}</small>` : ''} · ${pill(status)}${check}</li>`;
    };
    const done = steps.filter(st => statusOf(st.id) === 'done').length;
    return `<div class="card"><h3>Guide · ${done} of ${steps.length} steps done</h3><ol class="guide" id="guide">${steps.map(item).join('')}</ol></div>`;
  }

  const planView = () => `${header()}${chips()}${timeline()}${slices()}${closeout()}`;
  root.innerHTML = `<h2>Build progress</h2>${D.guide ? guideChecklist() : planView()}`;
})();

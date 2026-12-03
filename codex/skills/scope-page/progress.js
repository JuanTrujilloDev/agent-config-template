(function () {
  'use strict';
  const root = document.getElementById('progress');
  if (!root || !D.plan) return;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const progress = D.progress || {};
  const STATUS_CLASS = { todo: '', 'tests approved': 'tests', 'in progress': 'progress', review: 'review', done: 'done' };
  const statusOf = sl => (progress[sl.id] || {}).status || 'todo';

  function reviewList(p) {
    const files = (p.review || []).map(r => `<li><code>${esc(r.file)}</code>${r.lines ? ' ' + esc(r.lines) : ''}: ${esc(r.why)}</li>`);
    const items = p.dod ? [...files, `<li>DoD: ${esc(p.dod)}</li>`] : files;
    return items.length ? `<ul>${items.join('')}</ul>` : '';
  }

  function checklistItem(sl) {
    const p = progress[sl.id] || {};
    const st = statusOf(sl);
    return `<li class="slice"><span class="box${st === 'done' ? ' on' : ''}">${st === 'done' ? '✓' : ''}</span><b>${esc(sl.id)} · ${esc(sl.layer)}</b> ${esc(sl.name)}` +
      `${p.mr ? ' · ' + esc(p.mr) : ''} · <span class="sst ${STATUS_CLASS[st]}">${esc(st)}</span>${p.updated ? ` <small>${esc(p.updated)}</small>` : ''}${reviewList(p)}</li>`;
  }

  function planChecklist() {
    const done = D.plan.slices.filter(sl => statusOf(sl) === 'done').length;
    return `<div class="card" id="plancheck"><h3>Plan checklist · ${done} of ${D.plan.slices.length} done</h3><p class="muted">Each slice's own thread writes its progress file; this list only reads them. Files to review come from the slice's Placement rows.</p><ul class="check">${D.plan.slices.map(checklistItem).join('')}</ul></div>`;
  }

  function closeout() {
    const c = D.closeout;
    if (!c) return '';
    return `<div class="card" id="closeout"><h3>Close-out</h3><p class="big">${esc(c.summary)}</p><p class="muted">From ${esc(c.source)}.</p></div>`;
  }

  root.innerHTML = `<h2>Build progress</h2>${planChecklist()}${closeout()}`;
})();

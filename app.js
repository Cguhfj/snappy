const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const usd = (n) => (n == null ? '—' : `$${Number(n).toFixed(2)}`);
let STATUS = null;
let LAST = null;

async function api(path, data) {
  const res = await fetch(path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {});
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || res.statusText);
  return json;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2800); }

function feeLine(r) {
  if (r.feesStatus === 'unverified') return `Base ${usd(r.price)} · fees not stated`;
  if (r.feesStatus === 'included') return `Seller says fees included`;
  const parts = [`Base ${usd(r.price)}`];
  if (r.perTicketPercent) parts.push(`+ ${r.perTicketPercent}% fee`);
  if (r.perTicketFees) parts.push(`+ ${usd(r.perTicketFees)}/ticket`);
  if (r.perOrderFees) parts.push(`+ ${usd(r.perOrderFees)}/order`);
  return parts.join(' ');
}
function card(r, kind, i) {
  const tier = STATUS.tiers[r.tier] ?? r.tier;
  return `<article class="card ${kind}">
    <div class="card-head">${kind === 'ranked' ? `<span class="rank">#${i + 1}</span>` : ''}
      <div><h4>${esc(tier)}</h4><p class="raw">“${esc(r.section)}” · ${esc(r.seller)}</p></div>
      <div class="price"><strong>${r.allIn == null ? 'Unknown' : usd(r.allIn)}</strong><span>${r.allIn == null ? 'all-in' : 'per ticket, all-in'}</span></div>
    </div>
    <p class="fees">${esc(feeLine(r))}${r.orderTotal != null ? ` · order total ${usd(r.orderTotal)}` : ''}</p>
    ${r.flags?.length ? `<p class="flags">${r.flags.map((f) => `<span>${esc(f)}</span>`).join('')}</p>` : ''}
    ${kind === 'excluded' ? `<p class="why">Excluded: ${esc(r.reason)}</p>` : `<p class="why">${esc(r.reason)} <span class="src">${esc(r.source)}${r.confidence && r.confidence !== 'n/a' ? ` · ${esc(r.confidence)} confidence` : ''}</span></p>`}
    ${kind !== 'excluded' ? `<div class="actions">
      <button data-act="seller" data-id="${r.id}">Go to seller (mock)</button>
      <button data-act="alert" data-id="${r.id}" data-price="${r.allIn ?? r.price}">Set price alert</button>
      <button data-act="report" data-id="${r.id}" class="ghost">Report a problem</button></div>` : ''}
  </article>`;
}

function render(data) {
  LAST = data;
  const m = data.meta;
  $('#meta').innerHTML = m.engine === 'ai'
    ? `AI step: <strong>${esc(m.model)}</strong> · ${m.cached ? 'saved result reused' : `${m.latencyMs} ms`} · ${m.inputTokens + m.outputTokens} tokens · est. ${usd(m.costUsd)} for ${STATUS.listingCount} listings`
    : `<strong>Rules baseline</strong>${m.fallback ? ` — AI failed (${esc(m.error)}), so rules were used` : ''}${m.note ? ` — ${esc(m.note)}` : ''}`;
  const sec = (title, sub, items, kind) => `<h3>${title} <span class="pill">${items.length}</span></h3><p class="muted">${sub}</p>${items.length ? items.map((r, i) => card(r, kind, i)).join('') : '<p class="empty">None.</p>'}`;
  $('#results').innerHTML =
    sec('Comparable options', 'Verified all-in prices, cheapest first. Always confirm the final price on the seller’s checkout page.', data.ranked, 'ranked') +
    sec('Needs checking', 'Could not be verified, so Snappy will not rank these. Sent to the review queue.', data.needsCheck, 'check') +
    `<details><summary>Excluded (${data.excluded.length})</summary>${data.excluded.map((r) => card(r, 'excluded')).join('')}</details>`;
  renderReview();
}

function renderReview() {
  const items = LAST ? LAST.needsCheck : [];
  $('#review-count').textContent = items.length;
  const tierOpts = Object.keys(STATUS.tiers).map((k) => `<option value="${k}">${esc(k)}</option>`).join('');
  const overrides = STATUS.overrides || {};
  $('#review-list').innerHTML = (items.length ? items.map((r) => `<article class="card check">
      <h4>${esc(r.id)} · “${esc(r.section)}”</h4>
      <p class="raw">${esc(r.seller)} · ${esc(r.feeText || 'structured fees')} ${r.notes ? `· ${esc(r.notes)}` : ''}</p>
      <p class="flags">${r.flags.map((f) => `<span>${esc(f)}</span>`).join('')}</p>
      <p class="why">${esc(r.source)} reading: ${esc(STATUS.tiers[r.tier] ?? r.tier)} — ${esc(r.reason)}</p>
      <div class="actions">
        <button data-review="approve" data-id="${r.id}">Approve as read</button>
        <select data-tierfor="${r.id}"><option value="">Correct tier…</option>${tierOpts}</select>
        <button data-review="tier" data-id="${r.id}">Save tier</button>
        <button data-review="unverified" data-id="${r.id}" class="ghost">Fees unverifiable</button>
      </div></article>`).join('') : '<p class="empty">Nothing waiting. Run a comparison first.</p>') +
    (Object.keys(overrides).length ? `<h3>Saved corrections</h3>${Object.entries(overrides).map(([id, o]) => `<p class="muted">${esc(id)}: ${esc(JSON.stringify(o))} <button class="ghost" data-review="clear" data-id="${esc(id)}">Undo</button></p>`).join('')}` : '');
}

async function run(e) {
  e?.preventDefault();
  const f = new FormData($('#search'));
  const q = { qty: Number(f.get('qty')), budget: f.get('budget') === '' ? null : Number(f.get('budget')), tiers: f.getAll('tier'), needTogether: f.get('needTogether') === 'on', engine: f.get('engine') };
  $('#results').innerHTML = '<p class="muted">Reading listings…</p>';
  try { render(await api('/api/compare', q)); } catch (err) { $('#results').innerHTML = `<p class="error">${esc(err.message)}</p>`; }
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.tab) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-active', b === t));
    document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.id !== `tab-${t.dataset.tab}`));
  }
  const id = t.dataset.id;
  if (t.dataset.act === 'seller') toast('Mock link — in a live version this opens the seller page. Snappy never completes a purchase.');
  if (t.dataset.act === 'alert') {
    const target = prompt('Alert me when the all-in price per ticket drops below ($):', Math.floor(Number(t.dataset.price) * 0.9));
    if (target) { await api('/api/alert', { listingId: id, target }); toast('Alert saved (simulated — no notifications are sent).'); }
  }
  if (t.dataset.act === 'report') {
    $('#report-what').textContent = `Listing ${id}`; $('#report').dataset.id = id; $('#report').showModal();
  }
  if (t.dataset.review) {
    const reviewer = $('#reviewer').value.trim() || 'team';
    const payload = { id, reviewer, action: t.dataset.review };
    if (t.dataset.review === 'tier') { payload.tier = document.querySelector(`[data-tierfor="${id}"]`).value; if (!payload.tier) return toast('Pick a tier first.'); }
    if (t.dataset.review === 'unverified') payload.feesStatus = 'unverified';
    await api('/api/review', payload);
    STATUS = await api('/api/status');
    toast('Review saved. Re-running comparison…');
    await run();
  }
});
$('#report-send').addEventListener('click', async () => {
  const id = $('#report').dataset.id;
  await api('/api/review', { id, action: 'report', reviewer: 'fan report', note: $('#report-kind').value, feesStatus: $('#report-kind').value === 'fees' ? 'unverified' : undefined });
  STATUS = await api('/api/status');
  toast('Thanks — this listing is now marked for review.');
  run();
});
$('#search').addEventListener('submit', run);

(async () => {
  STATUS = await api('/api/status');
  $('#event').innerHTML = `<h1>${esc(STATUS.event.name)}</h1><p class="muted">${esc(STATUS.event.venue)} · ${esc(STATUS.event.date)} · ${STATUS.listingCount} synthetic listings from 4 mock sellers</p>`;
  $('#tier-boxes').innerHTML = Object.entries(STATUS.tiers).filter(([k]) => k !== 'UNKNOWN')
    .map(([k, v]) => `<label class="check" title="${esc(v)}"><input type="checkbox" name="tier" value="${k}" /> ${esc(v.split(' (')[0])}</label>`).join('');
  if (!STATUS.aiAvailable) {
    document.querySelector('input[value="rules"]').checked = true;
    document.querySelector('input[value="ai"]').disabled = true;
    document.querySelector('input[value="ai"]').parentElement.title = 'Add ANTHROPIC_API_KEY to .env and restart to enable';
  }
  run();
})();

/* PICK & PACK screens. Uses helpers from index.html (api, S, V, view, $, esc, toast, kvGet, kvSet, logout, money). */
window.pkRole = window.pkRole || (r => r === 'picker');
TITLES.pkhome = 'Pick & Pack';

(() => {
document.head.insertAdjacentHTML('beforeend', `<style>
.pk{padding-bottom:70px}.pkh{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.sw{border:0;border-radius:20px;padding:9px 16px;font:inherit;font-weight:700;background:var(--navy);color:#fff}.sw.on{background:#15803D}
.ctr{text-align:center}.clk{font:700 34px system-ui;font-variant-numeric:tabular-nums;color:#15803D;text-align:center;margin:8px}.clk.late{color:#B91C1C}
.bell{font-size:56px;text-align:center;animation:floaty 1s ease-in-out infinite}
.slide{position:relative;height:60px;border-radius:30px;background:#DCFCE7;margin:14px 0;overflow:hidden;user-select:none}
.slide span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#047857;font-weight:700;pointer-events:none}
.kn{position:absolute;left:4px;top:4px;width:52px;height:52px;border-radius:50%;background:#15803D;color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;touch-action:none;cursor:grab;z-index:2}
.loc{background:#FEF3C7;border-radius:8px;padding:12px;text-align:center;font-size:20px;margin:8px 0}
.pic{display:block;height:150px;max-width:100%;object-fit:contain;margin:8px auto;font-size:90px;line-height:150px;text-align:center}
.cells{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin-top:8px}.cells b{display:block;font-size:17px}
.rv{width:100%;border-collapse:collapse;font-size:14px}.rv td{padding:8px 4px;border-bottom:1px solid #EEF0F3}.rv .s{color:#B91C1C;font-weight:600}.rv .p{color:#B45309;font-weight:600}.rv .ok{color:#15803D;font-weight:600;text-align:left}
.nav{position:fixed;bottom:0;left:0;right:0;display:flex;background:#fff;border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
.nav button{flex:1;border:0;background:none;padding:10px;font:inherit;font-size:13px;color:var(--mut)}.nav button.on{color:var(--navy);font-weight:700;box-shadow:inset 0 3px var(--navy)}
</style>`);

let D = null, rev = null, tab = 'task', online = true, skew = 0, poll = 0, tick = 0, tune = 0, busy = false, shown = '', audio;
const here = () => S.view === 'pkhome' && S.user;
const mmss = s => (s < 0 ? '-' : '') + String(Math.floor(Math.abs(s) / 60)).padStart(2, '0') + ':' + String(Math.abs(s) % 60).padStart(2, '0');
const unlock = () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) {} };
addEventListener('pointerdown', unlock);

/* the pick tune repeats every 2.5 s while an order is waiting to be accepted */
function beep() {
  if (!here()) return tuneOn(false);
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  if (!audio) return;
  [660, 880, 990].forEach((f, i) => {
    const o = audio.createOscillator(); o.frequency.value = f; o.connect(audio.destination);
    o.start(audio.currentTime + i * .22); o.stop(audio.currentTime + i * .22 + .18);
  });
}
function tuneOn(on) { clearInterval(tune); tune = 0; if (on) { beep(); tune = setInterval(beep, 2500); } }

async function call(body) {
  try { const r = await api(body); if (!r.ok) toast(r.error); return r; }
  catch (e) { toast('No connection. Try again.'); return {ok: false}; }
}
async function load() {
  if (!here() || busy || !online) return;
  busy = true;
  const r = await call({action: 'pkState'});
  busy = false;
  if (r.ok && here() && online) use(r);
}
function use(r) {
  const was = D && D.order && D.order.status === 'Assigned' ? D.order.orderId : '';
  D = r; skew = r.now - Date.now();
  const o = r.order, offered = !!o && o.status === 'Assigned';
  if (offered && !tune) { tab = 'task'; tuneOn(true); }
  if (!offered && tune) tuneOn(false);
  if (was && (!o || o.orderId !== was)) toast('Time is over. The order went to another picker.');
  draw();
}

const rv = items => '<div class="card"><table class="rv">' + items.map(i => `<tr><td>${esc(i.name)}</td><td>${i.picked == null ? '-' : i.picked} / ${i.qty} ${esc(i.unit)}</td>
  <td class="${i.status === 'Picked' ? 'ok' : i.status === 'Partial' ? 'p' : i.status === 'Pending' ? '' : 's'}">${i.status === 'Pending' ? '' : esc(i.status)}</td></tr>`).join('') + '</table></div>';

function draw(force) {
  if (!here()) return;
  const o = online && D && D.order;
  const it = o && o.items.find(i => i.status === 'Pending');
  const key = [tab, online, !!rev, o && o.orderId, o && o.status, it && it.sku, D && D.stats.orders].join('|');
  if (!force && key === shown) return;                 // never wipe what the picker is doing
  shown = key;
  let h = '';
  if (tab === 'today') h = `<div class="rg"><div class="g"><b>${D ? D.stats.orders : 0}</b><span>Orders done</span></div><div class="o"><b>${D ? D.stats.items : 0}</b><span>Items picked</span></div></div>`;
  else if (tab === 'me') h = `<div class="card"><b>${esc(S.user.name)}</b><div class="mut">${esc(S.user.branch || 'All branches')}</div></div><button class="btn na" id="lo">Log out</button>`;
  else if (rev) h = `<div class="card ctr"><h2>Order complete</h2><div class="rg"><div class="g"><b>${rev.picked}</b><span>Picked</span></div><div class="o"><b>${rev.partial}</b><span>Partial</span></div><div class="r"><b>${rev.unavailable}</b><span>Unavailable</span></div></div>
    <p>Time taken <b>${mmss(rev.seconds)}</b> of ${rev.targetMin} min target</p></div>${rv(rev.items)}<button class="btn p" id="nx">Ready for next order</button>`;
  else if (!online) h = '<div class="card ctr"><h3>You are offline</h3><p class="mut">Go online to receive orders.</p></div>';
  else if (!o) h = '<div class="card ctr"><h3>Waiting for an order</h3><p class="mut">A tune plays when one arrives.</p><div class="clk" id="clk"></div></div>';
  else if (o.status === 'Assigned') h = `<div class="bell">&#128276;</div><h2 class="ctr">New order!</h2>
    <div class="card ctr"><b>${esc(o.shopName)}</b><div class="mut">${esc(o.route)} &middot; ${o.itemCount} items &middot; target ${o.targetMin} min</div></div>
    <div class="clk" id="clk"></div><div class="slide" id="sl"><div class="kn">&rsaquo;</div><span>Slide to accept &raquo;</span></div>`;
  else h = picking(o, it);
  view.innerHTML = `<div class="pk"><div class="pkh"><b>Hi, ${esc(S.user.name)}</b><span style="display:flex;align-items:center;gap:14px"><a id="lo2">Logout</a><button class="sw${online ? ' on' : ''}" id="sw">${online ? 'Online' : 'Offline'}</button></span></div>${h}</div>
    <div class="nav">${[['task', 'Task'], ['today', 'Today'], ['me', 'Profile']].map(([k, n]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  wire(o, it);
  clock();
}

function picking(o, it) {
  const n = o.items.filter(i => i.status !== 'Pending').length;
  const top = `<div class="clk" id="clk"></div><div class="row"><b>${esc(o.shopName)}</b><span>${n} / ${o.items.length}</span></div><div class="pbar"><i style="width:${n / o.items.length * 100}%"></i></div>`;
  if (!it) return top + '<div class="card ctr"><h3>All items picked</h3><p class="mut">Check the list, then tap Done.</p></div>' + rv(o.items) + '<button class="btn p" id="fin">Done</button>';
  const next = o.items.filter(i => i.status === 'Pending' && i !== it).slice(0, 3).map(i => esc(i.name)).join(', ');
  return top + `<div class="loc">Aisle <b>${esc(it.aisle || '-')}</b>, rack <b>${esc(it.rack || '-')}</b></div>
    ${it.image ? `<img class="pic" src="${esc(it.image)}" alt="">` : '<div class="pic">&#128230;</div>'}
    <div class="card"><b style="font-size:18px">${esc(it.name)}</b><div class="cells"><div><span class="mut">Code</span><b>${esc(it.sku)}</b></div>
    <div><span class="mut">Price</span><b>${it.price ? '&#8377;' + money(it.price) : '-'}</b></div><div><span class="mut">Quantity</span><b>${it.qty} ${esc(it.unit)}</b></div></div></div>
    <button class="btn p" id="pick">&#10003; Picked (${it.qty} ${esc(it.unit)})</button>
    <div class="acts"><button class="btn" id="part" style="flex:1">Partial</button><button class="btn na" id="miss" style="flex:1">Not available</button></div>
    ${next ? `<p class="mut">Next: ${next}</p>` : ''}`;
}

function slider(el, done) {
  const k = el.querySelector('.kn'); let x0 = null, max = 0, x = 0;
  k.onpointerdown = e => { x0 = e.clientX; max = el.clientWidth - k.offsetWidth - 8; k.setPointerCapture(e.pointerId); k.style.transition = 'none'; };
  k.onpointermove = e => { if (x0 === null) return; x = Math.max(0, Math.min(max, e.clientX - x0)); k.style.transform = `translateX(${x}px)`; };
  k.onpointerup = k.onpointercancel = () => {
    if (x0 === null) return; x0 = null; k.style.transition = 'transform .2s';
    if (x > max * .85) { k.style.transform = `translateX(${max}px)`; done(); } else { k.style.transform = ''; x = 0; }
  };
}

function wire(o, it) {
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  $('#sw').onclick = async () => { online = !online; await kvSet('pkOnline', online); if (!online) tuneOn(false); draw(); load(); };
  view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
  on('#lo', logout); on('#lo2', logout);
  if ($('#sl')) slider($('#sl'), async () => {
    tuneOn(false);                                       // tune stops the moment the picker accepts
    const r = await call({action: 'pkAccept', orderId: o.orderId});
    if (r.ok) use(r); else { shown = ''; load(); }
  });
  const save = async (status, q) => {
    if (busy) return toast('Please wait a moment');
    busy = true;
    const r = await call({action: 'pkItem', orderId: o.orderId, sku: it.sku, status, qty: q});
    busy = false;
    if (!r.ok) return;
    it.status = status; it.picked = q; draw();
  };
  on('#pick', () => save('Picked', it.qty));
  on('#part', () => {
    const v = parseFloat(String(prompt('How much did you find? (less than ' + it.qty + ' ' + it.unit + ')') || '').replace(',', '.'));
    if (!(v > 0 && v < it.qty) || (!it.dec && !Number.isInteger(v))) return toast('Enter a quantity between 0 and ' + it.qty);
    save('Partial', Math.round(v * 1000) / 1000);
  });
  on('#miss', () => { if (confirm('Mark this item as not available?')) save('Unavailable', 0); });
  on('#fin', async () => {
    busy = true; const r = await call({action: 'pkFinish', orderId: o.orderId}); busy = false;
    if (r.ok) { rev = Object.assign({}, r.summary, {items: r.summary.items}); D.order = null; draw(true); }
  });
  on('#nx', () => { rev = null; D = null; draw(true); load(); });
}

function clock() {
  const el = $('#clk'); if (!el || !D) return;
  const o = D.order, now = Date.now() + skew;
  let s;
  if (!o) s = D.lastEnd ? Math.floor((now - D.lastEnd) / 1000) : null;
  else if (o.status === 'Assigned') { s = Math.max(0, Math.ceil((o.acceptBy - now) / 1000)); if (s === 0) load(); }
  else s = o.targetMin * 60 - Math.floor((now - o.pickStart) / 1000);
  el.textContent = s === null ? '' : (o ? '' : 'Idle ') + mmss(s);
  el.classList.toggle('late', s < 0);
}

V.pkhome = async () => {
  clearInterval(poll); clearInterval(tick); tuneOn(false);
  D = null; rev = null; shown = ''; tab = 'task';
  online = (await kvGet('pkOnline')) !== false;
  draw(); load();
  tick = setInterval(() => here() && clock(), 1000);
  poll = setInterval(() => { const o = D && D.order; if (!rev && (!o || o.status === 'Assigned')) load(); }, 6000);
};
})();

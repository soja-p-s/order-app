/* PICK & PACK screens. Uses helpers from index.html (api, S, V, view, $, esc, toast, kvGet, kvSet, kvDel, logout, money). */
window.pkRole = window.pkRole || (r => r === 'picker');
TITLES.pkhome = 'Pick & Pack';

(() => {
document.head.insertAdjacentHTML('beforeend', `<style>
.pk{padding-bottom:70px}.pkh{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.sw{border:0;border-radius:20px;padding:9px 16px;font:inherit;font-weight:700;background:var(--navy);color:#fff}.sw.on{background:#15803D}
.ctr{text-align:center}.clk{font:700 34px system-ui;font-variant-numeric:tabular-nums;color:#15803D;text-align:center;margin:8px}.clk.late{color:#B91C1C}
.bell{font-size:56px;text-align:center;animation:floaty .6s ease-in-out infinite}
.slide{position:relative;height:60px;border-radius:30px;background:#DCFCE7;margin:14px 0;overflow:hidden;user-select:none}
.slide span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#047857;font-weight:700;pointer-events:none}
.kn{position:absolute;left:4px;top:4px;width:52px;height:52px;border-radius:50%;background:#15803D;color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;touch-action:none;cursor:grab;z-index:2;will-change:transform}
.loc{background:#FEF3C7;border-radius:8px;padding:12px;text-align:center;font-size:20px;margin:8px 0}
.pic{display:block;height:150px;max-width:100%;object-fit:contain;margin:8px auto;font-size:90px;line-height:150px;text-align:center}
.cells{display:grid;grid-template-columns:repeat(auto-fit,minmax(70px,1fr));text-align:center;margin-top:8px}.cells b{display:block;font-size:17px}
.rv{width:100%;border-collapse:collapse;font-size:14px}.rv td{padding:8px 4px;border-bottom:1px solid #EEF0F3}.rv .s{color:#B91C1C;font-weight:600}.rv .p{color:#B45309;font-weight:600}.rv .ok{color:#15803D;font-weight:600;text-align:left}
.crt{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #EEF0F3}
.crin{display:flex;flex-direction:column;gap:8px;margin:12px 0 4px}
.crin input{display:block;width:100%;box-sizing:border-box;height:56px;padding:0 14px;font:inherit;font-size:22px;text-align:center;border:2px solid var(--navy);border-radius:8px;background:#fff;color:#111}
.crin .btn{width:100%;margin:0}
.pkm{position:fixed;inset:0;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;z-index:100}
.pkm>div{width:100%;max-width:420px;max-height:90vh;overflow:auto;margin:0}.pkm .btn{width:100%;margin-top:8px}.pkm li{margin:6px 0}
.nav{position:fixed;bottom:0;left:0;right:0;display:flex;background:#fff;border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
.nav button{flex:1;border:0;background:none;padding:10px;font:inherit;font-size:13px;color:var(--mut)}.nav button.on{color:var(--navy);font-weight:700;box-shadow:inset 0 3px var(--navy)}
</style>`);

const SCAN_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js';
let D = null, rev = null, tab = 'task', online = true, skew = 0, poll = 0, tick = 0, tune = 0, shown = '', audio;
let loading = false, saving = false, leaving = false, fresh = false, seq = 0, seen = null;
let last = 0, due = true, sec = '';
let queue = Promise.resolve(), pending = 0;            // picks are sent one by one in the background
const here = () => S.view === 'pkhome' && S.user;
const pickingNow = () => !!(D && D.order && D.order.status === 'Picking');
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

function pop(title, html, buttons) {
  const d = document.createElement('div');
  d.className = 'pkm';
  d.innerHTML = `<div class="card"><h3>${title}</h3>${html}</div>`;
  buttons.forEach(([label, fn, cls]) => {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || ''); b.textContent = label;
    b.onclick = () => { d.remove(); if (fn) fn(); };
    d.firstElementChild.appendChild(b);
  });
  document.body.appendChild(d);
}

async function call(body, quiet) {
  try {
    const late = new Promise((ok, bad) => setTimeout(bad, 60000));      // never wait for ever
    const r = await Promise.race([api(body), late]); if (!r.ok && !quiet) toast(r.error); return r;
  }
  catch (e) { if (!quiet) toast('No connection. Try again.'); return {ok: false}; }
}
/* accept, pick and done: the screen moves on at once, the server is told in the background */
function send(body, done, failed) {
  pending++; seq++;
  queue = queue.then(async () => {
    let r;
    for (let n = 0; n < 4; n++) {                      // try again if the server is busy
      r = await call(body, true);
      if (r.code !== 'BUSY') break;
      await new Promise(z => setTimeout(z, 1500));
    }
    pending--; seq++; due = true;
    if (r.ok) { if (done) done(r); }
    else { toast(r.error || 'Not saved. Check the list.'); shown = ''; if (failed) failed(); }
    if (!pending) load();
  }).catch(() => {});
}
/* any action that changes data: blocks double taps and makes older screen loads stale */
async function act(body) {
  if (saving) { toast('Please wait a moment'); return {ok: false, wait: true}; }
  saving = true; seq++;
  await queue;                       // earlier picks reach the server first
  const r = await call(body);
  saving = false; seq++;
  return r;
}
async function load() {
  if (!here() || rev || loading || saving || pending || leaving || !online || document.hidden) return;
  loading = true;
  const s = seq;
  const r = await call({action: 'pkState', fresh, stats: due || tab === 'today' || !(D && D.stats)}, true);
  loading = false; last = Date.now();
  if (r.ok) { fresh = false; await kvSet('pkSession', true); }
  else if (r.error && r.code !== 'BUSY') toast(r.error);
  if (r.ok && s === seq && here() && online && !leaving && !rev) use(r);
}
function use(r) {
  const was = D && D.order && D.order.status === 'Assigned' ? D.order.orderId : '';
  if (r.stats) due = false;
  else if (D) { r.stats = D.stats; r.idleSec = D.idleSec; }
  D = r; skew = r.now - Date.now();
  kvSet('pkData', {user: S.user.name, day: new Date().toDateString(), stats: r.stats, idleSec: r.idleSec, idleSince: r.idleSince});
  const o = r.order, offered = !!o && o.status === 'Assigned';
  if (offered && !tune) { tab = 'task'; tuneOn(true); }
  if (!offered && tune) tuneOn(false);
  if (was && (!o || o.orderId !== was)) toast('Time is over. The order went to another picker.');
  if (o && o.status === 'Picking') watch(o);
  draw();
}

/* compares the order with what the picker saw last and shows what the telecaller changed */
function watch(o) {
  const items = {};
  o.items.forEach(i => { items[i.sku] = {n: i.name, q: i.qty, u: i.unit}; });
  if (seen && seen.id === o.orderId) {
    const list = [];
    Object.keys(items).forEach(k => {
      const a = seen.items[k], b = items[k];
      if (!a) list.push(`<li><b>Added:</b> ${esc(b.n)}, ${b.q} ${esc(b.u)}</li>`);
      else if (a.q !== b.q) list.push(`<li><b>Quantity changed:</b> ${esc(b.n)}, ${a.q} to ${b.q} ${esc(b.u)}. Pick it again.</li>`);
    });
    Object.keys(seen.items).forEach(k => {
      if (!items[k]) list.push(`<li><b>Removed:</b> ${esc(seen.items[k].n)}. Put it back if you picked it.</li>`);
    });
    if (list.length) {
      if (navigator.vibrate) navigator.vibrate([400, 150, 400]);
      tab = 'task';
      pop('Order updated', '<ul>' + list.join('') + '</ul>', [['Got it', null, 'p']]);
    }
  }
  seen = {id: o.orderId, items};
  kvSet('pkSeen', seen);
}

const rv = items => '<div class="card"><table class="rv">' + items.map(i => `<tr><td>${esc(i.name)}</td><td>${i.picked == null ? '-' : i.picked} / ${i.qty} ${esc(i.unit)}</td><td>${i.charge && (i.status === 'Picked' || i.status === 'Partial') ? '&#8377;' + money(i.charge) : ''}</td>
  <td class="${i.status === 'Picked' ? 'ok' : i.status === 'Partial' ? 'p' : i.status === 'Pending' ? '' : 's'}">${i.status === 'Pending' ? '' : i.status === 'Partial' ? 'Custom qty' : esc(i.status)}</td></tr>`).join('') + '</table></div>';

function draw(force) {
  if (!here()) return;
  const o = online && D && D.order;
  const it = o && o.items.find(i => i.status === 'Pending');
  const key = [tab, online, !!rev, o && o.orderId, o && o.status, o && o.items.map(i => i.sku + ':' + i.qty + ':' + i.status).join(),
    D && (D.crates || []).map(c => c.no).join(), sec, D && D.stats && JSON.stringify(D.stats)].join('|');
  if (!force && key === shown) return;                 // never wipe what the picker is doing
  shown = key;
  let h = '';
  if (tab === 'today') h = today();
  else if (tab === 'me') h = `<div class="card"><b>${esc(S.user.name)}</b><div class="mut">${esc(S.user.branch || 'All branches')}</div></div><button class="btn na" id="lo">Log out</button>`;
  else if (rev) h = `<div class="card ctr"><h2>Order complete</h2><div class="rg"><div class="g"><b>${rev.picked}</b><span>Picked</span></div><div class="o"><b>${rev.partial}</b><span>Custom qty</span></div><div class="r"><b>${rev.unavailable}</b><span>Unavailable</span></div></div>
    <p>Time taken <b>${mmss(rev.seconds)}</b> of ${rev.targetMin} min target</p><p>Pick fee earned <b>&#8377;${money(rev.earn || 0)}</b></p>${rev.crates && rev.crates.length ? `<p>Crates <b>${rev.crates.map(esc).join(', ')}</b></p>` : ''}</div>${rv(rev.items)}<button class="btn p" id="nx">Ready for next order</button>`;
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

function today() {
  const t = D && D.stats;
  if (!t) return '<div class="card ctr"><p class="mut">Loading today\'s work...</p></div>';
  const box = (key, cls, n, label) => `<div class="${cls}" data-s="${key}" style="cursor:pointer${sec === key ? ';outline:2px solid var(--navy)' : ''}"><b>${n}</b><span>${label} &rsaquo;</span></div>`;
  const rows = sec === 'orders' ? (t.orderList || []).map(x => `<tr><td>${esc(x.shop)}</td><td>${x.count} items</td><td>${esc(x.time)}</td></tr>`)
    : (t.itemList || []).map(x => `<tr><td>${esc(x.name)}</td><td>${x.qty} ${esc(x.unit)}</td></tr>`);
  return `<div class="rg">${box('orders', 'g', t.orders, 'Orders done')}${box('items', 'o', t.items, 'Items picked')}</div>
    ${sec ? `<div class="card"><table class="rv">${rows.join('') || '<tr><td>Nothing yet today.</td></tr>'}</table></div>` : ''}
    <div class="card ctr"><div class="mut">Pick fee earned today</div><b style="font-size:24px">&#8377;${money(t.earn || 0)}</b></div>
    <div class="card ctr"><div class="mut">Total idle time today</div><div class="clk" id="tidle"></div></div>`;
}

function crateBox() {
  const list = D.crates || [];
  return `<div class="card"><b>Put items in a crate</b>
    ${list.length ? list.map(c => `<div class="crt"><span>Crate <b>${esc(c.no)}</b> <span class="mut">${esc(c.code)}</span></span><a data-x="${esc(c.no)}">Remove</a></div>`).join('') : '<p class="mut">Put all items in a crate, then scan its barcode. Scan each crate you use.</p>'}
    <button class="btn p" id="scan">Scan crate barcode</button>
    <div class="crin"><input id="crno" placeholder="Type crate number" autocomplete="off" autocapitalize="characters" enterkeyhint="done"><button class="btn p" id="cradd">Add crate</button></div></div>`;
}

function picking(o, it) {
  const n = o.items.filter(i => i.status !== 'Pending').length;
  const top = `<div class="clk" id="clk"></div><div class="row"><b>${esc(o.shopName)}</b><span>${n} / ${o.items.length}</span></div><div class="pbar"><i style="width:${n / o.items.length * 100}%"></i></div>`;
  if (!it) {
    const got = o.items.some(i => i.status === 'Picked' || i.status === 'Partial');
    const wait = got && !(D.crates || []).length;
    return top + '<div class="card ctr"><h3>All items picked</h3><p class="mut">Check the list, add the crate, then tap Done.</p></div>' + rv(o.items) +
      (got ? crateBox() : '') + `<button class="btn p" id="fin"${wait ? ' disabled style="opacity:.4"' : ''}>Done</button>`;
  }
  const next = o.items.filter(i => i.status === 'Pending' && i !== it).slice(0, 3).map(i => esc(i.name)).join(', ');
  return top + `<div class="loc">Aisle <b>${esc(it.aisle || '-')}</b>, rack <b>${esc(it.rack || '-')}</b></div>
    ${it.image ? `<img class="pic" src="${esc(it.image)}" alt="">` : '<div class="pic">&#128230;</div>'}
    <div class="card"><b style="font-size:18px">${esc(it.name)}</b><div class="cells"><div><span class="mut">Code</span><b>${esc(it.sku)}</b></div>
    <div><span class="mut">Price</span><b>${it.price ? '&#8377;' + money(it.price) : '-'}</b></div><div><span class="mut">Quantity</span><b>${it.qty} ${esc(it.unit)}</b></div><div><span class="mut">Pick fee</span><b>${it.charge ? '&#8377;' + money(it.charge) : '-'}</b></div></div></div>
    <button class="btn p" id="pick">&#10003; Picked (${it.qty} ${esc(it.unit)})</button>
    <div class="acts"><button class="btn" id="part" style="flex:1">Custom quantity</button><button class="btn na" id="miss" style="flex:1">Not available</button></div>
    ${next ? `<p class="mut">Next: ${next}</p>` : ''}`;
}

function slider(el, done) {
  const k = el.querySelector('.kn'); let x0 = null, max = 0, x = 0;
  k.onpointerdown = e => { x0 = e.clientX; max = el.clientWidth - k.offsetWidth - 8; k.setPointerCapture(e.pointerId); k.style.transition = 'none'; };
  k.onpointermove = e => { if (x0 === null) return; x = Math.max(0, Math.min(max, e.clientX - x0)); k.style.transform = `translateX(${x}px)`; };
  k.onpointerup = k.onpointercancel = () => {
    if (x0 === null) return; x0 = null; k.style.transition = 'transform .06s linear';
    if (x > max * .5) { k.style.transform = `translateX(${max}px)`; done(); } else { k.style.transform = ''; x = 0; }
  };
}

async function loadScanner() {
  if (window.Html5Qrcode) return;
  await new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = SCAN_LIB; s.onload = ok; s.onerror = () => { s.remove(); bad(); };
    document.head.appendChild(s);
  });
}
async function scan(onCode) {
  const d = document.createElement('div');
  d.className = 'pkm';
  d.innerHTML = '<div class="card"><h3>Scan crate barcode</h3><div id="pkcam"></div><button class="btn na">Cancel</button></div>';
  document.body.appendChild(d);
  let cam = null, running = false, closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    if (running) { try { await cam.stop(); } catch (e) {} }
    d.remove();
  };
  d.querySelector('button').onclick = close;
  try {
    await loadScanner();
    if (closed) return;
    cam = new Html5Qrcode('pkcam');
    await cam.start({facingMode: 'environment'}, {fps: 10, qrbox: {width: 250, height: 140}},
      async text => { if (closed) return; await close(); onCode(text.trim()); });
    running = true;
    if (closed) { try { await cam.stop(); } catch (e) {} }
  } catch (e) {
    await close();
    toast('Camera not available. Type the crate number.');
  }
}

function blocked() {
  pop('Finish picking first', '<p>You are in the middle of an order. Finish it, or transfer it to the next picker.</p>',
    [['Continue picking', null, 'p'], ['Transfer to next picker', transfer, 'na']]);
}
async function transfer() {
  if (!pickingNow()) return;
  const r = await act({action: 'pkTransfer', orderId: D.order.orderId});
  if (!r.ok) return;
  toast(r.to ? 'Order sent to ' + r.to : 'No picker is free. The order is back in the queue.');
  D.order = null; seen = null;
  doLogout();
}

function wire(o, it) {
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  $('#sw').onclick = async () => {
    if (online) {
      if (pickingNow()) return blocked();
      const r = await act({action: 'pkPause'});
      if (!r.ok) { if (r.code === 'PICKING') load(); return; }
      online = false; tuneOn(false);
      if (D) { D.order = null; D.idleSince = 0; }
    } else online = true;
    await kvSet('pkOnline', online); draw(); load();
  };
  view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); if (tab === 'today') load(); });
  view.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sec = sec === b.dataset.s ? '' : b.dataset.s; draw(); });
  on('#lo', () => window.logout()); on('#lo2', () => window.logout());
  if ($('#sl')) slider($('#sl'), () => {
    tuneOn(false);                                       // tune stops the moment the picker accepts
    o.status = 'Picking'; o.pickStart = Date.now() + skew; draw(true);       // first item shows at once
    send({action: 'pkAccept', orderId: o.orderId});
  });
  const save = (status, q) => {
    send({action: 'pkItem', orderId: o.orderId, sku: it.sku, status, qty: q});
    it.status = status; it.picked = q; draw();
  };
  on('#pick', () => save('Picked', it.qty));
  on('#part', () => {
    pop('VVS Daily', `<p>How much did you find? (less than ${it.qty} ${esc(it.unit)})</p><div class="crin"><input id="pkq" inputmode="decimal" autocomplete="off"></div>`, [['OK', () => {
      const v = parseFloat(box.value.replace(',', '.'));
      if (!(v > 0 && v < it.qty) || (!it.dec && !Number.isInteger(v))) return toast('Enter a quantity between 0 and ' + it.qty);
      save('Partial', Math.round(v * 1000) / 1000);
    }, 'p'], ['Cancel']]);
    const box = document.getElementById('pkq'); box.focus();
  });
  on('#miss', () => pop('VVS Daily', '<p>Mark this item as not available?</p>', [['Not available', () => save('Unavailable', 0), 'na'], ['Cancel']]));

  const addCrate = async code => {
    if (!code) return toast('Enter the crate number');
    toast('Checking crate...');
    const r = await act({action: 'pkCrate', orderId: o.orderId, code});
    if (r.ok) { D.crates = r.crates; draw(); }
  };
  on('#scan', () => scan(addCrate));
  on('#cradd', () => addCrate($('#crno').value.trim()));
  const box = $('#crno'); if (box) box.onkeydown = e => { if (e.key === 'Enter') addCrate(box.value.trim()); };
  view.querySelectorAll('[data-x]').forEach(a => a.onclick = async () => {
    const r = await act({action: 'pkUncrate', orderId: o.orderId, crateNo: a.dataset.x});
    if (r.ok) { D.crates = r.crates; draw(); }
  });

  on('#fin', () => {
    const got = o.items.filter(i => i.status === 'Picked' || i.status === 'Partial');
    if (got.length && !(D.crates || []).length) return toast('Scan a crate first');
    const c = k => o.items.filter(i => i.status === k).length;
    rev = {picked: c('Picked'), partial: c('Partial'), unavailable: c('Unavailable'), targetMin: o.targetMin, items: o.items,
      seconds: Math.max(0, Math.round((Date.now() + skew - o.pickStart) / 1000)),
      earn: got.reduce((s, i) => s + (i.charge || 0), 0), crates: (D.crates || []).map(x => x.no)};
    D.order = null; draw(true);                          // shown at once, saved in the background
    send({action: 'pkFinish', orderId: o.orderId},
      r => { seen = null; kvDel('pkSeen'); if (rev) { rev = r.summary; draw(true); } },
      () => { rev = null; draw(true); });
  });
  on('#nx', () => { rev = null; if (D) { D.order = null; D.crates = []; } due = true; draw(true); load(); });
}

function clock() {
  if (!D) return;
  const now = Date.now() + skew;
  const idleNow = D.idleSince ? Math.max(0, Math.floor((now - D.idleSince) / 1000)) : 0;
  const t = $('#tidle'); if (t) t.textContent = mmss((D.idleSec || 0) + idleNow);
  const el = $('#clk'); if (!el) return;
  const o = D.order;
  let s, label = '';
  if (!o) { s = idleNow; label = 'Idle '; }
  else if (o.status === 'Assigned') { s = Math.max(0, Math.ceil((o.acceptBy - now) / 1000)); if (s === 0) load(); }
  else s = o.targetMin * 60 - Math.floor((now - o.pickStart) / 1000);
  el.textContent = s < -3600 ? 'Overdue' : label + mmss(s);
  el.classList.toggle('late', s < 0);
}

V.pkhome = async () => {
  clearInterval(poll); clearInterval(tick); tuneOn(false);
  D = null; rev = null; shown = ''; tab = 'task'; sec = ''; due = true; leaving = false; saving = false; loading = false; last = Date.now();
  online = (await kvGet('pkOnline')) !== false;
  fresh = !(await kvGet('pkSession'));                   // true right after a login
  seen = (await kvGet('pkSeen')) || null;
  const old = fresh ? null : await kvGet('pkData');      // show the last figures while the server answers
  const same = old && old.user === S.user.name && old.day === new Date().toDateString();
  skew = 0;
  D = {order: null, crates: [], stats: same ? old.stats : null, idleSec: same ? old.idleSec : 0, idleSince: (same && old.idleSince) || Date.now()};
  draw(); load();
  tick = setInterval(() => {                             // clock every second; server check 2 s after the last answer (8 s while picking)
    if (!here()) return;
    clock();
    if (Date.now() - last >= (pickingNow() ? 8000 : 2000)) load();
  }, 1000);
};

/* logout: our own pop-up (no web address), not allowed in the middle of an order, stops the idle time */
const _logout = window.logout;
window.logout = function () {
  if (here() && pickingNow()) return blocked();
  pop('VVS Daily', '<p>Log out?</p>', [['Log out', doLogout, 'p'], ['Cancel']]);
};
async function doLogout() {
  if (here()) {
    leaving = true; seq++;
    let r = null;
    if (pending) { leaving = false; return toast('Saving your last order. Try again in a moment.'); }
    // wait only a moment for the server: the request finishes by itself
    r = await Promise.race([api({action: 'pkLogout'}).catch(() => null), new Promise(z => setTimeout(z, 1200))]);
    if (r && r.code === 'PICKING') { leaving = false; load(); return toast(r.error); }
    tuneOn(false);
  }
  const ask = window.confirm;                  // already asked: skip only the browser's "Log out?"
  window.confirm = m => /^log ?out\??$/i.test(String(m).trim()) ? true : ask.call(window, m);
  try { await _logout(); } finally { window.confirm = ask; leaving = false; }
  if (!S.user) { await kvDel('pkSession'); await kvDel('pkSeen'); }
}
})();

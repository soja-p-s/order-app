# Applies all login fixes to index.html in one go. Usage: python patch_index.py   (run in the folder that holds index.html)
import shutil, sys
F = 'index.html'
s = open(F, encoding='utf-8').read()
if 'function combo(' in s:
    sys.exit('index.html is already patched. Nothing to do.')
shutil.copy(F, 'index.backup.html')

CSS = r'''/* ---- Searchable dropdown (login) ---- */
.cmb{position:relative}
.cmb::after{content:'\25BE';position:absolute;right:14px;top:12px;color:var(--mut);pointer-events:none}
.cmb .cmi{margin:2px 0 10px;padding-right:32px}
.cml{position:absolute;left:0;right:0;top:calc(100% - 8px);max-height:230px;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:8px;z-index:10;box-shadow:0 6px 16px #0003}
.cml div{padding:12px;border-bottom:1px solid #EEF0F3}
.cml div.on,.cml div:active{background:#ECFDF5;font-weight:600}
.cml .no{color:var(--mut)}

'''
FN = r'''/* Searchable dropdown: tap the box, type to filter, tap a name. The hidden <select> keeps the value. */
function combo(id, ph) {
  const sel = document.getElementById(id); if (!sel) return;
  const box = document.createElement('div'); box.className = 'cmb';
  box.innerHTML = '<input class="cmi" autocomplete="off"><div class="cml" hidden></div>';
  sel.style.display = 'none'; sel.after(box);
  const inp = box.firstChild, list = box.lastChild;
  let typing = false;
  inp.placeholder = ph;
  const label = () => { const o = sel.options[sel.selectedIndex]; inp.value = o && o.value ? o.textContent : ''; };
  const render = () => {
    const q = typing ? inp.value.trim().toLowerCase() : '';
    const hits = [...sel.options].filter(o => o.value && o.textContent.toLowerCase().includes(q));
    list.innerHTML = hits.map(o => `<div data-v="${esc(o.value)}" class="${o.value === sel.value ? 'on' : ''}">${esc(o.textContent)}</div>`).join('') || '<div class="no">No match</div>';
    list.hidden = false;
  };
  const choose = v => { sel.value = v; sel.dispatchEvent(new Event('change')); typing = false; label(); list.hidden = true; inp.blur(); };
  inp.onfocus = () => { typing = false; inp.select(); render(); };
  inp.oninput = () => { typing = true; render(); };
  inp.onblur = () => { list.hidden = true; typing = false; label(); };
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const f = list.querySelector('[data-v]'); if (f) choose(f.dataset.v); } };
  list.onmousedown = e => { e.preventDefault(); const d = e.target.closest('[data-v]'); if (d) choose(d.dataset.v); };
  new MutationObserver(label).observe(sel, {childList: true});       // lists load from the sheet after the page opens
  label();
}

'''
def put(old, new, what):
    global s
    if s.count(old) != 1:
        sys.exit('Could not find (exactly once): ' + what)
    s = s.replace(old, new)

PK = "const isPend = o => o.status === 'pending' || o.status === 'failed';"
put(PK, PK + "\nconst pkRole = r => r === 'picker';", 'the isPend line')
put('/* ---- Animations ---- */', CSS + '/* ---- Animations ---- */', 'the Animations comment')
put('/* ===== Screens ===== */', FN + '/* ===== Screens ===== */', 'the Screens comment')
put('  let busy = false;', "  combo('u', 'Tap to search name'); combo('br', 'Tap to search branch');\n  let busy = false;", 'let busy = false;')
put('<script src="pick.js"></script>', '''<script src="pick.js" onerror="toast('pick.js did not load. Check the file name and folder.')"></script>''', 'the pick.js script tag')
open(F, 'w', encoding='utf-8').write(s)
print('Done. index.html is updated. A copy of the old file is in index.backup.html')

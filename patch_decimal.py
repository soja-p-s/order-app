# Adds decimal quantities (0.5, 1.25 ...) to index.html. Run in the folder that holds index.html:  python patch_decimal.py
import shutil, sys
F = 'index.html'
s = open(F, encoding='utf-8').read()
if 'const isDec =' in s: sys.exit('Already patched.')
shutil.copy(F, 'index.before-decimal.html')
def put(old, new):
    global s
    if s.count(old) != 1: sys.exit('Could not find (exactly once): ' + old[:60])
    s = s.replace(old, new)
put("const isKg = u => /^(kg|kgs|kilo|kilogram|kilograms)$/i.test(String(u).trim());",
    "const isKg = u => /^(kgs?|kilos?|kilograms?)$/i.test(String(u).replace(/[^a-z]/gi, ''));\nconst isDec = p => !!p.dec || isKg(p.unit);          // weighed items allow 0.5, 1.25 ...")
put("inputmode=\"${isKg(p.unit) ? 'decimal' : 'numeric'}\"", "inputmode=\"${isDec(p) ? 'decimal' : 'numeric'}\"")
put("(S.draft.qty[sku] || 0) + Number(b.dataset.d)));", "(S.draft.qty[sku] || 0) + Number(b.dataset.d) * (isDec(prod[sku]) ? 0.5 : 1)));")
put("const dg = isKg(prod[sku].unit) ?", "const dg = isDec(prod[sku]) ?")
open(F, 'w', encoding='utf-8').write(s)
print('Done. Old file saved as index.before-decimal.html')

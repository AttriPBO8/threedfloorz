# Builds house/index.html and apartment/index.html from app.html + samples.js.
# Usage: python3 source/multistorey/build.py [out_dir]   (out_dir gets house.html / apartment.html instead)
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.abspath(os.path.join(here, '..', '..'))
src = open(os.path.join(here, 'app.html')).read()
samples = open(os.path.join(here, 'samples.js')).read()
APPS = {
  'house': ('House Plans to 3D', 'House plans to 3D'),
  'apartment': ('Apartment Block 3D', 'Apartment block 3D'),
}
out = sys.argv[1] if len(sys.argv) > 1 else None
for app, (title, h1) in APPS.items():
    s = src.replace('/*@@SAMPLES@@*/', samples).replace('@@APP@@', app).replace('@@TITLE@@', title).replace('@@H1@@', h1)
    assert '@@' not in s.replace("'@@", '').replace('@@\'', ''), 'unreplaced marker'
    if out:
        os.makedirs(out, exist_ok=True); path = os.path.join(out, app + '.html')
    else:
        path = os.path.join(root, app, 'index.html')
    open(path, 'w').write(s)
    print(path, len(s))

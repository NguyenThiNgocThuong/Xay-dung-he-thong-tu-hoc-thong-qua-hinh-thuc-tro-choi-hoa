import json, sys
from PIL import Image
pre, out = sys.argv[1], sys.argv[2]
m = json.load(open(pre + '.json'))
sc = m['sc']; W, H = round(m['w'] * sc), round(m['h'] * sc)
im = Image.new('RGB', (W, H), 'white')
for x, y, f in m['list']:
    t = Image.open(f).convert('RGB')
    im.paste(t, (round(x * sc), round(y * sc)))
im.save(out, optimize=True)
print(out, im.size)

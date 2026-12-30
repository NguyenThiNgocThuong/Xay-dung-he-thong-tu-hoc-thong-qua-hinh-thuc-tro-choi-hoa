# python pdf_net.py baocao.docx word_xuat.pdf ra.pdf
# thay ảnh bị Word giảm xuống 200 DPI trong PDF bằng ảnh gốc của docx
import sys,zipfile,io,pymupdf
from PIL import Image
from lxml import etree
W="{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
def ld(f): return list(etree.fromstring(zipfile.ZipFile(f).read("word/document.xml")).find(W+"body"))
Image.MAX_IMAGE_PIXELS=None
f,a,out=sys.argv[1:4]; z=zipfile.ZipFile(f); A='{http://schemas.openxmlformats.org/drawingml/2006/main}'; RI='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed'
rel={r.get('Id'):r.get('Target') for r in etree.fromstring(z.read('word/_rels/document.xml.rels'))}
S=[]
for p in ld(f):
    for bl in p.iter(A+'blip'):
        n='word/'+rel[bl.get(RI)]; d=z.read(n)
        S.append((n,d))
D=pymupdf.open(a); L=[]
for p in D:
    I=[x for x in p.get_image_info(xrefs=True) if x['bbox'][2]-x['bbox'][0]>60]
    L+=[(p,x) for x in sorted(I,key=lambda x:x['bbox'][1])]
print(len(S),len(L)); assert len(S)==len(L)
done=set()
for (n,d),(p,x) in zip(S,L):
    i=Image.open(io.BytesIO(d)); r=i.width/i.height; bb=x['bbox']; R=(bb[2]-bb[0])/(bb[3]-bb[1])
    assert abs(r/R-1)<(.1 if "image3." in n else .02),(n,r,R)
    if i.mode in('RGBA','P','LA'):
        j=Image.new('RGB',i.size,'white'); k=i.convert('RGBA'); j.paste(k,mask=k.split()[3]); b=io.BytesIO(); j.save(b,'PNG'); d=b.getvalue()
    if x['xref'] in done or i.width<=x['width']: continue
    p.replace_image(x['xref'],stream=d); done.add(x['xref'])
D.save(out,garbage=3,deflate=True)
print(len(D),'trang, thay',len(done))
m=[(round(x['width']/((x['bbox'][2]-x['bbox'][0])/72)),p.number+1) for p in pymupdf.open(out) for x in p.get_image_info() if x['bbox'][2]-x['bbox'][0]>60]; print(sorted(m)[:12])

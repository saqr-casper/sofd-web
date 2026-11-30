import json, os, sys
from PIL import Image, ImageOps
site = sys.argv[1]
jobs = json.load(open('image_jobs.json', encoding='utf8'))
total = 0
for j in jobs:
    out = os.path.join(site, 'public', j['out'].lstrip('/'))
    thumb = os.path.join(site, 'public', j['thumb'].lstrip('/'))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im = Image.open(j['raw'])
    im = ImageOps.exif_transpose(im)
    if im.mode in ('P', 'LA', 'PA'): im = im.convert('RGBA')
    elif im.mode not in ('RGB', 'RGBA'): im = im.convert('RGB')
    if '/marques/' in j['out']:
        # Brand logos come on a white square with wide margins: keep the mark itself, with a little air.
        rgba = im.convert('RGBA')
        bg = Image.new('RGBA', rgba.size, (255, 255, 255, 255))
        flat = Image.alpha_composite(bg, rgba).convert('L')
        box = flat.point(lambda v: 255 if v < 235 else 0).getbbox()
        if box:
            pad = round(max(box[2] - box[0], box[3] - box[1]) * 0.06)
            box = (max(0, box[0] - pad), max(0, box[1] - pad), min(im.width, box[2] + pad), min(im.height, box[3] + pad))
            im = im.crop(box)
    big = im if im.width <= 1000 else im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
    big.save(out, 'WEBP', quality=82, method=5)
    if '/p/' in j['out']:
        sm = im if im.width <= 480 else im.resize((480, round(im.height * 480 / im.width)), Image.LANCZOS)
        sm.save(thumb, 'WEBP', quality=80, method=5)
        total += os.path.getsize(thumb)
    total += os.path.getsize(out)
print('done', len(jobs), 'MB', round(total / 1e6, 1))

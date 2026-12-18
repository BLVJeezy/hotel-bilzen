#!/usr/bin/env python3
"""Genereert sitemap.xml. URL's zonder slash op het einde (gelijk aan de canonicals).
lastmod = vandaag voor gewijzigde bestanden, anders de datum van de laatste commit.
Pagina's met noindex en voorbije events staan er niet in."""
import glob, os, re, datetime, subprocess
R = os.path.dirname(os.path.abspath(__file__))
B = 'https://www.villa-amano.be'
SKIP = ('/links', '/native/', '/va-team-7q4k/', '/portaal/', '/tv/', '/qr/', '/vid/', '/node_modules/')
PAST = ('/agenda/sound-bath', '/agenda/raku-avond')
today = datetime.date.today().isoformat()
dirty = set(subprocess.run(['git', 'status', '--porcelain'], cwd=R, capture_output=True, text=True).stdout.split())

def lastmod(rel):
    if rel.lstrip('/') in dirty: return today
    out = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', rel.lstrip('/')], cwd=R, capture_output=True, text=True).stdout.strip()
    return out or today

urls = []
for p in sorted(glob.glob(R + '/**/*.html', recursive=True)):
    rel = p[len(R):]
    if any(s in rel for s in SKIP) or os.path.basename(rel).startswith('_'): continue
    src = open(p, encoding='utf-8').read()
    if re.search(r'<meta name="robots" content="[^"]*noindex', src): continue
    u = re.sub(r'/index\.html$', '', rel); u = re.sub(r'\.html$', '', u) or '/'
    if u in PAST: continue
    if u == '/': pr, cf = '1.0', 'weekly'
    elif u.startswith('/kamers') or u in ('/pottery-house', '/wellness', '/agenda'): pr, cf = '0.9', 'weekly'
    elif u.startswith('/agenda/'): pr, cf = '0.7', 'weekly'
    elif u in ('/privacy', '/cookies', '/algemene-voorwaarden'): pr, cf = '0.2', 'yearly'
    else: pr, cf = '0.6', 'monthly'
    urls.append((u, pr, cf, lastmod(rel)))

def hl(u):
    if u not in ('/', '/en', '/fr'): return ''
    return ''.join(f'<xhtml:link rel="alternate" hreflang="{l}" href="{B}{h}"/>' for l, h in
                   (('nl', '/'), ('en', '/en'), ('fr', '/fr'), ('x-default', '/')))

x = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
for u, pr, cf, lm in urls:
    x += f'  <url><loc>{B}{u}</loc><lastmod>{lm}</lastmod><changefreq>{cf}</changefreq><priority>{pr}</priority>{hl(u)}</url>\n'
x += '</urlset>\n'
open(R + '/sitemap.xml', 'w').write(x)
print(len(urls), 'urls')

# Usage: npx astro build --base / --outDir /tmp/preview && python3 scripts/make-preview.py /tmp/preview <out dir>
# Turn the Astro build (base "/") into a relative-link copy for an artifact preview.
import os, re, shutil, sys
src, dst = sys.argv[1], sys.argv[2]
shutil.copytree(src, dst, ignore=shutil.ignore_patterns('admin'), dirs_exist_ok=True)
# artifact hosting reserves names starting with _ , so rename Astro's asset folder
if os.path.isdir(os.path.join(dst, '_astro')):
    os.rename(os.path.join(dst, '_astro'), os.path.join(dst, 'assets'))
META = '<meta name="claude:search" content="Private preview of Build-a-Baja, a catalog of Baja SAE car part versions grouped by subteam, with a configurator that checks a build for conflicts and unmet requirements. Pages show specs with source chips, costs marked est., and compatibility rules.">'
for root, _, files in os.walk(dst):
    for f in files:
        if not f.endswith('.html'): continue
        p = os.path.join(root, f)
        depth = os.path.relpath(p, dst).count(os.sep)
        pre = '../' * depth
        h = open(p).read().replace('/_astro/', '/assets/')
        def fix(m):
            path = m.group(2)
            if path == '/': new = pre + 'index.html'
            elif path.endswith('/'): new = pre + path[1:] + 'index.html'
            else: new = pre + path[1:]
            return m.group(1) + new + '"'
        h = re.sub(r'((?:href|src)=")(/[^"/][^"]*|/)"', fix, h)
        # configurator's "View this version" link
        h = h.replace('__BASE__ = base', '__BASE__ = base')
        h = h.replace('/versions/${n}/">', '/versions/${n}/index.html">')
        h = re.sub(r'const base = "";|let base = "";', '', h)
        h = h.replace('</title>', '</title>' + META, 1)
        if depth: h = h.replace('window.__BASE__ = base', f'window.__BASE__ = {repr(pre.rstrip("/"))}')
        open(p, 'w').write(h)

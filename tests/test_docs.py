# Версія, відтворюваність збірки, посилання та підказки в документації. Браузер не потрібен
from lib import *
import re, subprocess, shutil
v = (ROOT / 'VERSION').read_text().strip(); html = APP.read_bytes(); text = html.decode('utf-8'); log = (ROOT / 'CHANGELOG.md').read_text('utf-8')
check('version: VERSION, page metadata, code and changelog agree', f'<meta name="version" content="{v}">' in text and f"const VERSION = '{v}'" in text and re.search(r'^## \[(.+?)\]', log, re.M).group(1) == v and '@VERSION@' not in text)
tmp = pathlib.Path(tempfile.mkdtemp()); shutil.copytree(ROOT / 'src', tmp / 'src')
for f in ('build.js', 'VERSION'): shutil.copy(ROOT / f, tmp / f)
got = []
for _ in range(2): subprocess.run(['node', str(tmp / 'build.js')], check=True, capture_output=True); got.append((tmp / 'index.html').read_bytes())
check('build: two runs are identical and equal to index.html', got[0] == got[1] == html, (len(got[0]), len(html))); check('build: LF line endings only', b'\r' not in html)
check('build: no external resources', not re.search(r'(?:src|href)="https?://(?!github\.com/Pashlikson")', text) and "default-src 'none'" in text)
bad = [f'{f.name}: {l}' for f in [ROOT / 'README.md', ROOT / 'CHANGELOG.md', *(ROOT / 'docs').glob('*.md')] for l in re.findall(r'\]\(([^)#]+)', f.read_text('utf-8')) if not l.startswith('http') and not (f.parent / l).exists()]
check('docs: relative links exist', bad == [], bad); readme = (ROOT / 'README.md').read_text('utf-8'); code = ''.join(f.read_text('utf-8') for f in (ROOT / 'src/js').glob('*.js'))
keys = [k for k in re.findall(r"key: '([^']+)'", code) if re.fullmatch(r'(Alt|Ctrl|Shift)\+.+|F2|Insert', k)]; check('docs: every shortcut of a command is in README', [k for k in keys if k not in readme] == [], [k for k in keys if k not in readme])
done()

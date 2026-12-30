"""python tests/run_all.py --mermaid шлях/mermaid.min.js [--channel chrome|msedge] [--out папка] [--only a,b] [--manifest]
Функціональні частини йдуть паралельно (одне ядро лишається вільним; stress переважно чекає), test_perf сам після них, щоб заміри кадрів були чесними.
ALL PASS можливий лише тоді, коли виконані й зелені всі перевірки з tests/required_checks.txt. --manifest оновлює цей список."""
import subprocess, sys, os, pathlib, time, argparse
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
here = pathlib.Path(__file__).parent; p = argparse.ArgumentParser(); p.add_argument('--mermaid'); p.add_argument('--out'); p.add_argument('--channel', default='chrome', choices=['chrome', 'msedge']); p.add_argument('--only'); p.add_argument('--manifest', action='store_true'); p.add_argument('--jobs', type=int, default=max(2, (os.cpu_count() or 4) - 1), help='parallel parts; fewer need less memory'); o = p.parse_args()
env = dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONDONTWRITEBYTECODE='1', NAPKIN_CHANNEL=o.channel)
if o.mermaid: env['NAPKIN_MERMAID'] = o.mermaid
if o.out: env['NAPKIN_OUT'] = o.out
STRESS = [f'stress {s} {m} {k}' for s in ('http', 'file') for m in ('locks', 'nolocks') for k in ('turns', 'together')]
PARTS = STRESS + ['fuzz 11 22', 'fuzz 33 44', 'fuzz 55', 'windows', 'drafts', 'recovery', 'tabs', 'routes', 'input', 'keyboard', 'mouse', 'storage', 'export', 'gates', 'visual', 'smoke', 'docs', 'perf']
lost = {f.stem[5:] for f in here.glob('test_*.py')} - {q.split()[0] for q in PARTS}
if lost: sys.exit(f'not in PARTS: {lost}')
names = [q for q in PARTS if not o.only or q.split()[0] in o.only.split(',')]
unknown = set((o.only or PARTS[0].split()[0]).split(',')) - {q.split()[0] for q in PARTS}
if unknown or not names: sys.exit(f'unknown parts: {unknown}')
seen, bad = {}, []
def one(n):
    t = time.time(); r = subprocess.run([sys.executable, str(here / f'test_{n.split()[0]}.py'), *n.split()[1:]], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8')
    return n, r.returncode, r.stdout, time.time() - t
def report(res):
    n, code, out, t = res; print(f'== {n} ({t:.0f}s)\n{out}', flush=True); lines = [l for l in out.splitlines() if l.startswith(('PASS ', 'FAIL '))]
    if code or not lines: bad.append(n)
    for l in lines: k = f"{n.split()[0]}: {l[5:].split('  [')[0]}"; seen[k] = seen.get(k, True) and l.startswith('PASS')
with ThreadPoolExecutor(max(1, o.jobs)) as ex:
    for res in ex.map(one, [n for n in names if n != 'perf']): report(res)
if 'perf' in names: report(one('perf'))
listed = here / 'required_checks.txt'
if o.manifest and not o.only: listed.write_text('\n'.join(sorted(seen)) + '\n', 'utf-8', newline='\n')
need = [l for l in listed.read_text('utf-8').splitlines() if l and (not o.only or l.split(':')[0] in o.only.split(','))]
missing = [l for l in need if l not in seen]; red = [k for k, v in seen.items() if not v]
print(f'{o.channel}: {len(seen)} checks, {len(red)} failed, {len(missing)} required checks did not run')
for l in red: print('  FAILED', l)
for l in missing: print('  NOT RUN', l)
ok = not bad and not red and not missing and need
print(('ALL PASS' if not o.only else 'SELECTED PARTS PASS') if ok else f'NOT PASSED: {bad}'); sys.exit(not ok)

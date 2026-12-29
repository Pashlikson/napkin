"""python tests/run_all.py [--mermaid шлях/mermaid.min.js] [--out папка] [--only a,b] [--channel msedge]
Функціональні частини йдуть паралельно; test_perf сам після них, щоб заміри кадрів були чесними."""
import subprocess, sys, os, pathlib, time
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
here = pathlib.Path(__file__).parent; env = dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONDONTWRITEBYTECODE='1'); a = sys.argv
if '--mermaid' in a: env['NAPKIN_MERMAID'] = a[a.index('--mermaid') + 1]
if '--out' in a: env['NAPKIN_OUT'] = a[a.index('--out') + 1]
if '--channel' in a: env['NAPKIN_CHANNEL'] = a[a.index('--channel') + 1]
only = a[a.index('--only') + 1].split(',') if '--only' in a else None
bad = 0
def go(names):
    global bad
    t = time.time(); ps = [(n, subprocess.Popen([sys.executable, str(here / f'test_{n}.py')], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8')) for n in names if not only or n in only]
    for n, p in ps: o = p.communicate()[0]; print(f'== {n} ({time.time() - t:.0f}s)\n{o}'); bad += p.returncode != 0
go(['keyboard', 'mouse', 'storage', 'export', 'visual', 'smoke']); go(['perf'])
print('ALL PASS' if not bad else f'{bad} parts failed'); sys.exit(bool(bad))

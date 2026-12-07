"""Browser smoke test in a landscape phone-sized window. Run from the repo root:
    python3 tests/smoke.py [path/to/StickCricket2.apk]
(needs playwright + a Chrome/Chromium). Without an APK it checks the start and load screens only.
With one (argument, $SLOG_APK, or ../sc2/sc2.apk) it loads the APK through the real import screen,
then plays level 2 to the end. Writes screenshots to tests/out/. Exits non-zero on any page error,
a screen that scrolls, or a level that doesn't finish. The APK is never copied into the repo."""
import asyncio, os, subprocess, sys, time, shutil
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out'); os.makedirs(OUT, exist_ok=True)
PORT = 8765
CHROME = shutil.which('google-chrome') or shutil.which('chromium') or None
APK = next((p for p in [sys.argv[1] if len(sys.argv) > 1 else None, os.environ.get('SLOG_APK'), os.path.join(ROOT, '..', 'sc2', 'sc2.apk')] if p and os.path.exists(p)), None)

# Taps near the right frame on the right side most of the time.
AUTOPLAY = """setInterval(() => {
  const M = window.__slog.sc2.M, b = M.ball;
  if (!M.active || !b || b.resolved || b.tap != null || M.t < b.rel) return;
  if (b.plan == null) b.plan = b.e.BALL_SIX + (Math.random() - .5) * 6;
  if ((M.t - b.rel) * 30 < b.plan) return;
  const good = b.e.LEFT_BUTTON.includes('hit') ? 'L' : 'R';
  window.__slog.sc2.tap(Math.random() < .85 ? good : (good === 'L' ? 'R' : 'L'));
}, 3)"""

async def noscroll(pg):
    s = await pg.evaluate("[...document.querySelectorAll('.scr')].filter(e => !e.hidden).map(e => e.id + ':' + (e.scrollHeight - e.clientHeight))")
    assert all(int(x.split(':')[1]) <= 1 for x in s), f'screen scrolls: {s}'

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    errors = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else await p.chromium.launch()
            pg = await b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=2, has_touch=True)
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: m.type == 'error' and 'fonts.g' not in m.text and errors.append(m.text))
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(600)
            await pg.screenshot(path=f'{OUT}/0-start.png')
            await pg.click('#start'); await pg.wait_for_selector('#loadv:not([hidden])', timeout=5000)
            await pg.screenshot(path=f'{OUT}/1-load.png'); await noscroll(pg)
            if not APK:
                print('No APK given: checked the start and load screens only.')
            else:
                await pg.set_input_files('#apkfile', APK)
                await pg.wait_for_selector('#levelsv:not([hidden])', timeout=180000); await pg.wait_for_timeout(300)
                await pg.screenshot(path=f'{OUT}/2-levels.png'); await noscroll(pg)
                await pg.click('#lplay')
                await pg.wait_for_function('window.__slog.sc2.M.active && window.__slog.sc2.M.ball', timeout=20000)
                await pg.evaluate(AUTOPLAY)
                await pg.wait_for_function('window.__slog.sc2.M.ball && window.__slog.sc2.M.t - window.__slog.sc2.M.ball.rel > 0.3', timeout=20000)
                await pg.screenshot(path=f'{OUT}/3-delivery.png')
                await pg.wait_for_function('window.__slog.sc2.M.ball && window.__slog.sc2.M.ball.scored', timeout=20000); await pg.wait_for_timeout(400)
                await pg.screenshot(path=f'{OUT}/4-result.png')
                await pg.wait_for_selector('#endv:not([hidden])', timeout=180000); await pg.wait_for_timeout(300)
                await pg.screenshot(path=f'{OUT}/5-end.png'); await noscroll(pg)
                print('Result:', await pg.evaluate("document.getElementById('eh').textContent + ' / ' + document.getElementById('ep').textContent"))
            print('Service worker registered:', await pg.evaluate("navigator.serviceWorker.getRegistration().then(r => !!r)"))
            await b.close()
    finally:
        srv.terminate()
    if errors:
        print('Page errors:'); [print(' ', e) for e in errors]; sys.exit(1)
    print('Smoke test passed.')

asyncio.run(main())

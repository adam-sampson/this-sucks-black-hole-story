"""Bot play tests: the bot plays many levels (rendering off) in parallel
browsers and records wins, timing, dead time, plateaus and rival stats.
Writes test/out/play.json."""
import asyncio, json, sys, time
from multiprocessing import Pool
from playwright.async_api import async_playwright
ROOT = '/home/claude/bhs'
URL = f'file://{ROOT}/dist/index.html'
BOT = open(f'{ROOT}/test/bot.js').read()

def specs(per=4):
    out = []
    sizes = ['small', 'medium', 'medium', 'large']
    for t in ['city', 'nature', 'garden', 'alien']:
        for g in ['devour', 'biggame', 'breach', 'predator']:
            for i in range(per):
                out.append({'type': 'expedition', 'params': {'theme': t, 'goal': g, 'size': sizes[i % 4], 'seed': f'p{i}'}})
    for i in range(3): out.append({'type': 'tutorial', 'idx': i})
    for n in range(4, 21): out.append({'type': 'campaign', 'n': n})
    return out

async def run_chunk(chunk):
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 320})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await pg.add_script_tag(content=BOT)
        for s in chunk:
            t0 = time.time()
            await pg.evaluate('(s) => { window.__bhs.game.render = () => {}; window.__bhs.startLevel(s); }', s)
            r = await pg.evaluate('() => window.__runBot(900)')
            r['spec'] = s; r['size_name'] = s.get('params', {}).get('size', s['type']); r['wall'] = round(time.time() - t0, 1)
            if s['type'] == 'campaign': r['campaign'] = s['n']
            if s['type'] == 'tutorial': r['tutorial'] = s['idx'] + 1
            res.append(r)
        await b.close()
        for e in errs: res.append({'pageerror': e})
    return res

def worker(chunk): return asyncio.run(run_chunk(chunk))

if __name__ == '__main__':
    per = int(sys.argv[1]) if len(sys.argv) > 1 else 4
    S = specs(per); n = 2
    chunks = [S[i::n] for i in range(n)]
    t0 = time.time()
    with Pool(n) as pool: parts = pool.map(worker, chunks)
    allr = [r for part in parts for r in part]
    json.dump({'secs': round(time.time() - t0), 'results': allr}, open(f'{ROOT}/test/out/play.json', 'w'))
    won = sum(1 for r in allr if r.get('won'))
    print(f"play: {len([r for r in allr if 'goal' in r])} levels in {round(time.time()-t0)} s; won {won}; page errors {len([r for r in allr if 'pageerror' in r])}")

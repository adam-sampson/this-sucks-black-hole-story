"""Rival bench: a distracted bot (reacts ~0.6 s late, stops running ~10 m
back to keep eating) plays Predator maps at each difficulty, with and
without dash, and records chases, escapes, time to outgrow, hunt length
and losses. Writes test/out/rival.json."""
import asyncio, json, sys, time
from multiprocessing import Pool
from playwright.async_api import async_playwright
ROOT = '/home/claude/bhs'
URL = f'file://{ROOT}/dist/index.html'
BOT = open(f'{ROOT}/test/bot.js').read()

def specs(per):
    out = []
    themes = ['city', 'nature', 'garden', 'alien']; sizes = ['small', 'medium', 'medium', 'large']
    for diff in ['easy', 'normal', 'hard']:
        for dash in [True, False]:
            for i in range(per):
                out.append({'diff': diff, 'dash': dash, 'spec': {'type': 'expedition', 'params': {'theme': themes[i % 4], 'goal': 'predator', 'size': sizes[(i // 4) % 4], 'seed': f'r{i}'}}})
    return out

async def run_chunk(chunk):
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 320})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await pg.add_script_tag(content=BOT)
        for c in chunk:
            await pg.evaluate('([s, d]) => { const g = window.__bhs.game; g.render = () => {}; g.difficulty = d; window.__bhs.startLevel(s); }', [c['spec'], c['diff']])
            r = await pg.evaluate('(nd) => window.__runBot(900, 1/30, { noDash: nd, distracted: true })', not c['dash'])
            r.update({'diff': c['diff'], 'dash': c['dash'], 'size_name': c['spec']['params']['size']})
            res.append(r)
        await b.close()
        for e in errs: res.append({'pageerror': e})
    return res

def worker(chunk): return asyncio.run(run_chunk(chunk))

def summarize(R):
    import statistics as st
    out = {}
    for diff in ['easy', 'normal', 'hard']:
        row = {}
        for dash in [True, False]:
            rs = [r for r in R if r.get('diff') == diff and r.get('dash') == dash and 'goal' in r]
            ch = sum(r['rivalChases'] for r in rs); esc = sum(r['rivalEscapes'] for r in rs)
            losses = sum(1 for r in rs if r['lostToRival'])
            bt = sum(r['biggerT'] for r in rs)
            hunts = [r['time'] - r['outgrowT'] for r in rs if r.get('won') and r.get('outgrowT')]
            outg = [r['outgrowT'] for r in rs if r.get('outgrowT')]
            row['dash' if dash else 'nodash'] = {
                'n': len(rs), 'chases_per_min_bigger': round(ch / max(1, bt / 60), 2),
                # a chase is escaped unless it ended in your death
                'escape_rate': round((ch - losses) / max(1, ch), 2), 'losses_per_level': round(losses / max(1, len(rs)), 2),
                'outgrow_med_s': st.median(outg) if outg else None, 'hunt_med_s': st.median(hunts) if hunts else None,
                'won': sum(1 for r in rs if r.get('won')),
            }
        out[diff] = row
    return out

if __name__ == '__main__':
    per = int(sys.argv[1]) if len(sys.argv) > 1 else 8
    S = specs(per); n = 2
    t0 = time.time()
    with Pool(n) as pool: parts = pool.map(worker, [S[i::n] for i in range(n)])
    allr = [r for part in parts for r in part]
    summ = summarize(allr)
    json.dump({'secs': round(time.time() - t0), 'summary': summ, 'results': allr}, open(f'{ROOT}/test/out/rival.json', 'w'))
    print(f"rival: {len([r for r in allr if 'goal' in r])} runs in {round(time.time()-t0)} s; page errors {len([r for r in allr if 'pageerror' in r])}")
    for d, row in summ.items():
        for k, v in row.items(): print(d, k, v)

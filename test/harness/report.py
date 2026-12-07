"""Combine static/play/tech results into one report: test/out/report.html
and test/out/summary.json."""
import json, statistics as st, base64, io, html, datetime
from PIL import Image
ROOT = '/home/claude/bhs'; OUT = f'{ROOT}/test/out'
S = json.load(open(f'{OUT}/static.json')); P = json.load(open(f'{OUT}/play.json')); T = json.load(open(f'{OUT}/tech.json'))
R = S['results']; PL = [r for r in P['results'] if 'goal' in r]
rows = []
def add(num, name, ok, value, target, note=''): rows.append({'n': num, 'name': name, 'ok': ok, 'value': value, 'target': target, 'note': note})
cnt = lambda f, xs: sum(1 for x in xs if f(x))
nS = len(R)
add(1, 'Beatable check', cnt(lambda r: r['ok'], R) == nS, f"{cnt(lambda r: r['ok'], R)}/{nS} maps", '100%')
won = cnt(lambda r: r.get('won'), PL)
add(2, 'Bot actually wins', won / len(PL) >= 0.99, f"{won}/{len(PL)} levels", '99%+', '; '.join(f"{r['theme']} {r['goal']} {r['size_name']}: {'eaten by rival' if r.get('lostToRival') else 'stuck'} at {r['time']} s" for r in PL if not r.get('won')))
fe = [r['firstEat'] for r in PL if r.get('firstEat') is not None]
add(3, 'First swallow', max(fe) <= 2, f"worst {max(fe)} s", 'within 2 s')
dg = [r for r in PL if r['goal'] in ('devour', 'biggame')]
okdg = cnt(lambda r: r['maxGap'] < 8, dg)
add(4, 'Dead time (Devour/Big Game)', okdg / len(dg) >= 0.95, f"{okdg}/{len(dg)} under 8 s; worst {max(r['maxGap'] for r in dg)} s", '95% under 8 s', 'Breach/Predator gaps are walks to goals: worst ' + str(max(r['maxGap'] for r in PL if r['goal'] in ('breach', 'predator'))) + ' s')
pg = max(r['maxNoGrow'] for r in dg)
add(5, 'Growth plateau', pg <= 20, f"worst {pg} s without growing", 'none over 20 s')
tg = cnt(lambda r: r['maxGap'] <= 1.6, R)
byth = {t: st.median([r['maxGap'] for r in R if r['theme'] == t]) for t in ['city', 'nature', 'garden', 'alien']}
add(6, 'Size-tier gaps', tg / nS >= 0.95, f"{tg}/{nS} maps at 1.6× or less", '1.6× or less', 'median biggest jump: ' + ', '.join(f"{t} {v}×" for t, v in byth.items()))
def human(r): return r['time'] * 2.5 / 60
bands = {'small': (3, 5), 'medium': (5, 9), 'large': (8, 12)}
inb = [r for r in PL if r['size_name'] in bands and r.get('won')]
okb = cnt(lambda r: bands[r['size_name']][0] <= human(r) <= bands[r['size_name']][1], inb)
pergoal = {g: round(st.median([human(r) for r in inb if r['goal'] == g]), 1) for g in ['devour', 'biggame', 'breach', 'predator']}
add(7, 'Level length (person estimate)', okb / max(1, len(inb)) >= 0.8, f"{okb}/{len(inb)} in band", 'S 3–5, M 5–9, L 8–12 min', 'median minutes by goal: ' + ', '.join(f"{g} {v}" for g, v in pergoal.items()))
def med(goal, size): xs = [r['time'] for r in PL if r['goal'] == goal and r['size_name'] == size and r.get('won')]; return st.median(xs) if xs else None
ratios = [med(g, 'large') / med(g, 'medium') for g in ['devour', 'biggame'] if med(g, 'large') and med(g, 'medium')]
rat = round(st.median(ratios), 2) if ratios else 0
add(8, 'Large maps take longer than medium', rat >= 1.3, f"{rat}×", '1.3× or more')
ov = cnt(lambda r: r['overlaps'] == 0 and r['offmap'] == 0, R)
add(9, 'Placement sanity', ov == nS, f"{ov}/{nS} maps clean; {sum(r['overlaps'] for r in R)} overlaps, {sum(r['offmap'] for r in R)} off-map", '0 problems')
ur = cnt(lambda r: r['unreachable'] == 0 and r['leverBad'] == 0, R)
add(10, 'Reachability', ur == nS, f"{ur}/{nS} maps fully reachable", 'all', '; '.join(f"{r['theme']} {r['goal']} {r['size']} seed {r['seed']}" for r in R if r['unreachable'] or r['leverBad'])[:300])
sc = {t: st.median([r['sceneShare'] for r in R if r['theme'] == t]) for t in ['city', 'nature', 'garden', 'alien']}
add(11, 'Scene share', min(sc.values()) >= 0.5, ', '.join(f"{t} {int(v*100)}%" for t, v in sc.items()), '50%+ in every theme')
# C: campaign — every level won, and difficulty climbs by stage
CP = sorted([r for r in PL if r.get('campaign')], key=lambda r: r['campaign'])
if CP:
    stage = lambda n: 'early' if n <= 8 else 'middle' if n <= 15 else 'late'
    med = {g: st.median([human(r) for r in CP if stage(r['campaign']) == g and r.get('won')] or [0]) for g in ['early', 'middle', 'late']}
    cwon = sum(1 for r in CP if r.get('won'))
    rising = med['early'] < med['middle'] < med['late']
    add('C', 'Campaign', cwon == len(CP) and rising, f"bot won {cwon}/{len(CP)}; median person-minutes early {med['early']:.1f}, middle {med['middle']:.1f}, late {med['late']:.1f}",
        'all won; each stage longer than the last', 'per level: ' + ', '.join(f"{r['campaign']}:{human(r):.1f}{'' if r.get('won') else '✗'}" for r in CP))
DR = [r for r in R if r.get('dist')]
if DR:
    bad = [r for r in DR if r['dist']['n'] < 3 or r['dist']['maxOv'] > 0.4 or r['dist']['unreachD']]
    themes = sorted(set(r['theme'] for r in DR))
    worst = max(DR, key=lambda r: r['dist']['maxOv'])['dist']
    add('11b', 'Districts', not bad, f"{len(DR)-len(bad)}/{len(DR)} maps ok ({', '.join(themes)}); fewest {min(r['dist']['n'] for r in DR)} districts; most similar pair {worst['pair']} at {int(worst['maxOv']*100)}%", '3+ districts, mixes overlap ≤40%, all reachable', 'themes without districts yet are not counted')
em = cnt(lambda r: r['emptyD'] <= 12, R)
add(12, 'No big empty patches', em / nS >= 0.95, f"{em}/{nS} maps; worst {max(r['emptyD'] for r in R)} m", 'none over 12 m', 'median by theme: ' + ', '.join(f"{t} {st.median([r['emptyD'] for r in R if r['theme']==t])} m" for t in ['city','nature','garden','alien']))
va = [v['layoutDiff'] for v in S['variety']]
add(13, 'Variety between seeds', st.median(va) >= 0.3 and min(va) >= 0.15, f"median {st.median(va)}, lowest {min(va)}", 'median 0.3+, lowest 0.15+')
fa = cnt(lambda r: r.get('stuckCount', 0) == 0, PL)
add(14, 'Stuck detector: no false alarms', fa == len(PL), f"{len(PL) - fa} false alarms in {len(PL)} levels", '0')
for key, num in [('15 stuck detector (real dead ends)', 15), ('16 creative route', 16), ('17 frame budget', 17), ('18 memory', 18), ('19 console', 19), ('20 inputs', 20), ('21 screens', 21), ('22 saves', 22), ('23 labels', 23)]:
    t = T[key]; add(num, key.split(' ', 1)[1].capitalize(), t['ok'], t['detail'][:220], '')
pr = [r for r in PL if r['goal'] == 'predator']
losses = cnt(lambda r: r.get('lostToRival'), pr)
# B: rival bench (distracted bot, Predator maps, each difficulty, with/without dash)
RV = json.load(open(f'{OUT}/rival.json'))['summary']
TG = {'easy': (0.6, 1.6, 0.3, 0.85, 0.98), 'normal': (1, 2, 0.6, 0.7, 0.9), 'hard': (2, 3, 1, 0.55, 0.8)}
okB, parts = True, []
for d, (cl, ch, ml, en, ed) in TG.items():
    a, b = RV[d]['dash'], RV[d]['nodash']
    cpm = (a['chases_per_min_bigger'] + b['chases_per_min_bigger']) / 2
    loss = (a['losses_per_level'] + b['losses_per_level']) / 2
    hunt = a['hunt_med_s'] or 99
    ok = cl <= cpm <= ch and loss <= ml and hunt <= 25 and b['escape_rate'] >= en and a['escape_rate'] >= ed
    okB = okB and ok
    parts.append(f"{d}: chases/min {cpm:.1f}, escapes {b['escape_rate']:.0%} / {a['escape_rate']:.0%} with dash, losses/level {loss:.2f}, outgrow {a['outgrow_med_s']} s, hunt {hunt} s")
add('B', 'Rival (all difficulties)', okB, '; '.join(parts), 'chases/min E ~1, N 1–2, H 2–3; losses/level E<0.3, N<0.6, H<1; hunt ≤25 s; escape at least E 85/98%, N 70/90%, H 55/80% (no dash/dash)')
passed = sum(1 for r in rows if r['ok'])
summary = {'date': datetime.date.today().isoformat(), 'passed': passed, 'total': len(rows), 'rows': rows, 'static_maps': nS, 'play_levels': len(PL), 'play_secs': P['secs']}
json.dump(summary, open(f'{OUT}/summary.json', 'w'))
im = Image.open(f'{OUT}/theme_grid.png'); im.thumbnail((1100, 1100)); buf = io.BytesIO(); im.convert('RGB').save(buf, 'JPEG', quality=78)
grid64 = base64.b64encode(buf.getvalue()).decode()
tr = '\n'.join(f"<tr class='{'ok' if r['ok'] else 'bad'}'><td>{r['n']}</td><td>{html.escape(r['name'])}</td><td><span class='pill'>{'Pass' if r['ok'] else 'Fail'}</span></td><td>{html.escape(str(r['value']))}</td><td>{html.escape(r['target'])}</td><td>{html.escape(r['note'])}</td></tr>" for r in rows)
page = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Test report</title>
<style>:root{{color-scheme:light dark;--bg:light-dark(#f7f5f0,#151311);--ink:light-dark(#1b1916,#f5f1ea);--dim:light-dark(#6b655c,#b4ada3);--line:light-dark(#e4dfd4,#34302b);--good:light-dark(#1f7a3a,#8fe0a0);--bad:light-dark(#b3261e,#ff9b8a)}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}*{{box-sizing:border-box;min-width:0}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 "Inter","Helvetica Neue",Helvetica,Arial,system-ui,sans-serif;padding:clamp(20px,4vw,48px) max(4vw,16px);max-width:1240px}}
h1{{font-size:clamp(28px,4vw,40px);line-height:1.05;margin:0 0 6px;letter-spacing:-.02em}}p{{color:var(--dim);margin:0 0 18px;max-width:70ch}}.big{{font-size:44px;font-weight:800}}
.scroll{{overflow-x:auto}}table{{border-collapse:collapse;width:100%;font-size:14px}}th,td{{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}}th{{color:var(--dim);font-weight:600}}
.pill{{font-weight:700;font-size:12px;padding:2px 8px;border-radius:99px}}tr.ok .pill{{color:var(--good);border:1px solid var(--good)}}tr.bad .pill{{color:var(--bad);border:1px solid var(--bad)}}td:first-child{{color:var(--dim)}}img{{max-width:100%;border-radius:10px;margin-top:10px}}</style></head><body>
<h1>Test report, {summary['date']}</h1><p><span class="big">{passed}/{len(rows)}</span> tests pass. Static checks on {nS} generated maps; the bot played {len(PL)} levels in {P['secs']} s; tech tests ran with rendering on.</p>
<div class="scroll"><table><thead><tr><th>#</th><th>Test</th><th>Result</th><th>Measured</th><th>Target</th><th>Notes</th></tr></thead><tbody>{tr}</tbody></table></div>
<h2>Theme grid</h2><p>Each theme at hole sizes 1, 4, 10 and 20 m.</p><img alt="Theme grid" src="data:image/jpeg;base64,{grid64}"></body></html>"""
open(f'{OUT}/report.html', 'w').write(page)
print(f'report: {passed}/{len(rows)} pass')
for r in rows: print(('PASS ' if r['ok'] else 'FAIL ') + str(r['n']), r['name'], '|', r['value'])

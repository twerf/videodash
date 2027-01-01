"""Builds index.html from the pre-flight page (src/base.html): same data code and tools, new shell. Run: python3 src/build.py"""
import os, re, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s = open(R + '/src/base.html', encoding='utf-8', newline='').read().replace('\r\n', '\n')


def sub(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:100])
    s = s.replace(a, b)


def section(i):
    m = re.search(r'  <section id="%s".*?\n  </section>\n' % i, s, re.S)
    assert m, i
    return re.sub(r'^\s*<section[^>]*>|</section>\s*$', '', m.group(0))


sub(re.search(r'<link href="https://fonts.googleapis.com[^>]*>', s).group(0), '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,100..900&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">')
sub('content="#0c0d0f"', 'content="#3a1d78"')
sub('content="black">', 'content="black-translucent">')
sub('</style>', open(R + '/src/flight.css').read() + '</style>')

scene = lambda i, inner: f'<div class="scene" id="{i}">{inner}</div>\n'
nx = lambda r: ''.join(f'<button class="nx" data-row="{r}" data-by="{d}" aria-label="{l}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="{p}"/></svg></button>' for d, l, p in [(-1, 'Back', 'M15 5l-7 7 7 7'), (1, 'More', 'M9 5l7 7-7 7')])
hidden = ''.join(re.search(r'  <section id="%s".*?\n  </section>\n' % i, s, re.S).group(0) for i in ['v-money', 'v-court', 'v-overseer', 'v-todo', 'v-station', 'v-city', 'v-live'])
main = f'''<canvas id="sky" aria-hidden="true"></canvas>
<canvas id="gl" aria-hidden="true"></canvas>
<main>
<section aria-label="Stats">
{scene('sHero', '<h1 class="vh" id="h1">VideoDash</h1><div id="mNum" aria-hidden="true"></div><div id="lSub"></div><div id="hero4"></div>')}
{scene('sGraph', '<div class="ghead"><div><div id="cDate"></div><div id="cNum"></div></div><div id="cBest"></div></div><canvas id="mChart" role="img" aria-label="Total views over time"></canvas>')}
{scene('sCrew', '<h2 class="t">Your channels</h2><div id="crew"></div>')}
{scene('sHits', '<div class="rhead"><h2 class="t" style="margin-bottom:0">Your biggest videos</h2>' + nx('hits') + '</div><div class="row" id="hits"></div>')}
<div class="tools" id="tStats"><h2 class="big">All the numbers</h2>{section('v-stats')}</div>
</section>
<section aria-label="Queue">
{scene('sQueue', '<div class="rhead"><h2 class="word">Queue</h2>' + nx('wheel') + '</div><div class="lead"><b id="qBig"></b><span id="qSub"></span></div><div class="row" id="wheel"></div>')}
<div class="tools" id="tQueue">{section('v-queue')}</div>
</section>
<section aria-label="Apps">
{scene('sApps', '<h2 class="word">Apps</h2><div class="lead"><b id="aBig"></b><span id="aSub"></span></div>')}
<div class="tools" id="tApps">{section('v-line')}</div>
</section>
<section aria-label="Ideas">
{scene('sIdeas', '<h2 class="word">Ideas</h2><div class="lead"><b id="iBig"></b><span id="iSub"></span></div><canvas id="stars" role="img" aria-label="Every saved idea as a star, grouped by topic. The full list is below."></canvas><div id="iCard"></div>')}
<div class="tools" id="tIdeas">{section('v-ideas')}</div>
</section>
<section aria-label="Live">
{scene('sLive', '<div class="nwstat" id="nwStat" role="status"><i aria-hidden="true"></i><h2 class="word" id="nwWord">Live</h2></div><div class="lead" id="nwSub">Checking the Mac mini...</div>')}
<div class="tools" id="tLive">{section('v-now')}</div>
</section>
</main>
<div hidden>{hidden}</div>
'''
a, b = s.index('<main>'), s.index('</main>') + 7
s = s[:a] + main + s[b:]

# --- behavior: one long page instead of tabs
a = s.index('function setView(v) {'); b = s.index("$$('#tabs button, #bnav button').forEach((b) => b.onclick")
s = s[:a] + "function setView(v) { window.Story?.go(v); }\n" + s[b:]
s = re.sub(r"if \(location\.hash === '#[^\n]*\n", '', s)
sub("computeBase(); renderChips(); renderStats(); renderQueue();", "computeBase(); renderChips(); renderStats(); renderQueue(); window.Story?.update();")
sub("addEventListener('resize', () => S && view === 'stats' && drawChart());", "addEventListener('resize', () => S && drawChart());")
sub("renderChips(); renderStats(); scrollTo({ top: 0 }); } };", "renderChips(); renderStats(); window.Story?.tools('tStats'); } };")
# app pictures load as they come up instead of 60 at once
sub("$$('#alX img[data-ghimg]').forEach(async (im) => { im.src = await ghImg(im.dataset.ghimg); });", "$$('#alX img[data-ghimg]').forEach((im) => { if (imgCache[im.dataset.ghimg]) ghImg(im.dataset.ghimg).then((u) => (im.src = u)); else alSee.observe(im); });")
sub("function renderLine() {", "const alSee = new IntersectionObserver((es) => es.forEach(async (e) => { if (!e.isIntersecting) return; alSee.unobserve(e.target); e.target.src = await ghImg(e.target.dataset.ghimg); }), { rootMargin: '700px' });\nfunction renderLine() {")
sub("const y = window.scrollY; _rl();", "const y = window.scrollY; _rl(); window.Story?.line();")
sub("function renderIdeas() {", "function renderIdeas() { queueMicrotask(() => window.Story?.ideas());")
i = s.index('function renderQueue() {'); s = s[:i] + "function renderQueue() { queueMicrotask(() => window.Story?.queue());" + s[i + len('function renderQueue() {'):]
# Videos, Roblox, TTShop, Anime, Nico (kind skits); Conversations tab removed (Matthew, Dec 31 2026); other queue items stay in queue.json but are not shown
i = s.index('id="qKind">') + len('id="qKind">'); j = s.index('</div>', i)
s = s[:i] + '<button data-k="videos">Videos</button><button data-k="roblox">Roblox</button><button data-k="ttshop">TTShop</button><button data-k="anime">Anime</button><button data-k="skits">Nico</button><button data-k="longform">Longform</button>' + s[j:]
sub("QK = (['other', 'slides'].includes(localStorage.vd_qk) ? 'videos' : localStorage.vd_qk) || 'videos'", "QK = ['roblox', 'ttshop', 'anime', 'skits', 'longform'].includes(localStorage.vd_qk) ? localStorage.vd_qk : 'videos'")
# long lists fold so the flight keeps moving
i = s.index("$('#boX').innerHTML = hot.map((b) => {"); j = s.index("}).join('') + (watch.length", i)
s = s[:i] + "const boCards = hot.map((b) => {" + s[i + len("$('#boX').innerHTML = hot.map((b) => {"):j] + "});\n  $('#boX').innerHTML = boCards.slice(0, 3).join('') + (boCards.length > 3 ? `<details class=\"fold\"><summary>Show ${boCards.length - 3} more breakouts</summary>${boCards.slice(3).join('')}</details>` : '') + (watch.length" + s[j + len("}).join('') + (watch.length"):]
sub("+ L.map((i) => { const s = st[i.n] || ''; return `<div class=\"tr idr\">", "+ L.slice(0, idMax).map((i) => { const s = st[i.n] || ''; return `<div class=\"tr idr\">")
sub("</button></div>`; }).join('') || '<div class=\"tr dim\">Nothing here</div>';", "</button></div>`; }).join('') + (L.length > idMax ? `<button class=\"more\" id=\"idMore\">Show more, ${L.length - idMax} left</button>` : '') || '<div class=\"tr dim\">Nothing here</div>';")
sub("let idTier = 0, idCat = 'All';", "let idTier = 0, idCat = 'All', idMax = 12;\ndocument.addEventListener('click', (e) => { if (e.target.id === 'idMore') { idMax += 30; renderIdeas(); } });")
# chart colors
for x, y in [("'rgba(236,236,238,.14)'", "'rgba(255,157,77,.55)'"), ("'rgba(236,236,238,0)'", "'rgba(255,79,123,0)'"), ("x.strokeStyle = '#ececee'; x.lineWidth = 1.5", "x.strokeStyle = '#ffb84d'; x.lineWidth = 3.5"), ("x.strokeStyle = '#24262b'", "x.strokeStyle = 'rgba(190,178,255,.18)'")]: sub(x, y)
s = s.replace("x.fillStyle = '#6c7079'", "x.fillStyle = '#b9b0e6'").replace('11px "Geist Mono", monospace', '600 12px "Instrument Sans", sans-serif')
sub('<canvas id="chart" height="150">', '<canvas id="chart" height="230">')
sub('</body>', '<script src="flight.js?v=' + str(int(__import__("time").time())) + '" defer onerror="document.body.classList.add(\'ready\',\'nogl\',\'calm\')"></script>\n</body>')
open(R + '/index.html', 'w', encoding='utf-8', newline='\n').write(s)
subprocess.run(['npx', 'esbuild', 'src/story.js', '--bundle', '--minify', '--format=iife', '--target=es2021', '--legal-comments=eof', '--outfile=flight.js'], cwd=R, check=True)
print(len(s), os.path.getsize(R + '/flight.js'))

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

scene = lambda i, inner: f'<div class="scene" id="{i}"><div class="stick">{inner}</div></div>\n'
skip = lambda t, l: f'<button class="skip" data-jump="{t}">{l}</button>'
hidden = ''.join(re.search(r'  <section id="%s".*?\n  </section>\n' % i, s, re.S).group(0) for i in ['v-money', 'v-court', 'v-overseer', 'v-todo', 'v-station', 'v-city', 'v-live'])
main = f'''<canvas id="sky" aria-hidden="true"></canvas>
<div id="mid" aria-hidden="true"><canvas id="mChart"></canvas><div id="mNum"></div><div id="mName"></div></div>
<canvas id="gl" aria-hidden="true"></canvas>
<main>
<section aria-label="Stats">
{scene('sLaunch', '<h1 class="vh" id="h1">VideoDash</h1><div id="launchTxt"><div class="a" id="lSub"></div><div class="b" id="lDay"></div></div><div id="count" aria-hidden="true"></div>' + skip('tStats', 'Skip to the numbers'))}
{scene('sClimb', '<div class="hud"><div id="cDate"></div><div id="cNum"></div></div><div id="cBest"></div>' + skip('tStats', 'Skip to the numbers'))}
{scene('sCrew', '<div id="crewInfo"></div><div id="crewDots" aria-hidden="true"></div>' + skip('sHits', 'Skip to top videos'))}
{scene('sHits', '<div id="tunnel"></div><div class="shead">Your biggest videos</div>' + skip('tStats', 'Skip to the numbers'))}
<div class="tools" id="tStats"><h2 class="big">All the numbers</h2>{section('v-stats')}</div>
</section>
<section aria-label="Queue">
{scene('sQueue', '<div class="wbox"><h2 class="word">Queue</h2></div><div class="lead"><b id="qBig"></b><span id="qSub"></span></div><div id="wheel"></div>' + skip('tQueue', 'Open the full list'))}
<div class="tools" id="tQueue"><h2 class="big">Everything in line</h2>{section('v-queue')}</div>
</section>
<section aria-label="Apps">
{scene('sApps', '<div class="wbox"><h2 class="word">Apps</h2></div><div class="lead"><b id="aBig"></b><span id="aSub"></span></div>').replace('class="scene"', 'class="scene short"')}
<div class="tools" id="tApps">{section('v-line')}</div>
</section>
<section aria-label="Ideas">
{scene('sIdeas', '<canvas id="stars" role="img" aria-label="Every saved idea as a star, grouped by topic. The full list is below."></canvas><div class="wbox"><h2 class="word">Ideas</h2></div><div class="lead"><b id="iBig"></b><span id="iSub"></span></div><div id="iCard"></div>' + skip('tIdeas', 'Open the full list'))}
<div class="tools" id="tIdeas"><h2 class="big">Add one, or dig through them</h2>{section('v-ideas')}</div>
{scene('sEnd', '<div class="t">That is everything.</div><button class="btn pri" data-jump="sLaunch">Fly it again</button>')}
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

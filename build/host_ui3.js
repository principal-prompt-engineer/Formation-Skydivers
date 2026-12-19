/* ===== Host UI part 3: app shell (rail, side panel, resizers, profile chart, status bar, palette) ===== */
var E = window.SkydiveEgg, toast = S.toast;
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
var IC = {
  jump: '<path d="M4 11a8 8 0 0 1 16 0c-2-1.4-4-1.4-4 0-2-1.4-4-1.4-4 0-2-1.4-4-1.4-4 0Z"/><path d="M5 12l6 8M19 12l-6 8M12 11v9"/>',
  map: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5"/>',
  models: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12v10M12 12L3 7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'
};
function ic(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; }

/* the egg's panel lives in the side panel */
var panel = document.getElementById('skydive-panel');
$('#jumpbody').appendChild(panel); E.open();
$('#sd-go').onclick = function () { E.launch(); };
$('#sd-stop').onclick = function () { E.stop(); };

/* ---------- rail with hover names (app-shell-layout 2a) ---------- */
var SECT = [['jump', 'Jump'], ['map', 'Map'], ['models', 'Models'], ['settings', 'Settings']], section = 'jump';
function renderRail() {
  var r = $('#rail');
  if (!r.children.length) r.innerHTML = SECT.map(function (s) { return '<button class="ib' + (s[0] === 'settings' ? ' last' : '') + '" data-s="' + s[0] + '" aria-label="' + s[1] + '">' + ic(s[0]) + '<span class="nm">' + s[1] + '</span></button>'; }).join('');
  var open = !$('#side').classList.contains('closed');
  [].forEach.call(r.children, function (b) { b.setAttribute('aria-current', String(section === b.dataset.s && open)); });
  SECT.forEach(function (s) { $('#sec-' + s[0]).hidden = s[0] !== section; });
}
$('#rail').addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return; var s = b.dataset.s, side = $('#side');
  if (s === section && !side.classList.contains('closed')) side.classList.add('closed'); else { section = s; side.classList.remove('closed'); }
  renderRail(); after();
});
(function () {
  var cur = null, timer = 0, rail = $('#rail');
  function phone() { return matchMedia('(max-width:700px)').matches; }
  function open(b) { if (phone()) return; clearTimeout(timer); if (cur && cur !== b) cur.classList.remove('ext'); cur = b; b.classList.add('ext'); }
  function close(b) { timer = setTimeout(function () { b.classList.remove('ext'); if (cur === b) cur = null; }, 90); }
  rail.addEventListener('pointerover', function (e) { if (e.pointerType === 'touch') return; var b = e.target.closest('.ib'); if (b) open(b); });
  rail.addEventListener('pointerout', function (e) { var b = e.target.closest('.ib'); if (b && !b.contains(e.relatedTarget)) close(b); });
  rail.addEventListener('focusin', function (e) { var b = e.target.closest('.ib'); if (b && b.matches(':focus-visible')) open(b); });
  rail.addEventListener('focusout', function (e) { var b = e.target.closest('.ib'); if (b) close(b); });
})();

/* ---------- Map section: base map, labels ---------- */
function renderMap() {
  var h = '<h3 class="st">Base map</h3>' + Object.keys(S.LAYERS).map(function (k) { return '<button class="row" role="radio" data-l="' + k + '" aria-checked="' + (S.layerKey() === k) + '"><span>' + S.LAYERS[k].name + '</span></button>'; }).join('');
  h += '<h3 class="st">Overlays</h3><label class="row"><input type="checkbox" id="lbl"' + (S.PF.labels !== undefined ? (S.PF.labels ? ' checked' : '') : ' checked') + '><span>Place names (2D map)</span></label>';
  if (S.V3.setGrid) h += '<label class="row"><input type="checkbox" id="grid"' + (S.V3.gridOn() ? ' checked' : '') + '><span>100 m scale grid (3D)</span></label>';
  h += '<p style="color:var(--text2);margin:12px 0 0">The 3D view draws the same base map as its ground. Satellite imagery is Esri World Imagery and may not be available at every zoom.</p>';
  $('#mapbody').innerHTML = h;
}
$('#mapbody').addEventListener('click', function (e) { var b = e.target.closest('[data-l]'); if (b) { S.setLayer(b.dataset.l); renderMap(); } });
$('#mapbody').addEventListener('change', function (e) { if (e.target.id === 'lbl') S.setLabels(e.target.checked); if (e.target.id === 'grid') S.V3.setGrid(e.target.checked); });

/* ---------- Settings section: theme, control style, compass, view button ---------- */
var theme = ls('sdv-theme') || 'system';
function setTheme(m) {
  theme = m; ls('sdv-theme', m); var r = document.documentElement; if (m === 'system') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', m);
  S.V3.touch(); renderSettings();
}
function renderSettings() {
  var C = S.ctl, h = '<h3 class="st">Theme</h3><div class="seg" id="seg">' + ['light', 'dark', 'system'].map(function (m) { return '<button data-m="' + m + '" aria-pressed="' + (theme === m) + '">' + m[0].toUpperCase() + m.slice(1) + '</button>'; }).join('') + '</div>';
  if (S.setLight) h += '<h3 class="st">3D lighting</h3><div class="seg" id="lseg">' + [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']].map(function (m) { return '<button data-lt="' + m[0] + '" aria-pressed="' + (S.lightMode() === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>';
  h += '<h3 class="st">3D control style</h3><div class="seg" id="cseg">' + C.modes.map(function (m) { return '<button data-c="' + m + '" aria-pressed="' + (C.mode === m) + '">' + C.names[m] + '</button>'; }).join('') + '</div>';
  var pf = C.prefs();
  h += '<h3 class="st">Compass (2D map)</h3><div class="skins" id="skins">' + C.skins.map(function (k) { return '<button data-k="' + k[0] + '" title="' + k[1] + '" aria-label="' + k[1] + '" aria-pressed="' + (pf[0] === k[0]) + '">' + C.skinSVG(k[0], pf[1]) + '</button>'; }).join('') + '</div>';
  h += '<div class="seg" id="cm">' + [['needle', 'Needle'], ['dial', 'Dial']].map(function (m) { return '<button data-cm="' + m[0] + '" aria-pressed="' + (pf[1] === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>';
  h += '<h3 class="st">2D / 3D button</h3><div class="seg" id="tg">' + [['ico', 'Icon'], ['text', 'Text']].map(function (m) { return '<button data-t="' + m[0] + '" aria-pressed="' + ((S.PF.tog === 'text') === (m[0] === 'text')) + '">' + m[1] + '</button>'; }).join('') + '</div>';
  h += '<p style="color:var(--text2)">Drag the 3D view to orbit, right or shift drag to pan, wheel or pinch to zoom. On the 2D map, drag the compass ring (or twist with two fingers, or shift and drag) to rotate.</p>';
  $('#setbody').innerHTML = h;
}
$('#setbody').addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  if (b.dataset.lt) { S.setLight(b.dataset.lt); renderSettings(); }
  else if (b.dataset.m) setTheme(b.dataset.m);
  else if (b.dataset.c) { S.ctl.set(b.dataset.c); renderSettings(); }
  else if (b.dataset.k) { S.PF.compass = b.dataset.k; S.savePF(); S.ctl.remount(); renderSettings(); }
  else if (b.dataset.cm) { S.PF.cmode = b.dataset.cm; S.savePF(); S.ctl.remount(); renderSettings(); }
  else if (b.dataset.t) { S.PF.tog = b.dataset.t === 'text' ? 'text' : 'ico'; S.savePF(); S.ctl.refreshTog(); renderSettings(); }
});

/* ---------- resizers (side panel, jump profile): pointer, touch and keyboard ---------- */
function resizer(id, o) {
  var h = $(id), cur = +ls(o.key) || o.def;
  function max() { return typeof o.max === 'function' ? o.max() : o.max; }
  function set(v, save) { v = Math.max(o.min, Math.min(max(), Math.round(v))); cur = v; document.documentElement.style.setProperty(o.v, v + 'px'); h.setAttribute('aria-valuenow', v); h.setAttribute('aria-valuemin', o.min); h.setAttribute('aria-valuemax', max()); if (save) ls(o.key, v); return v; }
  set(cur);
  h.addEventListener('pointerdown', function (e) {
    h.setPointerCapture(e.pointerId); var s = o.axis === 'x' ? e.clientX : e.clientY, s0 = cur; document.body.classList.add('dragging'); h.classList.add('on');
    function mv(ev) { var d = (o.axis === 'x' ? ev.clientX : ev.clientY) - s, v = s0 + d * o.dir;
      if (o.snap) { var top = $('#main').getBoundingClientRect().top + 28, sn = ev.clientY < top; h.classList.toggle('snap', sn); if (sn) v = max(); }
      set(v); }
    function up() { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); h.classList.remove('on'); h.classList.remove('snap'); set(cur, true); after(); }
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
  });
  h.addEventListener('keydown', function (e) {
    var st = e.shiftKey ? 48 : 16, k = e.key, v = cur, inc = o.axis === 'x' ? 'ArrowRight' : 'ArrowUp', dec = o.axis === 'x' ? 'ArrowLeft' : 'ArrowDown';
    if (k === inc) v += st; else if (k === dec) v -= st; else if (k === 'Home') v = o.min; else if (k === 'End') v = max(); else return;
    e.preventDefault(); set(v, true); after();
  });
  var prev = null;
  h.addEventListener('dblclick', function () { if (o.snap) { if (prev === null || cur < max()) { prev = cur; set(max(), true); } else { set(prev, true); prev = null; } } else set(o.def, true); after(); });
  window.addEventListener('resize', function () { set(cur); });
}
resizer('#h-side', { v: '--side-w', key: 'sdv-side', axis: 'x', dir: 1, def: 340, min: 240, max: function () { return Math.min(600, innerWidth * .5); } });
resizer('#h-bottom', { v: '--bottom-h', key: 'sdv-bottom', axis: 'y', dir: -1, def: 200, min: 120, max: function () { return $('#main').clientHeight - 12 - 80; }, snap: true });
function after() { requestAnimationFrame(onResize); }
function onResize() { S.lm.invalidateSize(); S.V3.touch(); S.resize3(); drawChart(); }
new ResizeObserver(function () { onResize(); }).observe($('#mapwrap'));

/* ---------- jump profile chart (bottom panel) ---------- */
function drawChart() {
  var box = $('#chart'), p = E.profile && E.profile(), W = box.clientWidth, H = box.clientHeight;
  if (!p || p.t.length < 2 || W < 60 || H < 50) { box.innerHTML = '<div class="empty">Launch a jump to see altitude against time.</div>'; return; }
  var L = 48, R = 14, T = 8, B = 22, tmax = p.t[p.t.length - 1] || 1, zm = 4200;
  var x = function (t) { return L + t * (W - L - R) / tmax; }, y = function (z) { return T + (zm - z) * (H - T - B) / zm; };
  var line = function (arr, col, from) { var d = ''; for (var i = from || 0; i < arr.length; i++) { if (arr[i] === null || arr === p.zplane && arr[i] <= 0) continue; d += (d ? 'L' : 'M') + x(p.t[i]).toFixed(1) + ' ' + y(arr[i]).toFixed(1); } return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="1.8"/>'; };
  var g = ''; for (var k = 0; k <= 4; k++) { var z = zm * k / 4; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(z) + '" y2="' + y(z) + '" stroke="var(--border)"/><text x="' + (L - 6) + '" y="' + (y(z) + 4) + '" text-anchor="end" font-size="10.5" fill="var(--text3)">' + Math.round(z) + ' m</text>'; }
  for (var j = 0; j <= 4; j++) g += '<text x="' + (L + j * (W - L - R) / 4) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10.5" fill="var(--text3)">' + Math.round(tmax * j / 4) + ' s</text>';
  box.innerHTML = '<svg role="img" aria-label="Altitude of the aircraft and jumpers against time">' + g + line(p.zplane, '#8d99a6') + line(p.zmax, '#e8453c') + line(p.zmean, '#2a9d8f') + line(p.zmin, '#e9c46a') + '</svg>';
}
$('#proftog').onclick = function () { $('#bottom').classList.toggle('closed'); after(); };

/* ---------- status bar ---------- */
S.lm.on('mousemove', function (e) { $('#coords').textContent = e.latlng.lat.toFixed(5) + '\u00b0, ' + e.latlng.lng.toFixed(5) + '\u00b0'; });
setInterval(function () {
  var st = E.debug.stats(), ph = $('#phase');
  if (E.isRunning() && st) { ph.textContent = st.phase + ' \u00b7 landed ' + st.landed + '/' + st.crowd; ph.classList.add('go'); } else { ph.textContent = st && st.landed ? 'Done \u00b7 ' + st.landed + ' landed' : 'Ready'; ph.classList.remove('go'); }
  $('#zl').textContent = S.ctl.is2D() ? 'Zoom ' + S.lm.getZoom().toFixed(1) : 'Range ' + (S.V3.orb.dist >= 1000 ? (S.V3.orb.dist / 1000).toFixed(1) + ' km' : Math.round(S.V3.orb.dist) + ' m');
  $('#sd-go').disabled = E.isRunning(); $('#sd-stop').disabled = !E.isRunning();
  if (!$('#bottom').classList.contains('closed')) drawChart();
}, 400);

/* ---------- header: search, locate, command palette ---------- */
$('#hsearch').addEventListener('keydown', function (e) {
  if (e.key !== 'Enter') return; var q = this.value.trim(); if (!q) return;
  fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (j) {
    if (!j.length) { toast('No place found'); return; }
    var ll = [+j[0].lat, +j[0].lon]; if (S.ctl.is2D()) S.lm.setView(ll, 15); else S.goTo(ll, { range: S.V3.orb.dist, pitch: S.V3.orb.pitch });
    toast(j[0].display_name.split(',').slice(0, 2).join(','));
  }).catch(function () { toast('Search needs an internet connection'); });
});
$('#locate').onclick = function () {
  if (!navigator.geolocation) { toast('Location is not available'); return; }
  navigator.geolocation.getCurrentPosition(function (p) { var ll = [p.coords.latitude, p.coords.longitude]; if (S.ctl.is2D()) S.lm.setView(ll, 15); else S.goTo(ll, { range: S.V3.orb.dist, pitch: S.V3.orb.pitch }); }, function () { toast('Location was blocked'); });
};
var CMDS = [['Camera: free', function () { setCam('free'); }], ['Camera: aircraft', function () { setCam('plane'); }], ['Camera: jumper', function () { setCam('jumper'); }], ['Pause or play', function () { $('#t-play').click(); }], ['Lighting: day', function () { S.setLight && S.setLight('day'); renderSettings(); }], ['Lighting: dusk', function () { S.setLight && S.setLight('dusk'); renderSettings(); }], ['Lighting: night', function () { S.setLight && S.setLight('night'); renderSettings(); }], ['Launch jump', function () { E.launch(); }], ['Stop jump', function () { E.stop(); }], ['Switch 2D / 3D', function () { S.ctl.toggle(); }], ['Toggle jump profile', function () { $('#proftog').click(); }],
  ['Map: satellite', function () { S.setLayer('sat'); renderMap(); }], ['Map: topographic', function () { S.setLayer('topo'); renderMap(); }], ['Map: streets', function () { S.setLayer('osm'); renderMap(); }],
  ['Theme: light', function () { setTheme('light'); }], ['Theme: dark', function () { setTheme('dark'); }], ['Theme: system', function () { setTheme('system'); }]];
function listCmd(q) { $('#cmdlist').innerHTML = CMDS.filter(function (c) { return c[0].toLowerCase().indexOf(q.toLowerCase()) > -1; }).map(function (c) { return '<button class="row" data-i="' + CMDS.indexOf(c) + '">' + c[0] + '</button>'; }).join(''); }
function openCmd() { $('#cmdin').value = ''; listCmd(''); $('#cmd').showModal(); $('#cmdin').focus(); }
$('#cmdin').addEventListener('input', function (e) { listCmd(e.target.value); });
$('#cmdlist').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { $('#cmd').close(); CMDS[+b.dataset.i][1](); } });
$('#cmdin').addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = $('#cmdlist button'); if (b) b.click(); } });
$('#cmdbtn').onclick = openCmd;
document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmd(); } });


/* ---------- transport and cameras (bottom panel) ---------- */
var V3 = S.V3, tp = $('#tp'), seekT = 0, scrubbing = false;
tp.innerHTML = '<button class="tb" id="t-restart" aria-label="Restart" title="Restart the jump">\u23EE</button><button class="tb" id="t-play" aria-label="Play or pause" title="Play or pause">\u25B6</button>' +
  '<select id="t-speed" aria-label="Playback speed">' + [1, 2, 3, 4, 6, 8].map(function (v) { return '<option value="' + v + '">' + v + '\u00d7</option>'; }).join('') + '</select>' +
  '<input type="range" id="t-line" min="0" max="260" step="0.5" value="0" aria-label="Timeline"><span id="t-time">0:00</span><span class="sep"></span>' +
  '<button class="tb" data-cam="free" aria-pressed="true">Free</button><button class="tb" data-cam="plane">Aircraft</button><button class="tb" data-cam="jumper">Jumper</button>' +
  '<button class="tb" id="c-prev" aria-label="Previous jumper" title="Previous jumper">\u25C0</button><button class="tb" id="c-next" aria-label="Next jumper" title="Next jumper">\u25B6</button>';
var fmt = function (t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); };
$('#t-speed').value = String(Math.round(E.speed()));
$('#t-speed').onchange = function () { E.setSpeed(+this.value); };
$('#t-play').onclick = function () { if (E.isRunning()) E.pause(); else if (E.hasRun()) { E.seek(0); E.pause(false); } else E.launch(); };
$('#t-restart').onclick = function () { if (E.hasRun()) { E.seek(0); E.pause(false); } else E.launch(); };
var line = $('#t-line');
line.addEventListener('pointerdown', function () { scrubbing = true; });
line.addEventListener('pointerup', function () { scrubbing = false; });
line.addEventListener('input', function () { scrubbing = true; var now = performance.now(); if (now - seekT > 90) { seekT = now; E.seek(+line.value); } });
line.addEventListener('change', function () { E.seek(+line.value); scrubbing = false; });
function aliveDivers() { var n = E.count(), out = []; if (!n) return out; for (var i = 0; i < n.divers; i++) { var o = E.obj('diver', i); if (o && o.alive) out.push(i); } return out; }
function ensure3D() { if (S.ctl.is2D()) S.ctl.toggle(); }
function setCam(kind) {
  if (kind === 'free') { V3.follow = null; if (E.count() && S.ctl.is2D()) V3.autoFrame2D = true; else if (E.count() && !V3.inViewer()) V3.autoFrame = true; else V3.orb.tz = 0; }
  else if (kind === 'plane') { if (!E.count()) { toast('Launch a jump first'); return; } ensure3D(); V3.hideModel && V3.hideModel(); V3.follow = { kind: 'plane', i: 0 }; V3.orb.dist = 150; V3.orb.pitch = 72; }
  else if (kind === 'jumper') {
    if (!E.count()) { toast('Launch a jump first'); return; } ensure3D(); V3.hideModel && V3.hideModel();
    var i = E.selected(); if (i < 0) { var al = aliveDivers(); i = al.length ? al[0] : 0; E.select(i); }
    V3.follow = { kind: 'jumper', i: i }; V3.orb.dist = 26; V3.orb.pitch = 70;
  }
  syncCamButtons();
}
function stepJumper(d) {
  var n = E.count(); if (!n) return; var al = aliveDivers(); if (!al.length) return; var cur = E.selected(), k = al.indexOf(cur);
  var next = al[(k < 0 ? (d > 0 ? 0 : al.length - 1) : (k + d + al.length) % al.length)]; E.select(next); if (V3.follow && V3.follow.kind === 'jumper') V3.follow.i = next; updateHud();
}
function syncCamButtons() { var f = V3.follow ? V3.follow.kind : 'free'; [].forEach.call(tp.querySelectorAll('[data-cam]'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.cam === f)); }); }
tp.addEventListener('click', function (e) { var b = e.target.closest('[data-cam]'); if (b) setCam(b.dataset.cam); });
$('#c-prev').onclick = function () { stepJumper(-1); }; $('#c-next').onclick = function () { stepJumper(1); };

/* ---------- selected jumper readout ---------- */
function updateHud() {
  var h = $('#hud'), i = E.selected(), o = i >= 0 ? E.obj('diver', i) : null;
  if (!o) { h.hidden = true; return; }
  h.hidden = false;
  h.innerHTML = '<button class="ib x" aria-label="Clear selection">\u00d7</button><b>' + o.label + '</b><span style="color:var(--text2)">' + o.state + '</span><dl><dt>Altitude</dt><dd>' + Math.round(o.z) + ' m \u00b7 ' + Math.round(o.z * 3.28084) + ' ft</dd><dt>Vertical speed</dt><dd>' + Math.round(-o.vz) + ' m/s \u00b7 ' + Math.round(-o.vz * 3.6) + ' km/h</dd><dt>Horizontal speed</dt><dd>' + Math.round(o.vh * 3.6) + ' km/h</dd><dt>Canopy</dt><dd>' + (o.canopy > .02 ? Math.round(o.canopy * 100) + '% open' : 'in the container') + '</dd></dl>';
  h.querySelector('.x').onclick = function () { E.select(-1); if (V3.follow && V3.follow.kind === 'jumper') { V3.follow = null; V3.orb.tz = 0; syncCamButtons(); } updateHud(); };
}
setInterval(function () {
  var tt = E.time(), max = Math.max(260, Math.ceil(tt + 20)); line.max = String(max);
  if (!scrubbing) line.value = String(tt);
  $('#t-time').textContent = fmt(tt) + ' / ' + fmt(max);
  $('#t-play').textContent = E.isRunning() && !E.isPaused() ? '\u23F8' : '\u25B6';
  var sp = String(Math.round(E.speed())); if ($('#t-speed').value !== sp && document.activeElement !== $('#t-speed')) $('#t-speed').value = sp;
  updateHud(); syncCamButtons();
}, 250);

/* ---------- picking a jumper: click it in 2D or 3D ---------- */
S.lm.on('click', function (e) { if (!E.isRunning() || !S.ctl.is2D()) return; var i = E.pick2d(e.containerPoint.x, e.containerPoint.y); if (i >= 0) { E.select(i); updateHud(); } });
V3.onClick = function (e, c) {
  if (!V3.camObj || !E.count() || V3.inViewer && V3.inViewer()) return;
  var org = E.origin(), m = V3.llToM(org[0], org[1]), r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, n = E.count().divers, best = -1, bd = 24, v = new THREE.Vector3();
  for (var i = 0; i < n; i++) {
    var o = E.obj('diver', i); if (!o || !o.alive) continue;
    v.set(m[0] + o.x, o.z, -(m[1] + o.y)).project(V3.camObj); if (v.z > 1) continue;
    var sx = (v.x * .5 + .5) * r.width, sy = (-v.y * .5 + .5) * r.height, d = Math.hypot(sx - mx, sy - my); if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) { E.select(best); if (V3.follow && V3.follow.kind === 'jumper') V3.follow.i = best; updateHud(); }
};

/* ---------- Models section: look at the aircraft, a jumper in each pose, and the canopy ---------- */
function renderModels() {
  var h = '<h3 class="st">Aircraft</h3>' + E.models().map(function (a) { return '<button class="row" data-m="plane|' + a.key + '">' + a.name + '</button>'; }).join('');
  h += '<h3 class="st">Skydiver (modern gear)</h3>' + [['belly', 'Belly-to-earth'], ['dive', 'Head-down dive'], ['track', 'Tracking'], ['hang', 'Under canopy'], ['flare', 'Landing flare']].map(function (p) { return '<button class="row" data-m="diver|' + p[0] + '">' + p[1] + '</button>'; }).join('');
  h += '<h3 class="st">Canopy</h3><button class="row" data-m="canopy|">Ram-air canopy, seven cells</button>';
  h += '<p style="color:var(--text2);margin:12px 0">Full-face helmet, wing-style jumpsuit, back-mounted container and ram-air canopy with suspension lines. Drag to orbit, wheel to zoom.</p><button class="btn ghost" id="modback">Back to the jump</button>';
  $('#modbody').innerHTML = h;
}
$('#modbody').addEventListener('click', function (e) {
  if (e.target.id === 'modback') { V3.hideModel && V3.hideModel(); return; }
  var b = e.target.closest('[data-m]'); if (!b) return; if (!V3.showModel) { toast('The model viewer needs WebGL'); return; }
  ensure3D(); var p = b.dataset.m.split('|'); setTimeout(function () { V3.showModel(p[0], p[1]); }, 30);
});
renderModels();
if (!V3.gl) { /* no three.js: the viewer and lighting need it */ }

/* ---------- start ---------- */
S.setLayer(S.layerKey());
setTheme(theme); renderRail(); renderMap(); renderSettings(); onResize();
if (!(window.L && L.Map && L.Map.prototype.setBearing)) toast('Map rotation plugin did not load: the 2D map stays north-up');
})();

/* ===== Host three.js view: lit 3D scene exposed to the egg as an Earth3D-style overlay ===== */
(function () {
'use strict';
var S = SDV, V3 = S.V3, T = window.THREE, D = Math.PI / 180, $ = S.$;
if (!T) return;
var wrap = $('#mapwrap');
var cv = document.createElement('canvas'); cv.id = 'cgl'; cv.setAttribute('aria-label', '3D view');
cv.style.cssText = 'position:absolute;inset:0;display:none;width:100%;height:100%;touch-action:none';
wrap.insertBefore(cv, $('#tr'));
var R;
try { R = new T.WebGLRenderer({ canvas: cv, antialias: true, logarithmicDepthBuffer: true }); } catch (e) { return; }
R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping;
var scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .3, 400000), root = new T.Group(), vroot = new T.Group();
scene.add(root, vroot);
var hemi = new T.HemisphereLight(0xbcd4ff, 0x6b6a55, .55), sunL = new T.DirectionalLight(0xfff3e0, 1.05);
sunL.position.set(0, 1, 0); scene.add(hemi, sunL, sunL.target);

/* ---------- sky dome, stars, sun or moon disc ---------- */
var skyU = { top: { value: new T.Color('#3a78c2') }, hor: { value: new T.Color('#bcd7ee') } };
var sky = new T.Mesh(new T.SphereGeometry(180000, 24, 16), new T.ShaderMaterial({ uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;varying vec3 vP;void main(){float h=normalize(vP).y;vec3 c=mix(hor,top,pow(clamp(h,0.,1.),.45));gl_FragColor=vec4(c,1.);}' }));
sky.renderOrder = -2; scene.add(sky);
var starPos = new Float32Array(1600 * 3);
for (var i = 0; i < 1600; i++) { var a = Math.random() * 6.283, y = Math.random() * .96 + .04, r = Math.sqrt(1 - y * y); starPos[i * 3] = Math.cos(a) * r * 170000; starPos[i * 3 + 1] = y * 170000; starPos[i * 3 + 2] = Math.sin(a) * r * 170000; }
var sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(starPos, 3));
var stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); stars.renderOrder = -1; scene.add(stars);
var disc = new T.Mesh(new T.SphereGeometry(3800, 16, 12), new T.MeshBasicMaterial({ color: 0xfff1c9, fog: false })); scene.add(disc);

/* ---------- lighting modes ---------- */
var MODES = {
    day:   { top: '#3a78c2', hor: '#bcd7ee', el: 52, az: 150, sc: '#fff3e0', si: 1.05, hs: '#bcd4ff', hg: '#6b6a55', hi: .55, exp: 1.0, tint: 1.0, fog: .00003, stars: 0, k: 1, disc: '#fff1c9' },
    dusk:  { top: '#2b3f78', hor: '#f0a56b', el: 9, az: 250, sc: '#ffb27a', si: .9, hs: '#7f8fc0', hg: '#4d4438', hi: .42, exp: .95, tint: .72, fog: .000045, stars: .35, k: .7, disc: '#ffd8a0' },
    night: { top: '#04070f', hor: '#142238', el: 38, az: 200, sc: '#a9c1ff', si: .3, hs: '#2a3a66', hg: '#0b0d12', hi: .3, exp: 1.1, tint: .24, fog: .00004, stars: 1, k: .25, disc: '#dfe7ff' }
};
var lightMode = S.PF.light && MODES[S.PF.light] ? S.PF.light : 'day', sunV = { x: 0, y: 1, z: 0, k: 1 }, tint = 1;
function setLight(m) {
    if (!MODES[m]) return; lightMode = m; S.PF.light = m; S.savePF();
    var L = MODES[m], el = L.el * D, az = L.az * D, e = Math.sin(az) * Math.cos(el), n = Math.cos(az) * Math.cos(el), u = Math.sin(el);
    skyU.top.value.set(L.top); skyU.hor.value.set(L.hor); sunL.color.set(L.sc); sunL.intensity = L.si; hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hi;
    R.toneMappingExposure = L.exp; tint = L.tint; scene.fog = new T.FogExp2(new T.Color(L.hor), L.fog); stars.material.opacity = L.stars; disc.material.color.set(L.disc);
    sunV.x = e; sunV.y = u; sunV.z = -n; sunV.k = L.k; sunL.position.set(e * 1000, u * 1000, -n * 1000);
    gm.forEach(function (g) { g.mat.color.setScalar(tint); if (m === 'night') g.mat.color.setRGB(tint * .85, tint * .95, tint * 1.25); });
}

/* ---------- ground: satellite (or map) tiles painted into three mosaic canvases ---------- */
var LEV = [{ z: 12, n: 8, y: -.6 }, { z: 15, n: 8, y: -.3 }, { z: 18, n: 8, y: -.08 }];
var gm = LEV.map(function (L) {
    var c = document.createElement('canvas'); c.width = c.height = L.n * 256; var tex = new T.CanvasTexture(c); tex.anisotropy = 8;
    var mat = new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }); var mesh = new T.Mesh(new T.BufferGeometry(), mat); mesh.frustumCulled = false; scene.add(mesh);
    return { L: L, cv: c, ctx: c.getContext('2d'), tex: tex, mat: mat, mesh: mesh, x0: 0, y0: 0 };
});
var cache = new Map(), qq = [], busy = 0, texDirty = false, warned = false;
function tileXY(lat, lng, z) { var n = Math.pow(2, z); return [(lng + 180) / 360 * n, (1 - Math.log(Math.tan(lat * D) + 1 / Math.cos(lat * D)) / Math.PI) / 2 * n]; }
function lat2(yf, n) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * yf / n))) / D; }
function url(k, z, x, y) { return S.LAYERS[k].url.replace('{z}', z).replace('{y}', y).replace('{x}', x); }
function paint(g, z, tx, ty, img) { var L = g.L; if (L.z !== z) return; var px = (tx - g.x0) * 256, py = (ty - g.y0) * 256; if (px < 0 || py < 0 || px >= g.cv.width || py >= g.cv.height) return; g.ctx.drawImage(img, px, py); texDirty = true; }
function pump() {
    while (busy < 12 && qq.length) {
        var t = qq.shift(); busy++;
        (function (t) {
            var im = new Image(); im.crossOrigin = 'anonymous';
            im.onload = function () { busy--; t.img = im; t.ok = true; if (t.layer === S.layerKey()) gm.forEach(function (g) { paint(g, t.z, t.x, t.y, im); }); pump(); };
            im.onerror = function () { busy--; t.fail = true; if (!warned) { warned = true; S.toast('Some 3D ground imagery could not be loaded'); } pump(); };
            im.src = t.url;
        })(t);
    }
}
function wantTile(z, x, y) {
    var n = Math.pow(2, z); if (y < 0 || y >= n) return; var wx = ((x % n) + n) % n, key = S.layerKey() + '|' + z + '/' + wx + '/' + y, t = cache.get(key);
    if (t) { if (t.ok) gm.forEach(function (g) { paint(g, z, x, y, t.img); }); return; }
    t = { z: z, x: x, y: y, layer: S.layerKey(), url: url(S.layerKey(), z, wx, y), ok: false }; cache.set(key, t); qq.push(t);
    if (cache.size > 1200) { var it = cache.keys(); for (var i = 0; i < 200; i++) cache.delete(it.next().value); }
}
function rebuildGround() {
    qq.length = 0; var o = V3.origin;
    gm.forEach(function (g) {
        var L = g.L, n = Math.pow(2, L.z), xy = tileXY(o[0], o[1], L.z); g.x0 = Math.floor(xy[0]) - L.n / 2; g.y0 = Math.floor(xy[1]) - L.n / 2;
        g.ctx.fillStyle = '#56624a'; g.ctx.fillRect(0, 0, g.cv.width, g.cv.height); g.tex.needsUpdate = true;
        var G = 8, pos = [], uv = [], idx = [];
        for (var j = 0; j <= G; j++) for (var i = 0; i <= G; i++) {
            var xf = g.x0 + i / G * L.n, yf = g.y0 + j / G * L.n, lng = xf / n * 360 - 180, lat = lat2(yf, n), m = V3.llToM(lat, lng);
            pos.push(m[0], L.y, -m[1]); uv.push(i / G, 1 - j / G);
        }
        for (var jj = 0; jj < G; jj++) for (var ii = 0; ii < G; ii++) { var a = jj * (G + 1) + ii, b = a + 1, c = a + G + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
        var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
        g.mesh.geometry.dispose(); g.mesh.geometry = geo; g.mesh.renderOrder = -1;
    });
    gm.forEach(function (g) { for (var ty = g.y0; ty < g.y0 + g.L.n; ty++) for (var tx = g.x0; tx < g.x0 + g.L.n; tx++) wantTile(g.L.z, tx, ty); });
    pump();
}
V3.rebuildGround = rebuildGround;

/* ---------- scale grid ---------- */
var grid = new T.GridHelper(4000, 40, 0xffffff, 0xffffff); grid.material.transparent = true; grid.material.opacity = .22; grid.position.y = .4; grid.visible = false; scene.add(grid);
V3.setGrid = function (on) { grid.visible = !!on; S.PF.grid = !!on; S.savePF(); };
V3.gridOn = function () { return grid.visible; };
V3.setGrid(!!S.PF.grid);

/* ---------- camera from the orbit state, follow modes ---------- */
V3.follow = null;                                                   // { kind: 'plane'|'jumper', i }
V3.getFollowed = null;
var viewer = null;
function syncCam() {
    var o = V3.orb, b = o.bearing * D, p = o.pitch * D, sb = Math.sin(b), cb = Math.cos(b), sp = Math.sin(p), cp = Math.cos(p), tz = o.tz || 0;
    var px = o.tx - sb * sp * o.dist, py = o.ty - cb * sp * o.dist, pz = tz + cp * o.dist;
    if (pz < 1.5) pz = 1.5;
    cam.position.set(px, pz, -py); cam.up.set(0, 1, 0); cam.lookAt(o.tx, tz, -o.ty);
}
var lastFrameT = 0, afLast = null;
V3.autoFrame = false;
function ease(dt, rate) { return 1 - Math.exp(-dt * rate); }
function applyFollow() {
    var now = performance.now(), dt = Math.min(.1, Math.max(.001, (now - (lastFrameT || now - 16)) / 1000)); lastFrameT = now;
    var f = V3.follow, E = window.SkydiveEgg; if (!E || viewer) return;
    var org = E.origin(); if (!org) return;
    var m = V3.llToM(org[0], org[1]), o = V3.orb;
    if (f) {
        var ob = E.obj(f.kind, f.i); if (!ob) return; var k = ease(dt, 11);
        o.tx += (m[0] + ob.x - o.tx) * k; o.ty += (m[1] + ob.y - o.ty) * k; o.tz = (o.tz || 0) + (ob.z - (o.tz || 0)) * k; return;
    }
    if (!V3.autoFrame) { afLast = null; return; }
    // someone else moved the camera since we last wrote it (drag, wheel, sticks, cube): the user has taken over
    if (afLast && (Math.abs(o.tx - afLast.tx) > 1e-6 || Math.abs(o.ty - afLast.ty) > 1e-6 || Math.abs((o.tz || 0) - afLast.tz) > 1e-6 || Math.abs(o.dist - afLast.dist) > 1e-6 || Math.abs(o.bearing - afLast.bearing) > 1e-6 || Math.abs(o.pitch - afLast.pitch) > 1e-6)) { V3.autoFrame = false; afLast = null; return; }
    var c = E.count(); if (!c) return;
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0, i, ob2;
    function add(q) { if (!q) return; n++; if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; if (q.z < z0) z0 = q.z; if (q.z > z1) z1 = q.z; }
    for (i = 0; i < c.planes; i++) { ob2 = E.obj('plane', i); if (ob2 && ob2.alive && ob2.state === 'Jump run') add(ob2); }   // aircraft only count while on the run; after exit the frame follows the jumpers
    for (i = 0; i < c.divers; i++) { ob2 = E.obj('diver', i); if (ob2 && ob2.alive) add(ob2); }
    if (!n) return;
    var rad = Math.max(70, .5 * Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0) + (z1 - z0) * (z1 - z0))), want = rad * 2.7 + 60, k2 = ease(dt, 2.2);
    o.tx += (m[0] + (x0 + x1) / 2 - o.tx) * k2; o.ty += (m[1] + (y0 + y1) / 2 - o.ty) * k2; o.tz = (o.tz || 0) + ((z0 + z1) / 2 - (o.tz || 0)) * k2;
    o.dist *= Math.pow(want / o.dist, k2);
    afLast = { tx: o.tx, ty: o.ty, tz: o.tz || 0, dist: o.dist, bearing: o.bearing, pitch: o.pitch };
}
function resizeGL() {
    var W = Math.max(1, wrap.clientWidth), H = Math.max(1, wrap.clientHeight), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== V3.W || H !== V3.H || R.getPixelRatio() !== dpr) { V3.W = W; V3.H = H; R.setPixelRatio(dpr); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
}
var t0 = performance.now(), loadedKey = '';
V3.gl = function () {
    if (!V3.on) return;
    resizeGL(); applyFollow();
    var key = S.layerKey() + '|' + V3.origin.join(','); if (key !== loadedKey) { loadedKey = key; rebuildGround(); }
    syncCam();
    sky.position.copy(cam.position); stars.position.copy(cam.position); disc.position.set(cam.position.x + sunV.x * 120000, cam.position.y + sunV.y * 120000, cam.position.z + sunV.z * 120000);
    disc.visible = sunV.y > -.02;
    if (texDirty) { texDirty = false; gm.forEach(function (g) { g.tex.needsUpdate = true; }); }
    var tt = (performance.now() - t0) / 1000; if (viewer) viewer.p.update(tt);
    R.render(scene, cam);
};

/* ---------- 2D auto-frame: keep the whole action on screen at a readable zoom ---------- */
V3.autoFrame2D = false;
(function () {
    var af2 = null, t2 = 0;
    function loop() {
        requestAnimationFrame(loop);
        var now = performance.now(), dt = Math.min(.1, Math.max(.001, (now - (t2 || now - 16)) / 1000)); t2 = now;
        if (V3.on || !V3.autoFrame2D) { af2 = null; return; }
        var E = window.SkydiveEgg, lm = S.lm, org = E && E.origin(), c = E && E.count(); if (!org || !c) return;
        var ce = lm.getCenter(), z = lm.getZoom(), br = lm.getBearing ? lm.getBearing() : 0;
        if (af2 && (Math.abs(ce.lat - af2.lat) > 3e-6 || Math.abs(ce.lng - af2.lng) > 3e-6 || Math.abs(z - af2.z) > .07 || Math.abs(br - af2.b) > .01)) { V3.autoFrame2D = false; af2 = null; return; }
        var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0, par = 0, i, q;
        function add(o) { if (!o) return; n++; par += Math.min(70, o.z * .014);   // the egg draws sprites that many px above their ground point (altitude parallax)
            if (o.x < x0) x0 = o.x; if (o.x > x1) x1 = o.x; if (o.y < y0) y0 = o.y; if (o.y > y1) y1 = o.y; }
        for (i = 0; i < c.planes; i++) { q = E.obj('plane', i); if (q && q.alive && q.state === 'Jump run') add(q); }
        for (i = 0; i < c.divers; i++) { q = E.obj('diver', i); if (q && q.alive) add(q); }
        if (!n) return;
        var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rad = Math.max(25, .5 * Math.hypot(x1 - x0, y1 - y0));
        var lat = org[0] + cy / 111320, lng = org[1] + cx / (111320 * Math.cos(org[0] * D));
        var sz = lm.getSize(), rpx = .40 * Math.min(sz.x, sz.y), mpp = rad / Math.max(40, rpx);
        var zw = Math.max(14, Math.min(19.5, Math.log(156543.03392 * Math.cos(lat * D) / mpp) / Math.LN2)), k = 1 - Math.exp(-dt * 2.5);
        var p0 = lm.latLngToContainerPoint([lat, lng]), tg = lm.containerPointToLatLng(L.point(p0.x, p0.y - par / n));   // centre on where the sprites are drawn, not on their ground points
        lm.setView([ce.lat + (tg.lat - ce.lat) * k, ce.lng + (tg.lng - ce.lng) * k], z + (zw - z) * k, { animate: false });
        var c2 = lm.getCenter(); af2 = { lat: c2.lat, lng: c2.lng, z: lm.getZoom(), b: lm.getBearing ? lm.getBearing() : 0 };
    }
    requestAnimationFrame(loop);
})();
V3.setVisible = function (on) { cv.style.display = on ? 'block' : 'none'; };
V3.bind(cv);

/* ---------- Earth3D-style overlay for the egg ---------- */
var overlay = {
    lit: true, sun: sunV, ready: function () { return V3.on; },
    add: function (g) { root.add(g.group); }, remove: function (g) { root.remove(g.group); }, invalidate: function () { },
    llToWorld: function (la, ln) { var m = V3.llToM(la, ln); return { x: m[0], y: 0, z: -m[1] }; },
    view: function () { return { camera: cam, FOV: cam.fov, viewH: V3.H || 700 }; }
};
window.Earth3D = { overlay: overlay, mode: function () { return V3.on ? 'free' : '2d'; }, cam: cam };
window.AE_EGG_HOST.targetLL = V3.targetLL;

/* ---------- model viewer ---------- */
V3.showModel = function (kind, key) {
    var E = window.SkydiveEgg; if (!E) return;
    V3.hideModel(true);
    var p = E.preview3d(kind, key, true); if (!p) return;
    vroot.add(p.group); root.visible = false; var big = kind === 'plane' ? (p.model && p.model.len || 15) : kind === 'canopy' ? 9 : 2;
    p.group.position.set(0, kind === 'plane' ? 20 : 14, 0);
    viewer = { p: p, saved: { tx: V3.orb.tx, ty: V3.orb.ty, tz: V3.orb.tz || 0, dist: V3.orb.dist, pitch: V3.orb.pitch, bearing: V3.orb.bearing }, follow: V3.follow };
    V3.follow = null; var o = V3.orb; o.tx = 0; o.ty = 0; o.tz = p.group.position.y + (kind === 'canopy' ? 3.5 : 0); o.dist = big * (kind === 'plane' ? 2.4 : kind === 'canopy' ? 2.6 : 2.8); o.pitch = 68; o.bearing = 35; V3.touch();
};
V3.hideModel = function (keep) {
    if (!viewer) return; vroot.remove(viewer.p.group); viewer.p.dispose();
    if (!keep) { var o = V3.orb, s = viewer.saved; o.tx = s.tx; o.ty = s.ty; o.tz = s.tz; o.dist = s.dist; o.pitch = s.pitch; o.bearing = s.bearing; V3.follow = viewer.follow; root.visible = true; }
    viewer = null;
};
V3.inViewer = function () { return !!viewer; };
setLight(lightMode);
S.setLight = setLight; S.lightMode = function () { return lightMode; };
V3.camObj = cam;
})();

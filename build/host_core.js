/* ===== Host core: 2D Leaflet map, canvas 3D view (leaflet-3d-model-overlay approach), host object for the egg ===== */
var SDV = (function () {
    'use strict';
    var D = Math.PI / 180;
    var $ = function (s) { return document.querySelector(s); };
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
    var PF = {}; try { PF = JSON.parse(ls('sdv_prefs') || '{}') || {}; } catch (e) { PF = {}; }
    function savePF() { ls('sdv_prefs', JSON.stringify(PF)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    /* ---------- base maps: Esri World Imagery (satellite) is the default ---------- */
    var LAYERS = {
        sat: { name: 'Satellite (Esri World Imagery)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 19, attr: 'Tiles \u00a9 Esri \u2014 Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community' },
        topo: { name: 'Topographic (Esri)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', max: 19, attr: 'Tiles \u00a9 Esri \u2014 Esri, HERE, Garmin, FAO, NOAA, USGS' },
        osm: { name: 'Streets (OpenStreetMap)', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, attr: '\u00a9 OpenStreetMap contributors' }
    };
    var LABELS_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
    var layerKey = LAYERS[PF.layer] ? PF.layer : 'sat';

    /* ---------- 2D map (Leaflet + leaflet-rotate when it loaded) ---------- */
    var lm = L.map('map2d', { zoomControl: false, attributionControl: false, zoomSnap: .05, minZoom: 2, maxZoom: 20, rotate: true, bearing: 0, touchRotate: true, shiftKeyRotate: true, rotateControl: false });
    var START = [-42.8821, 147.3272];
    lm.setView(START, 14);
    var baseL = null, labelL = null;
    function setLayer(k) {
        if (!LAYERS[k]) return; layerKey = k; PF.layer = k; savePF();
        if (baseL) lm.removeLayer(baseL);
        baseL = L.tileLayer(LAYERS[k].url, { maxNativeZoom: LAYERS[k].max, maxZoom: 20 }).addTo(lm);
        baseL.bringToBack();
        $('#attr').textContent = LAYERS[k].attr;
        V3.tiles.clear(); V3.queue.length = 0; V3.touch();
        setLabels(PF.labels !== undefined ? PF.labels : k === 'sat');
    }
    function setLabels(on) {
        PF.labels = !!on; savePF();
        if (labelL) { lm.removeLayer(labelL); labelL = null; }
        if (on) labelL = L.tileLayer(LAYERS[layerKey].url === LAYERS.osm.url ? LABELS_URL : LABELS_URL, { maxNativeZoom: 19, maxZoom: 20, opacity: .95 }).addTo(lm);
    }

    /* ---------- canvas 3D view ----------
       Orbit camera (target, bearing, pitch from vertical, distance, fov 50). Ground = the active map's tiles drawn on a canvas
       as affine-textured triangles (no CSS transform of the Leaflet map), sky and haze behind. World units: metres, x east, y north, z up,
       relative to V3.origin. The egg draws its aircraft and people on top through frame(). */
    var V3 = {
        on: false, dirty: true, composed: false, orb: { tx: 0, ty: 0, tz: 0, bearing: 0, pitch: 55, dist: 2500 }, fov: 50, origin: [START[0], START[1]],
        canvas: $('#c3d'), tiles: new Map(), queue: [], active: 0, W: 1, H: 1, eggAt: 0, cam: { out: [0, 0, 0] }, maxZoom: 19
    };
    V3.ctx = V3.canvas.getContext('2d');
    V3.g = document.createElement('canvas'); V3.gctx = V3.g.getContext('2d');
    V3.touch = function () { V3.dirty = true; };
    V3.llToM = function (lat, lng) { return [(lng - V3.origin[1]) * 111320 * Math.cos(V3.origin[0] * D), (lat - V3.origin[0]) * 111320]; };
    V3.mToLL = function (e, n) { return [V3.origin[0] + n / 111320, V3.origin[1] + e / (111320 * Math.cos(V3.origin[0] * D))]; };
    V3.targetLL = function () { return V3.mToLL(V3.orb.tx, V3.orb.ty); };
    function isDark() { var t = document.documentElement.getAttribute('data-theme'); return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme:dark)').matches); }

    function setupCam() {
        var o = V3.orb, b = o.bearing * D, p = o.pitch * D, sb = Math.sin(b), cb = Math.cos(b), sp = Math.sin(p), cp = Math.cos(p), c = V3.cam;
        c.f = [sb * sp, cb * sp, -cp]; c.r = [cb, -sb, 0]; c.u = [sb * cp, cb * cp, sp];
        c.pos = [o.tx - c.f[0] * o.dist, o.ty - c.f[1] * o.dist, (o.tz || 0) + cp * o.dist];
        c.W = V3.W; c.H = V3.H; c.F = (V3.H / 2) / Math.tan(V3.fov * D / 2); c.near = Math.max(1, o.dist * .002);
        c.project = function (e, n, u, out) {
            var dx = e - c.pos[0], dy = n - c.pos[1], dz = u - c.pos[2], zc = dx * c.f[0] + dy * c.f[1] + dz * c.f[2];
            if (zc < c.near) return false;
            out[0] = c.W / 2 + c.F * (dx * c.r[0] + dy * c.r[1]) / zc; out[1] = c.H / 2 - c.F * (dx * c.u[0] + dy * c.u[1] + dz * c.u[2]) / zc; out[2] = zc; return true;
        };
    }
    function resize3() {
        var w = $('#mapwrap'), W = Math.max(1, w.clientWidth), H = Math.max(1, w.clientHeight), dpr = Math.min(2, window.devicePixelRatio || 1), c = V3.canvas;
        if (W !== V3.W || H !== V3.H || c.width !== (W * dpr | 0)) { V3.W = W; V3.H = H; c.width = W * dpr | 0; c.height = H * dpr | 0; V3.dirty = true; }
        V3.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function pump() {
        while (V3.active < 14 && V3.queue.length) {
            var t = V3.queue.shift(); V3.active++;
            (function (t) {
                t.img.onload = function () { t.ok = true; V3.active--; V3.dirty = true; pump(); };
                t.img.onerror = function () { t.fail = true; V3.active--; pump(); };
                t.img.src = t.url;
            })(t);
        }
    }
    function getTile(z, x, y) {
        var n = Math.pow(2, z); if (y < 0 || y >= n) return null; x = ((x % n) + n) % n;
        var key = layerKey + '|' + z + '/' + x + '/' + y, t = V3.tiles.get(key);
        if (t) return t.ok ? t.img : null;
        t = { img: new Image(), ok: false, fail: false, url: LAYERS[layerKey].url.replace('{z}', z).replace('{y}', y).replace('{x}', x) };
        V3.tiles.set(key, t); V3.queue.push(t); pump();
        if (V3.tiles.size > 700) { var it = V3.tiles.keys(), k; for (var i = 0; i < 150; i++) { k = it.next().value; V3.tiles.delete(k); } }
        return null;
    }
    function texTri(c, img, A, B, C) {                              // A,B,C = [sx, sy, u, v]
        var cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3, P = [A, B, C], q = [];
        for (var i = 0; i < 3; i++) { var dx = P[i][0] - cx, dy = P[i][1] - cy, l = Math.hypot(dx, dy) || 1; q.push([P[i][0] + dx / l * .7, P[i][1] + dy / l * .7]); }
        var u0 = A[2], v0 = A[3], u1 = B[2], v1 = B[3], u2 = C[2], v2 = C[3], det = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
        if (Math.abs(det) < 1e-9) return;
        var x0 = A[0], y0 = A[1], x1 = B[0], y1 = B[1], x2 = C[0], y2 = C[1];
        var a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / det, cc = (u0 * (x1 - x2) + u1 * (x2 - x0) + u2 * (x0 - x1)) / det, e = (u0 * (v1 * x2 - v2 * x1) + u1 * (v2 * x0 - v0 * x2) + u2 * (v0 * x1 - v1 * x0)) / det;
        var b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / det, d = (u0 * (y1 - y2) + u1 * (y2 - y0) + u2 * (y0 - y1)) / det, f = (u0 * (v1 * y2 - v2 * y1) + u1 * (v2 * y0 - v0 * y2) + u2 * (v0 * y1 - v1 * y0)) / det;
        c.save(); c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(q[1][0], q[1][1]); c.lineTo(q[2][0], q[2][1]); c.closePath(); c.clip();
        c.transform(a, b, cc, d, e, f); c.drawImage(img, 0, 0); c.restore();
    }
    function clipTri(c, img, cam, A, B, C) {                        // vertices [xc, yc, zc, u, v] in camera space; clip against the near plane
        var pts = [A, B, C], out = [], near = cam.near;
        for (var i = 0; i < 3; i++) {
            var P = pts[i], Q = pts[(i + 1) % 3], pin = P[2] >= near, qin = Q[2] >= near;
            if (pin) out.push(P);
            if (pin !== qin) { var t = (near - P[2]) / (Q[2] - P[2]); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t, near, P[3] + (Q[3] - P[3]) * t, P[4] + (Q[4] - P[4]) * t]); }
        }
        if (out.length < 3) return;
        var s = out.map(function (p) { return [cam.W / 2 + cam.F * p[0] / p[2], cam.H / 2 - cam.F * p[1] / p[2], p[3], p[4]]; });
        var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
        s.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
        if (maxx < -20 || minx > cam.W + 20 || maxy < -20 || miny > cam.H + 20) return;
        for (var k = 1; k < s.length - 1; k++) texTri(c, img, s[0], s[k], s[k + 1]);
    }
    function drawTile(c, cam, z, tx, ty, img, m) {
        var n = Math.pow(2, z), lat0 = V3.origin[0], lng0 = V3.origin[1], MX = 111320 * Math.cos(lat0 * D), MY = 111320, vt = [], i, j;
        for (j = 0; j <= m; j++) for (i = 0; i <= m; i++) {
            var xf = tx + i / m, yf = ty + j / m, lng = xf / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * yf / n))) / D;
            var dx = (lng - lng0) * MX - cam.pos[0], dy = (lat - lat0) * MY - cam.pos[1], dz = -cam.pos[2];
            vt.push([dx * cam.r[0] + dy * cam.r[1], dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2], dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2], i / m * 256, j / m * 256]);
        }
        for (j = 0; j < m; j++) for (i = 0; i < m; i++) {
            var a = vt[j * (m + 1) + i], b = vt[j * (m + 1) + i + 1], cc = vt[(j + 1) * (m + 1) + i + 1], d = vt[(j + 1) * (m + 1) + i];
            clipTri(c, img, cam, a, b, cc); clipTri(c, img, cam, a, cc, d);
        }
    }
    function drawTiles(c, cam) {
        var ll = V3.mToLL(V3.orb.tx, V3.orb.ty), d = Math.max(5, V3.orb.dist);
        var zf = clamp(Math.round(Math.log(40075016.686 * Math.cos(ll[0] * D) * cam.F / (256 * d)) / Math.LN2), 2, LAYERS[layerKey].max);
        var levels = [Math.max(2, zf - 4), Math.max(2, zf - 2), zf].filter(function (v, i, a) { return a.indexOf(v) === i; });
        levels.forEach(function (z) {
            var n = Math.pow(2, z), xf = (ll[1] + 180) / 360 * n, yf = (1 - Math.log(Math.tan(ll[0] * D) + 1 / Math.cos(ll[0] * D)) / Math.PI) / 2 * n, R = z === zf ? 3 : 2, m = z === zf ? 3 : z === zf - 2 ? 2 : 1;
            for (var ty = Math.floor(yf) - R; ty <= Math.floor(yf) + R; ty++) for (var tx = Math.floor(xf) - R; tx <= Math.floor(xf) + R; tx++) {
                var img = getTile(z, tx, ty); if (img) drawTile(c, cam, z, tx, ty, img, m);
            }
        });
    }
    function renderGround() {
        var W = V3.W, H = V3.H, gs = .6, g = V3.g, c = V3.gctx;
        if (g.width !== (W * gs | 0) || g.height !== (H * gs | 0)) { g.width = W * gs | 0; g.height = H * gs | 0; }
        c.setTransform(gs, 0, 0, gs, 0, 0); c.clearRect(0, 0, W, H);
        setupCam(); var cam = V3.cam, dark = isDark();
        var alpha = Math.asin(clamp(Math.cos(V3.orb.pitch * D), 0, 1)), yh = H / 2 - cam.F * Math.tan(alpha);
        if (yh > 0) {
            var gr = c.createLinearGradient(0, 0, 0, Math.min(H, yh)); gr.addColorStop(0, dark ? '#16233a' : '#4f86c6'); gr.addColorStop(1, dark ? '#3a4d6b' : '#cfe3f3');
            c.fillStyle = gr; c.fillRect(0, 0, W, Math.min(H, yh) + 1);
        }
        c.fillStyle = dark ? '#2a3326' : '#76836a'; c.fillRect(0, Math.max(0, yh), W, H - Math.max(0, yh));
        drawTiles(c, cam);
        if (yh > -H * .2 && yh < H) {
            var hy = Math.max(0, yh), hz = dark ? '58,77,107' : '207,227,243', g2 = c.createLinearGradient(0, hy - H * .04, 0, hy + H * .16);
            g2.addColorStop(0, 'rgba(' + hz + ',0)'); g2.addColorStop(.25, 'rgba(' + hz + ',.75)'); g2.addColorStop(1, 'rgba(' + hz + ',0)');
            c.fillStyle = g2; c.fillRect(0, Math.max(0, hy - H * .04), W, H * .2);
        }
    }
    /* the egg calls frame(fn) every frame while running; the host calls frame(null) otherwise */
    V3.frame = function (fn) {
        if (!V3.on) return;
        if (fn) V3.eggAt = performance.now();
        resize3(); setupCam();
        if (V3.dirty) { renderGround(); V3.dirty = false; V3.composed = false; }
        if (!fn && V3.composed) return;
        var c = V3.ctx; c.clearRect(0, 0, V3.W, V3.H); c.drawImage(V3.g, 0, 0, V3.W, V3.H);
        if (fn) fn(c, V3.cam);
        V3.composed = !fn;
    };
    V3.invalidate = function () { V3.dirty = true; };

    /* ---------- mouse and touch on the 3D canvas: drag orbit, right or shift drag pan, wheel and pinch zoom ---------- */
    V3.bind = function (c) {
        var ptrs = new Map(), down = null;
        c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        c.addEventListener('pointerdown', function (e) { c.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY, moved: false }; });
        c.addEventListener('pointermove', function (e) {
            var p = ptrs.get(e.pointerId); if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y, o = V3.orb;
            if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) down.moved = true;
            if (ptrs.size === 2) {
                var ids = Array.from(ptrs.keys()), q = ptrs.get(ids[0] === e.pointerId ? ids[1] : ids[0]), d0 = Math.hypot(p.x - q.x, p.y - q.y), d1 = Math.hypot(e.clientX - q.x, e.clientY - q.y);
                if (d0 > 0 && d1 > 0) o.dist = clamp(o.dist * d0 / d1, 3, 250000);
            } else if (e.shiftKey || (e.buttons & 2)) {
                var b = o.bearing * D, s = o.dist * .933 / V3.H, rx = Math.cos(b), ry = -Math.sin(b), fx = Math.sin(b), fy = Math.cos(b);
                o.tx -= (rx * dx - fx * dy) * s; o.ty -= (ry * dx - fy * dy) * s; V3.follow = null;
            } else { o.bearing += dx * .4; o.pitch = clamp(o.pitch - dy * .3, 2.9, 87.1); }
            p.x = e.clientX; p.y = e.clientY; V3.touch(); SDV.cubeSync && SDV.cubeSync();
        });
        var up = function (e) { var wasClick = down && !down.moved && ptrs.size === 1; ptrs.delete(e.pointerId); if (wasClick && V3.onClick) V3.onClick(e, c); if (!ptrs.size) down = null; };
        c.addEventListener('pointerup', up); c.addEventListener('pointercancel', function (e) { ptrs.delete(e.pointerId); });
        c.addEventListener('wheel', function (e) { e.preventDefault(); V3.orb.dist = clamp(V3.orb.dist * Math.exp(e.deltaY * .0015), 3, 250000); V3.touch(); }, { passive: false });
    };
    V3.bind(V3.canvas);
    V3.setVisible = function (on) { V3.canvas.style.display = on ? 'block' : 'none'; };

    /* ---------- host object the egg talks to ---------- */
    function toast(msg, act, fn) {
        var t = $('#toast'); t.innerHTML = '<span></span>' + (act ? '<button>' + act + '</button>' : ''); t.firstChild.textContent = msg; t.classList.add('on');
        if (act) t.querySelector('button').onclick = function () { t.classList.remove('on'); fn(); };
        clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, act ? 6500 : 2600);
    }
    var tween = null;
    function goTo(ll, o) {
        o = o || {};
        if (!V3.on) { lm.setView(ll, o.zoom || 15, { animate: false }); if (o.frame) V3.autoFrame2D = true; return Promise.resolve(); }
        return new Promise(function (res) {
            var m = V3.llToM(ll[0], ll[1]);
            if (Math.hypot(m[0], m[1]) > 30000) { V3.origin = [ll[0], ll[1]]; V3.orb.tx = 0; V3.orb.ty = 0; V3.tiles.clear(); m = [0, 0]; }
            var s = { tx: V3.orb.tx, ty: V3.orb.ty, d: V3.orb.dist, p: V3.orb.pitch }, t0 = performance.now(), id = tween = {};
            (function step(now) {
                if (tween !== id) return res();
                var k = Math.min(1, (now - t0) / 700), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, ob = V3.orb;
                ob.tx = s.tx + (m[0] - s.tx) * e; ob.ty = s.ty + (m[1] - s.ty) * e; ob.dist = s.d * Math.pow((o.range || 2500) / s.d, e); ob.pitch = s.p + ((o.pitch || 60) - s.p) * e;
                V3.touch(); if (k < 1) requestAnimationFrame(step); else { if (o.frame) V3.autoFrame = true; res(); }
            })(performance.now());
        });
    }
    window.AE_EGG_HOST = {
        map: lm, mapAreaEl: $('#mapwrap'), panelDocked: true, goTo: goTo, showToast: toast, closeEditorPanel: function () { }, syncDock: function () { },
        view3d: { active: function () { return V3.on && !V3.gl; }, targetLL: V3.targetLL, llToM: V3.llToM, frame: V3.frame, invalidate: V3.invalidate }
    };
    return { $: $, ls: ls, PF: PF, savePF: savePF, lm: lm, V3: V3, LAYERS: LAYERS, setLayer: setLayer, setLabels: setLabels, layerKey: function () { return layerKey; }, toast: toast, goTo: goTo, isDark: isDark, clamp: clamp, D: D, resize3: resize3 };
})();

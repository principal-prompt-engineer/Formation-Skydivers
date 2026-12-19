/* =====================================================================================================
   skydive-egg/skydive-egg.js  -  Andrew's Earth easter egg: FORMATION SKYDIVERS
   Aircraft fly a jump run, teams exit, build a formation in freefall, break off, open canopies and land.
   Loaded only when launched (after skydive-models.js). Needs window.AE_EGG_HOST. Settings: localStorage "ae.skydive.*".
   Animation only: no real jump planning, no operational parameters.

   Layout of this file
     1 constants and settings      4 simulation (typed arrays, fixed step)   7 sound (WebAudio, synthesised)
     2 panel (hidden until open)   5 2D renderer (canvas over the map)        8 launch / stop / API
     3 models and formations       6 free-3D renderer (Earth3D overlay)
   ===================================================================================================== */
(function () {
    'use strict';
    const AEH = window.AE_EGG_HOST;
    if (!AEH) return;
    const SM = window.SkydiveModels || null;                      // missing file: simple fallback shapes
    const map = AEH.map;
    const D2R = Math.PI / 180, TAU = Math.PI * 2;
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const KEY = 'ae.skydive.';
    const get = (k, d) => { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
    const put = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* storage blocked: keep going */ } };
    const E3 = () => { const E = window.Earth3D; return E && E.overlay && E.overlay.ready && E.overlay.ready() && E.mode && E.mode() === 'free' && window.THREE && E.cam ? E : null; };

    const V3 = () => (AEH.view3d && AEH.view3d.active && AEH.view3d.active()) ? AEH.view3d : null;   // host-owned canvas 3D camera (standalone page)
    const kindNow = () => E3() ? 'three' : V3() ? 'canvas3d' : 'canvas2d';

    /* ================= 1. constants ================= */
    const VIEW = { zoom: 15, range: 2500, pitch: 60 };            // launch view (spec suggests 14 / 3500; tighter so a formation is readable)
    const EXIT_ALT = 4000, BREAK_ALT = 1300, VT_BELLY = 55, TAU_V = 5.5, VC = 7.5, CANOPY_AIR = 11.5;
    const TR_BREAK = (EXIT_ALT - BREAK_ALT) / VT_BELLY + TAU_V;   // seconds after the mean exit when the formation breaks off (about 54.6)
    const TR_HOLD = 36, TR_ROT0 = 30, ROT = 0.07;                 // formation phase label starts, spin starts (s), spin rate (rad/s)
    const Z_ENTRY = 430, H = 1 / 60, MAXSTEPS = 16;
    const ST = { WAIT: 0, EXIT: 1, FREE: 2, HOLD: 3, BREAK: 4, OPEN: 5, CANOPY: 6, LAND: 7, DONE: 8 };
    const PAL = (SM && SM.palette) || ['#e63946', '#f4a261', '#2a9d8f', '#3d5a80', '#e9c46a', '#8338ec', '#06d6a0', '#118ab2'];
    const SUN = (() => { const v = [-.35, .25, .9], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();

    /* ================= 3. models and formations (with fallbacks) ================= */
    function fallbackPlane(len, span) {
        const h = len / 2, b = span / 2, col = [.92, .93, .95], polys = [];
        const flat = (pts) => { polys.push({ p: pts, n: [0, 0, 1], c: col }); polys.push({ p: pts.slice().reverse(), n: [0, 0, -1], c: [.7, .72, .76] }); };
        flat([[h, 0, 0], [h * .3, -.7, 0], [-h, -.3, 0], [-h, .3, 0], [h * .3, .7, 0]]);
        flat([[h * .1, 0, .1], [-h * .25, -b, .1], [-h * .45, -b, .1], [-h * .3, 0, .1], [-h * .45, b, .1], [-h * .25, b, .1]].slice(0, 3).concat([[-h * .45, b, .1], [-h * .25, b, .1]]));
        return { name: 'fallback', len: len, span: span, polys: polys };
    }
    const FALLBACK_INFO = [
        { key: 'caravan', name: 'Single turboprop', speed: 45, cap: 16, len: 11.5, span: 15.9 },
        { key: 'twinotter', name: 'Twin turboprop', speed: 40, cap: 22, len: 15.8, span: 19.8 },
        { key: 'porter', name: 'STOL single', speed: 40, cap: 10, len: 10.9, span: 15.1 },
        { key: 'large', name: 'Large jump plane', speed: 55, cap: 100, len: 29.8, span: 40.4 }
    ];
    const AIRINFO = (SM && SM.aircraftInfo) || FALLBACK_INFO;
    function planeModel(key) {
        if (SM && SM.aircraft && SM.aircraft[key]) return SM.aircraft[key];
        const i = FALLBACK_INFO.find((a) => a.key === key) || FALLBACK_INFO[1];
        return fallbackPlane(i.len, i.span);
    }
    const FORMS = (SM && SM.formations) || [{
        key: 'star', name: 'Star', minN: 4, maxN: 16,
        make: (n) => { const r = Math.max(2.1, n * 1.9 / TAU), a = []; for (let i = 0; i < n; i++) a.push({ x: r * Math.cos(TAU * i / n), y: r * Math.sin(TAU * i / n), phase: 0 }); return a; }
    }];
    const PLANE_COLOURS = { fallback: 1 };
    void PLANE_COLOURS;

    /* ================= 2. panel (built hidden; the hub adds the footer) ================= */
    const settings = {
        dz: get('dz', 'here'), landR: get('landR', 150), aircraft: get('aircraft', 'twinotter'), planes: get('planes', 1),
        formation: get('formation', 'star'), crowd: get('crowd', 16), skill: get('skill', 50), spread: get('spread', 2),
        size: get('size', 10), speed: get('speed', 3), wind: get('wind', 3), windDir: get('windDir', 270),
        colours: get('colours', 'mixed'), text: get('text', false), sound: get('sound', false), seed: get('seed', 1)
    };
    const rngField = (id, label, min, max, step) => '<div class="editor-field"><label for="sd-' + id + '">' + label + '</label><div class="editor-value-row"><input type="range" id="sd-' + id + '" min="' + min + '" max="' + max + '" step="' + step + '"><span class="val" id="sd-' + id + '-val"></span></div></div>';
    const selField = (id, label, opts) => '<div class="editor-field"><label for="sd-' + id + '">' + label + '</label><select id="sd-' + id + '">' + opts.map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select></div>';
    const togField = (id, label) => '<div class="toggle-row"><span>' + label + '</span><label class="toggle-switch"><input type="checkbox" id="sd-' + id + '"><span></span></label></div>';

    const panel = document.createElement('div');
    panel.className = 'editor-panel egg-slot sd-panel'; panel.id = 'skydive-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Formation Skydivers');
    panel.innerHTML = '<div class="editor-panel-header"><div class="editor-panel-title">Formation Skydivers<small>Easter egg \u00b7 Alt+Shift+K to close</small></div>'
        + '<button type="button" class="editor-panel-close" aria-label="Close (Esc)" title="Close (Esc)"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="editor-body">'
        + '<p class="editor-hint">Aircraft drop a team of skydivers who build a formation, then land. An animation only: sizes and spacing are exaggerated so it reads on a map.</p>'
        + selField('dz', 'Drop zone', [['here', 'Here (map centre)'], ['pick', 'Pick on map']])
        + rngField('landR', 'Landing area radius', 60, 400, 10)
        + selField('aircraft', 'Aircraft', AIRINFO.map((a) => [a.key, a.name]))
        + rngField('planes', 'Planes', 1, 4, 1)
        + selField('formation', 'Formation', FORMS.map((f) => [f.key, f.name]))
        + rngField('crowd', 'Crowd (divers)', 4, 200, 1)
        + rngField('skill', 'Skill spread', 0, 100, 5)
        + rngField('spread', 'Formation scale (visual)', 1, 8, 0.5)
        + rngField('size', 'Size on screen', 6, 30, 1)
        + rngField('speed', 'Time scale', 1, 8, 0.5)
        + rngField('wind', 'Wind speed', 0, 15, 1)
        + rngField('windDir', 'Wind from (degrees)', 0, 359, 5)
        + selField('colours', 'Canopy colours', [['mixed', 'Mixed'], ['single', 'Single']])
        + togField('text', 'Text and data') + togField('sound', 'Sound')
        + '<button type="button" class="btn btn-secondary" id="sd-reroll" title="New random skills and colours">Re-roll</button>'
        + '<div class="editor-hint" id="sd-status" role="status"></div></div>';
    (AEH.mapAreaEl || document.body).appendChild(panel);
    const $ = (id) => panel.querySelector('#sd-' + id);
    const statEl = $('status');
    const status = (s) => { statEl.textContent = s; };
    const FMT = { landR: (v) => v + ' m', planes: (v) => v, crowd: (v) => v, skill: (v) => v + '%', spread: (v) => v + '\u00d7', size: (v) => v + ' px', speed: (v) => v + '\u00d7', wind: (v) => v + ' m/s', windDir: (v) => v + '\u00b0' };
    function capNow() { const a = AIRINFO.find((x) => x.key === settings.aircraft) || AIRINFO[1]; return Math.min(200, a.cap * settings.planes); }
    function syncCrowdMax() {
        const cap = capNow(), el = $('crowd');
        el.max = String(cap); if (settings.crowd > cap) { settings.crowd = cap; put('crowd', cap); }
        el.value = settings.crowd; $('crowd-val').textContent = settings.crowd + (cap < 200 ? ' (max ' + cap + ' here)' : '');
    }
    ['landR', 'planes', 'crowd', 'skill', 'spread', 'size', 'speed', 'wind', 'windDir'].forEach((k) => {
        const el = $(k); el.value = settings[k]; $(k + '-val').textContent = FMT[k](settings[k]);
        el.addEventListener('input', () => {
            settings[k] = +el.value; $(k + '-val').textContent = FMT[k](settings[k]); put(k, settings[k]);
            if (k === 'planes') syncCrowdMax();
            if (k === 'wind' || k === 'windDir') status('Wind changes apply from the next launch');
        });
    });
    ['dz', 'aircraft', 'formation', 'colours'].forEach((k) => {
        const el = $(k); el.value = settings[k]; if (el.value !== String(settings[k])) { el.selectedIndex = 0; settings[k] = el.value; }
        el.addEventListener('change', () => {
            settings[k] = el.value; put(k, el.value);
            if (k === 'aircraft') syncCrowdMax();
            if (k === 'dz') setPick(el.value === 'pick' && isOpen());
            if (k === 'colours' && scene) recolour(scene);
        });
    });
    $('text').checked = !!settings.text; $('sound').checked = !!settings.sound;
    $('text').addEventListener('change', () => { settings.text = $('text').checked; put('text', settings.text); });
    $('sound').addEventListener('change', () => { settings.sound = $('sound').checked; put('sound', settings.sound); if (running) { settings.sound ? snd.start() : snd.stop(); } });
    $('reroll').addEventListener('click', () => { settings.seed = (Math.random() * 1e9) | 0; put('seed', settings.seed); if (scene) reroll(scene); status('Re-rolled: new skills and colours'); });
    syncCrowdMax();
    panel.querySelector('.editor-panel-close').addEventListener('click', () => close());

    let opener = null, picked = null, pickMarker = null;
    const isOpen = () => panel.classList.contains('open');
    const onEsc = (e) => { if (e.key === 'Escape' && isOpen() && !AEH.panelDocked) close(); };
    function setPick(on) {
        try { map.off('click', onPick); } catch (e) { /* ignore */ }
        if (on) { map.on('click', onPick); status(picked ? 'Drop zone set. Click the map to move it' : 'Click the map to choose the drop zone'); }
        else if (pickMarker) { try { map.removeLayer(pickMarker); } catch (e) { /* ignore */ } pickMarker = null; }
    }
    function onPick(ev) {
        picked = [ev.latlng.lat, ev.latlng.lng];
        if (pickMarker) { try { map.removeLayer(pickMarker); } catch (e) { /* ignore */ } }
        try { pickMarker = L.circleMarker(picked, { radius: 7, weight: 2, color: '#d9731a', fillOpacity: .35 }).addTo(map); } catch (e) { pickMarker = null; }
        status('Drop zone set (' + picked[0].toFixed(4) + ', ' + picked[1].toFixed(4) + '). Press Launch');
    }
    function open() {
        if (isOpen()) return;
        opener = document.activeElement;
        try { AEH.closeEditorPanel && AEH.closeEditorPanel(); } catch (e) { /* ignore */ }
        panel.classList.add('open'); AEH.syncDock && AEH.syncDock();
        document.addEventListener('keydown', onEsc);
        if (settings.dz === 'pick') setPick(true); else status(running ? 'Running' : 'Ready: pick a formation and press Launch');
    }
    function close() {
        if (!isOpen()) return;
        panel.classList.remove('open'); AEH.syncDock && AEH.syncDock();
        document.removeEventListener('keydown', onEsc); setPick(false);
        try { opener && opener.focus && opener.focus(); } catch (e) { /* ignore */ }
    }

    /* ================= 4. simulation ================= */
    function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    const zRef = (tr) => tr <= 0 ? EXIT_ALT : EXIT_ALT - VT_BELLY * (tr - TAU_V * (1 - Math.exp(-tr / TAU_V)));
    const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
    const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

    /* Greedy nearest-slot match: all (diver, slot) pairs sorted by distance, taken in order if both are free. */
    function greedy(rx, ry, sx, sy) {
        const n = rx.length, m = sx.length, d = new Float32Array(n * m), idx = new Uint32Array(n * m);
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * m + j; d[k] = Math.hypot(rx[i] - sx[j], ry[i] - sy[j]); idx[k] = k; }
        idx.sort((a, b) => d[a] - d[b]);
        const out = new Int16Array(n).fill(-1), used = new Uint8Array(m); let c = 0;
        for (let q = 0; q < idx.length && c < n; q++) {
            const k = idx[q], i = (k / m) | 0, j = k - i * m;
            if (out[i] < 0 && !used[j]) { out[i] = j; used[j] = 1; c++; }
        }
        return out;
    }
    function crab(dx, dy, va, wx, wy) {                           // air heading that makes good a track towards (dx,dy)
        const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, wd = wx * ux + wy * uy, disc = va * va - (wx * wx + wy * wy) + wd * wd;
        if (disc < 0) return Math.atan2(dx, dy);
        const gs = wd + Math.sqrt(disc);
        return Math.atan2(ux * gs - wx, uy * gs - wy);
    }

    function buildScene(ll, cfg) {
        const rng = mulberry32(cfg.seed | 0 || 1);
        const info = AIRINFO.find((a) => a.key === cfg.aircraft) || AIRINFO[1];
        const P = cfg.planes, N = clamp(cfg.crowd | 0, 2, info.cap * P);
        const form = FORMS.find((f) => f.key === cfg.formation) || FORMS[0];
        const wFrom = cfg.windDir * D2R, f = { x: Math.sin(wFrom), y: Math.cos(wFrom) };
        const w = { x: -f.x * cfg.wind, y: -f.y * cfg.wind }, hd = f, left = { x: -hd.y, y: hd.x };
        const trOpen = TR_BREAK + 7;                              // opening about 7 s after breakoff
        const A0 = { x: f.x * 300 - w.x * trOpen, y: f.y * 300 - w.y * trOpen };   // formation anchor so the canopies open upwind of the landing area
        const M = { x: A0.x - hd.x * 135, y: A0.y - hd.y * 135 };
        const tApp = 9 + rng() * 4, planes = [], ex = [];
        for (let p = 0, left0 = N; p < P; p++) {
            const n = Math.floor(N / P) + (p < N % P ? 1 : 0);
            if (n < 1) continue;
            const speed = info.speed, gTimes = [], gSizes = [];
            let t = tApp, rem = n;
            while (rem > 0) {
                const gs = Math.min(rem, N <= 24 ? 2 + (rng() * 3 | 0) : 5 + (rng() * 4 | 0));
                gTimes.push(t); gSizes.push(gs); rem -= gs; t += (90 + rng() * 50) / speed + .3;   // groups leave 100-140 m of aircraft travel apart (about 2.5-4 s), not 45-70 m
            }
            const span = t - tApp, lat = (p % 2 ? 1 : -1) * Math.ceil(p / 2) * 70 * (p ? 1 : 0), back = 60 * p;
            const xf = { x: M.x + left.x * lat - hd.x * back - hd.x * speed * span / 2, y: M.y + left.y * lat - hd.y * back - hd.y * speed * span / 2 };
            const pl = {
                id: planes.length, info: info, model: planeModel(info.key), speed: speed, state: 'run', alive: true,
                x: xf.x - hd.x * speed * tApp, y: xf.y - hd.y * speed * tApp, z: EXIT_ALT, vx: hd.x * speed, vy: hd.y * speed,
                hdg: Math.atan2(hd.x, hd.y), pitch: .05, bank: 0, sign: p % 2 ? 1 : -1, leaveT: 0, h0: 0, lastExitT: t
            };
            planes.push(pl);
            gTimes.forEach((gt, g) => {
                for (let k = 0; k < gSizes[g]; k++) ex.push({ t: gt + k * .09, plane: pl.id, lat: (k - (gSizes[g] - 1) / 2) * 1.6 });
            });
            void left0;
        }
        const a = {};
        ['x', 'y', 'z', 'vx', 'vy', 'vz', 'hdg', 'pitch', 'roll', 'tExit', 'tState', 'dur', 'vt', 'skill', 'zOpen', 'spin', 'ph', 'brkT', 'ux', 'uy', 'cs', 'ca', 'da', 'tx', 'ty', 'dx', 'dy', 'bx', 'by', 'fx', 'fy', 'err', 'turn']
            .forEach((k) => { a[k] = new Float32Array(N); });
        a.state = new Uint8Array(N); a.plane = new Uint8Array(N); a.col = new Uint8Array(N); a.leg = new Uint8Array(N); a.side = new Int8Array(N);
        a.slot = new Int16Array(N); a.rank = new Float32Array(N);
        const S = {
            ll: ll, cfg: cfg, N: N, a: a, planes: planes, w: w, f: f, hd: hd, left: left, A0: A0, M: M, t: 0, info: info, form: form,
            rot: ROT, sel: -1, paused: false, kind: null, nextSample: 0, prof: { t: [], zmax: [], zmin: [], zmean: [], zplane: [] }, stage: 0, stageTimes: [0], maxErr: 0, errBeforeBreak: null, breaking: false, landed: 0, opened: 0, done: false, tMean: 0,
            frameMs: 0, frameMax: 0, frames: 0, evOpen: 0, phaseName: 'Approach', rng: rng, t3: false, hudRows: []
        };
        const sorted = ex.slice().sort((p, q) => p.t - q.t);
        for (let i = 0; i < N; i++) {
            const e = sorted[i], pl = planes[e.plane];
            a.tExit[i] = e.t; a.plane[i] = e.plane; a.dx[i] = e.lat;
            S.tMean += e.t / N;
            a.x[i] = pl.x + hd.x * pl.speed * e.t + left.x * e.lat; a.y[i] = pl.y + hd.y * pl.speed * e.t + left.y * e.lat;   // expected exit point, only for the slot match; replaced at exit
            a.z[i] = EXIT_ALT; a.state[i] = ST.WAIT; a.cs[i] = 0; a.ca[i] = 1; a.da[i] = 1; a.err[i] = 0;
        }
        initDivers(S);
        // formation slots (metres, scaled for the screen), first stage plus any later stages
        const base = form.make(N), stages = base.stages ? base.stages : [base];
        S.slots = stages.map((st) => ({ x: Float32Array.from(st, (s) => s.x * cfg.spread), y: Float32Array.from(st, (s) => s.y * cfg.spread), ph: Float32Array.from(st, (s) => s.phase || 0) }));
        S.maxPhase = Math.max.apply(null, S.slots.map((s) => Math.max.apply(null, s.ph)));
        if (S.slots.length > 1) { const ns = S.slots.length, d = (TR_BREAK - 8 - 28) / (ns - 1); S.stageTimes = [0]; for (let k = 1; k < ns; k++) S.stageTimes.push(28 + (k - 1) * d); }
        const rx = new Float32Array(N), ry = new Float32Array(N);
        for (let i = 0; i < N; i++) { const dx = a.x[i] - M.x, dy = a.y[i] - M.y; rx[i] = dx * hd.x + dy * hd.y; ry[i] = dx * left.x + dy * left.y; }
        a.slot = greedy(rx, ry, S.slots[0].x, S.slots[0].y);
        recolour(S);
        return S;
    }
    function initDivers(S) {
        const a = S.a, rng = S.rng, cfg = S.cfg, f = S.f, left = S.left;
        const sp = Math.max(1, cfg.landR), wb = 160, lf = 140;
        for (let i = 0; i < S.N; i++) {
            a.skill[i] = 1 - cfg.skill / 100 * .3 * rng();
            a.vt[i] = VT_BELLY * (.96 + .08 * rng()); a.dur[i] = 3.5 + rng() * 1.5; a.zOpen[i] = 900 + rng() * 100;
            a.spin[i] = (rng() - .5) * 6; a.ph[i] = rng() * TAU; a.brkT[i] = rng() * .3; a.hdg[i] = rng() * TAU;
            const r = sp * Math.sqrt(rng()), an = rng() * TAU; a.tx[i] = Math.cos(an) * r; a.ty[i] = Math.sin(an) * r;
            a.side[i] = rng() < .5 ? -1 : 1;
            const sd = a.side[i], ld = 330 + 30 * rng();
            a.fx[i] = a.tx[i] - f.x * lf; a.fy[i] = a.ty[i] - f.y * lf;                                   // final starts downwind of the target
            const px = f.y, py = -f.x;                                                                     // perpendicular (right of final)
            a.bx[i] = a.fx[i] + px * sd * wb; a.by[i] = a.fy[i] + py * sd * wb;
            a.dx[i] = a.dx[i];                                                                              // keep the exit lateral offset
            a.rank[i] = ld;
        }
        void left;
    }
    function recolour(S) {
        const rng = mulberry32((S.cfg.seed | 0) + 7), a = S.a;
        for (let i = 0; i < S.N; i++) a.col[i] = settings.colours === 'single' ? 0 : (rng() * PAL.length) | 0;
    }
    function reroll(S) {
        S.cfg.seed = settings.seed;
        const rng = mulberry32(settings.seed | 0 || 1), a = S.a;
        for (let i = 0; i < S.N; i++) { a.skill[i] = 1 - S.cfg.skill / 100 * .3 * rng(); a.ph[i] = rng() * TAU; }
        recolour(S);
    }

    function reassign(S, Ax, Ay, c, s) {
        const a = S.a, n = S.N, rx = new Float32Array(n), ry = new Float32Array(n), hd = S.hd, left = S.left, sl = S.slots[S.stage];
        for (let i = 0; i < n; i++) {
            const dx = a.x[i] - Ax, dy = a.y[i] - Ay, lx = dx * hd.x + dy * hd.y, ly = dx * left.x + dy * left.y;
            rx[i] = lx * c + ly * s; ry[i] = -lx * s + ly * c;
        }
        a.slot = greedy(rx, ry, sl.x, sl.y);
    }

    function simStep(S, dt) {
        S.t += dt;
        const t = S.t, tr = t - S.tMean, a = S.a, N = S.N, w = S.w, hd = S.hd, left = S.left;
        let alive = 0;
        /* aircraft: jump run, then a descending turn away */
        for (let p = 0; p < S.planes.length; p++) {
            const pl = S.planes[p]; if (!pl.alive) continue; alive++;
            if (pl.state === 'run') {
                pl.x += pl.vx * dt; pl.y += pl.vy * dt;
                if (t > pl.lastExitT + 1.2) { pl.state = 'leave'; pl.leaveT = 0; pl.h0 = pl.hdg; }
            } else {
                pl.leaveT += dt;
                const turned = Math.min(1.57, pl.leaveT * .105);
                pl.hdg = pl.h0 + pl.sign * turned; pl.bank = turned < 1.57 ? pl.sign * .45 : 0; pl.pitch = -.1;
                pl.vx = Math.sin(pl.hdg) * pl.speed; pl.vy = Math.cos(pl.hdg) * pl.speed;
                pl.x += pl.vx * dt; pl.y += pl.vy * dt; pl.z -= 9 * dt;
                if (pl.leaveT > 45) pl.alive = false;
            }
        }
        /* formation frame */
        const Ax = S.A0.x + w.x * tr, Ay = S.A0.y + w.y * tr, zF = zRef(tr);
        const th = S.rot * Math.max(0, tr - TR_ROT0), cth = Math.cos(th), sth = Math.sin(th), om = tr > TR_ROT0 ? S.rot : 0;
        if (S.stageTimes.length > 1) {
            let k = 0; while (k + 1 < S.stageTimes.length && tr >= S.stageTimes[k + 1]) k++;
            if (k !== S.stage) { S.stage = k; reassign(S, Ax, Ay, cth, sth); }
        }
        const sl = S.slots[S.stage], windOver = Math.exp(-dt / 3), kdv = 1 - Math.exp(-dt / 1.0);
        let maxErr = 0, active = 0, counts = S.counts || (S.counts = new Int32Array(9));
        counts.fill(0);
        for (let i = 0; i < N; i++) {
            let s = a.state[i]; counts[s]++;
            if (s === ST.DONE) continue;
            if (s === ST.WAIT) {
                if (t < a.tExit[i]) continue;
                const pl = S.planes[a.plane[i]];
                a.x[i] = pl.x + left.x * a.dx[i]; a.y[i] = pl.y + left.y * a.dx[i]; a.z[i] = pl.z - 1.2;
                a.vx[i] = pl.vx + (S.rng() - .5) * 1.5; a.vy[i] = pl.vy + (S.rng() - .5) * 1.5; a.vz[i] = 0; a.tState[i] = 0;
                a.state[i] = s = ST.EXIT; counts[ST.WAIT]--; counts[ST.EXIT]++;
            }
            active++;
            const x = a.x[i], y = a.y[i], z = a.z[i];
            let vx = a.vx[i], vy = a.vy[i], vz = a.vz[i];
            if (s === ST.EXIT || s === ST.FREE || s === ST.HOLD) {
                // horizontal: drag towards the wind (about 3 s) plus a bounded spring-damper towards the slot once the tumble is over
                let ax = (w.x - vx) / 3, ay = (w.y - vy) / 3, vzT;
                if (s === ST.EXIT) {
                    a.tState[i] += dt; vzT = -a.vt[i];
                    vz += (vzT - vz) * (dt / TAU_V);
                    a.roll[i] = a.spin[i] * a.tState[i] * Math.max(0, 1 - a.tState[i] / a.dur[i]); a.pitch[i] = -.5 * Math.max(0, 1 - a.tState[i] / a.dur[i]);
                    if (a.tState[i] >= a.dur[i]) { a.state[i] = ST.FREE; a.roll[i] = 0; a.pitch[i] = 0; }
                } else {
                    const k = a.slot[i], sx = sl.x[k], sy = sl.y[k], lx = cth * sx - sth * sy, ly = sth * sx + cth * sy;
                    const amp = (1 - a.skill[i]) * 1.6, wob = Math.sin(t * .9 + a.ph[i]) * amp, wob2 = Math.cos(t * .7 + a.ph[i] * 1.7) * amp;
                    const txw = Ax + hd.x * (lx + wob) + left.x * (ly + wob2), tyw = Ay + hd.y * (lx + wob) + left.y * (ly + wob2), tz = zF + Math.sin(t * .8 + a.ph[i]) * amp * .5;
                    const vrx = w.x + hd.x * (-om * ly) + left.x * (om * lx), vry = w.y + hd.y * (-om * ly) + left.y * (om * lx);
                    const kp = .55 + .45 * a.skill[i];
                    let sx2 = kp * (txw - x) + 1.8 * (vrx - vx), sy2 = kp * (tyw - y) + 1.8 * (vry - vy);
                    const sm = Math.hypot(sx2, sy2); if (sm > 7) { sx2 *= 7 / sm; sy2 *= 7 / sm; }
                    ax += sx2 - om * om * (hd.x * lx + left.x * ly); ay += sy2 - om * om * (hd.y * lx + left.y * ly);   // plus centripetal feed-forward for the spin
                    const ez = z - tz, vzRef = -VT_BELLY * (1 - Math.exp(-Math.max(0, tr) / TAU_V));
                    vzT = vzRef - clamp(.5 * ez, -15, 28);
                    vz += clamp((vzT - vz) / 1.0, -12, 12) * dt;
                    const er = Math.hypot(txw - x, tyw - y, ez); a.err[i] = er; if (er > maxErr) maxErr = er;
                    if (s === ST.FREE && tr >= TR_HOLD) { a.state[i] = ST.HOLD; }
                    a.hdg[i] += (Math.sin(t * .5 + a.ph[i]) * .15) * dt; a.roll[i] = Math.sin(t * 1.1 + a.ph[i]) * .06; a.pitch[i] = 0;
                    // breakoff: outer rings first
                    const rk = S.slots[S.stage].ph[k];
                    if (tr >= TR_BREAK + (S.maxPhase - rk) * .35 + a.brkT[i]) {
                        if (!S.breaking) { S.breaking = true; S.errBeforeBreak = S.maxErr; }
                        let ux = sx, uy = sy; const ul = Math.hypot(ux, uy);
                        if (ul < .5) { const an = S.rng() * TAU; ux = Math.cos(an); uy = Math.sin(an); } else { ux /= ul; uy /= ul; }
                        a.ux[i] = hd.x * (cth * ux - sth * uy) + left.x * (sth * ux + cth * uy); a.uy[i] = hd.y * (cth * ux - sth * uy) + left.y * (sth * ux + cth * uy);
                        a.state[i] = ST.BREAK; a.vt[i] = 19 + S.rng() * 7; a.tState[i] = 0;
                    }
                }
                vx += ax * dt; vy += ay * dt;
                if (s === ST.EXIT) { /* drag only */ }
            } else if (s === ST.BREAK) {
                a.tState[i] += dt;
                const k = 1 - Math.exp(-dt / 1.2);
                vx += (w.x + a.ux[i] * a.vt[i] - vx) * k; vy += (w.y + a.uy[i] * a.vt[i] - vy) * k;
                vz += clamp((-42 - vz) / .8, -10, 10) * dt;
                a.hdg[i] = Math.atan2(a.ux[i], a.uy[i]); a.pitch[i] = -.7; a.roll[i] = 0;
                if (z <= a.zOpen[i]) { a.state[i] = ST.OPEN; a.tState[i] = 0; a.dur[i] = 2 + S.rng() * 2; S.evOpen++; S.opened++; }
            } else if (s === ST.OPEN) {
                a.tState[i] += dt;
                const k = a.tState[i] / a.dur[i];
                a.cs[i] = smooth(k);
                vz += (-VC - vz) * (1 - Math.exp(-dt / (a.dur[i] * .3)));
                const va = CANOPY_AIR * (.9 + .2 * (a.skill[i] - .85)), wk = windAt(w, z);
                vx += (Math.sin(a.hdg[i]) * va + wk.x - vx) * (1 - Math.exp(-dt / (a.dur[i] * .4)));
                vy += (Math.cos(a.hdg[i]) * va + wk.y - vy) * (1 - Math.exp(-dt / (a.dur[i] * .4)));
                a.pitch[i] = -.7 + smooth(k) * 2.2; a.roll[i] = 0;
                if (a.tState[i] >= a.dur[i]) { a.state[i] = ST.CANOPY; a.leg[i] = 0; a.cs[i] = 1; }
            } else if (s === ST.CANOPY) {
                const va0 = CANOPY_AIR * (.9 + .2 * (a.skill[i] - .85)), wk = windAt(w, z), f = S.f;
                const Dx = a.bx[i] + f.x * a.rank[i], Dy = a.by[i] + f.y * a.rank[i];
                let leg = a.leg[i], wx, wy, remain;
                const Lf = 140, Wb = 160;
                if (leg === 0 && z <= Z_ENTRY) leg = 1;
                if (leg === 1 && Math.hypot(a.bx[i] - x, a.by[i] - y) < 45) leg = 2;
                if (leg === 2 && Math.hypot(a.fx[i] - x, a.fy[i] - y) < 45) leg = 3;
                a.leg[i] = leg;
                if (leg === 0) { wx = Dx; wy = Dy; remain = 0; } else if (leg === 1) { wx = a.bx[i]; wy = a.by[i]; remain = Math.hypot(wx - x, wy - y) + Wb + Lf; }
                else if (leg === 2) { wx = a.fx[i]; wy = a.fy[i]; remain = Math.hypot(wx - x, wy - y) + Lf; } else { wx = a.tx[i]; wy = a.ty[i]; remain = Math.hypot(wx - x, wy - y); }
                const dxw = wx - x, dyw = wy - y, dist = Math.hypot(dxw, dyw);
                let want;
                if (leg === 0 && dist < 180) { const R = 90; want = Math.atan2(dxw, dyw) + a.side[i] * 1.5708 * Math.min(2, R / Math.max(dist, 1)); }
                else want = crab(dxw, dyw, va0, wk.x, wk.y);
                const maxTurn = .75 * dt, d = clamp(angDiff(want, a.hdg[i]), -maxTurn, maxTurn);
                a.hdg[i] += d; a.roll[i] = clamp(d / maxTurn, -1, 1) * .35; a.pitch[i] = 1.45;
                const gs = Math.max(4, Math.hypot(vx, vy));
                let vzT = leg === 0 ? -7.2 : -clamp(z / (remain / gs), 3.2, 10.5);
                if (z < 15) vzT = Math.max(vzT, -(.8 + .45 * z));
                vz += (vzT - vz) * (1 - Math.exp(-dt / .6));
                const va = va0 * (.55 + .45 * clamp(z / 12, 0, 1));
                vx = Math.sin(a.hdg[i]) * va + wk.x; vy = Math.cos(a.hdg[i]) * va + wk.y;
            } else if (s === ST.LAND) {
                a.tState[i] += dt;
                const k = a.tState[i] / a.dur[i], damp = Math.exp(-dt * 2.5);
                vx *= damp; vy *= damp; vz = 0;
                a.cs[i] = Math.max(.12, 1 - smooth(k / .4) * .88); a.ca[i] = 1 - smooth((k - .4) / .6);
                a.pitch[i] = 1.45;
                if (a.tState[i] > a.dur[i] + 1.5) a.da[i] = Math.max(0, 1 - (a.tState[i] - a.dur[i] - 1.5));
                if (a.tState[i] > a.dur[i] + 2.5) { a.state[i] = ST.DONE; a.da[i] = 0; a.ca[i] = 0; }
            }
            a.vx[i] = vx; a.vy[i] = vy; a.vz[i] = vz;
            a.x[i] = x + vx * dt; a.y[i] = y + vy * dt;
            let nz = z + vz * dt;
            if (nz <= 0 && s !== ST.LAND) {
                nz = 0; a.vz[i] = 0;
                if (s === ST.CANOPY || s === ST.OPEN || s === ST.BREAK) { a.state[i] = ST.LAND; a.tState[i] = 0; a.dur[i] = 3 + S.rng() * 3; S.landed++; a.cs[i] = Math.max(a.cs[i], .5); }
            }
            a.z[i] = Math.max(0, nz);
        }
        S.maxErr = maxErr;
        void windOver; void kdv;
        S.phaseName = phaseOf(S, counts, alive, tr);
        if (alive === 0 && counts[ST.DONE] === N) S.done = true;
        sampleProfile(S);
        if (t > 900) S.done = true;                                  // safety net
        return active;
    }
    function windAt(w, z) { const k = .55 + .45 * Math.min(1, z / 500); return { x: w.x * k, y: w.y * k }; }
    function phaseOf(S, c, alive, tr) {
        if (c[ST.EXIT]) return 'Exit';
        if (c[ST.FREE] || c[ST.HOLD]) return tr >= TR_HOLD ? 'Formation' : 'Freefall';
        if (c[ST.BREAK]) return 'Breakoff';
        if (c[ST.OPEN]) return 'Opening';
        if (c[ST.CANOPY]) return 'Canopy';
        if (c[ST.LAND]) return 'Landing';
        if (c[ST.WAIT] === S.N) return alive ? 'Approach' : 'Ready';
        return 'Done';
    }

    /* ================= pose: model axes (nose x, right y, up z) in east/north/up ================= */
    const AX = new Float64Array(9);
    function pose(psi, pitch, roll) {
        const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch), s = Math.sin(psi), c = Math.cos(psi);
        const v = [cp, 0, sp, sr * sp, cr, -sr * cp, -cr * sp, sr, cr * cp];
        for (let k = 0; k < 3; k++) { const x2 = v[k * 3], y2 = v[k * 3 + 1], z2 = v[k * 3 + 2]; AX[k * 3] = x2 * s + y2 * c; AX[k * 3 + 1] = x2 * c - y2 * s; AX[k * 3 + 2] = z2; }
        return AX;
    }

    /* ================= 5. people, shared drawing helpers, 2D renderer ================= */
    /* A person is a 15-joint skeleton. Six keyframes (belly, dive, track, hang, stand, flare) are blended by the
       jumper's state and speed, small limb movements are added, the body is posed (yaw, pitch, roll) and drawn
       as capsules (thick round-capped lines): head, torso, shoulders, pelvis, two-part arms and legs, hands, boots. */
    const HUM_DATA = (SM && SM.human) || { keys: { belly: { chest: [.42, 0, .02], head: [.64, 0, .12], sh: [.42, .2, 0], elb: [.46, .47, .04], hand: [.8, .46, .1], hp: [0, .1, 0], kn: [-.3, .3, -.04], ft: [-.66, .24, .3] } } };
    const KEYS = ['belly', 'dive', 'track', 'hang', 'stand', 'flare'];
    function expandKey(k) {                                       // joints: hip, chest, head, shR, shL, elbR, elbL, handR, handL, hipR, hipL, kneeR, kneeL, footR, footL
        const o = new Float32Array(45), set = (j, p) => { o[j * 3] = p[0]; o[j * 3 + 1] = p[1]; o[j * 3 + 2] = p[2]; }, m = (p) => [p[0], -p[1], p[2]];
        set(0, [0, 0, 0]); set(1, k.chest); set(2, k.head); set(3, k.sh); set(4, m(k.sh)); set(5, k.elb); set(6, m(k.elb)); set(7, k.hand); set(8, m(k.hand));
        set(9, k.hp); set(10, m(k.hp)); set(11, k.kn); set(12, m(k.kn)); set(13, k.ft); set(14, m(k.ft));
        return o;
    }
    const HK = KEYS.map((n) => expandKey(HUM_DATA.keys[n] || HUM_DATA.keys.belly));
    const SEGS = [[0, 1, .15, 0], [3, 4, .07, 4], [9, 10, .09, 0], [9, 11, .09, 0], [11, 13, .07, 0], [10, 12, .09, 0], [12, 14, .07, 0], [3, 5, .06, 4], [5, 7, .05, 4], [4, 6, .06, 4], [6, 8, .05, 4],
        [2, 2, .12, 1], [7, 7, .045, 2], [8, 8, .045, 2], [13, 13, .065, 3], [14, 14, .065, 3]];
    const ROLE_COL = [null, '#262b31', '#d8b090', '#1d1f22'];
    const WT = new Float32Array(6), JB = new Float32Array(45), JW = new Float32Array(45), BS = { yaw: 0, pitch: 0, roll: 0, amp: 1, tum: 0 };
    function bodyState(S, i) {
        const a = S.a, s = a.state[i]; WT.fill(0);
        BS.yaw = a.hdg[i]; BS.pitch = a.pitch[i]; BS.roll = a.roll[i]; BS.amp = 1; BS.tum = 0;
        if (s === ST.EXIT) { const k = clamp(a.tState[i] / a.dur[i], 0, 1); WT[0] = 1; BS.tum = 1 - k; BS.amp = 1 + 2 * (1 - k); }
        else if (s === ST.FREE || s === ST.HOLD) {
            const rx = a.vx[i] - S.w.x, ry = a.vy[i] - S.w.y, rs = Math.hypot(rx, ry), trk = clamp((rs - 3) / 9, 0, 1), dv = clamp((-a.vz[i] - 58) / 14, 0, 1);
            WT[1] = dv; WT[2] = trk * (1 - dv); WT[0] = 1 - WT[1] - WT[2];
            BS.yaw = a.hdg[i] + angDiff(Math.atan2(rx, ry), a.hdg[i]) * trk; BS.pitch = -.9 * dv - .35 * trk;
        } else if (s === ST.BREAK) { WT[2] = 1; BS.amp = .5; }
        else if (s === ST.OPEN) { const k = a.cs[i]; WT[2] = 1 - k; WT[3] = k; BS.amp = 1.6 * (1 - k) + .4; }
        else if (s === ST.CANOPY) { const fl = clamp(1 - a.z[i] / 14, 0, 1); WT[3] = 1 - fl; WT[5] = fl; BS.amp = .5; }
        else { const k = clamp(a.tState[i] / 1.5, 0, 1); WT[5] = 1 - k; WT[4] = k; BS.amp = .2; }
    }
    function figureJoints(S, i, t) {                              // fills JW with joint offsets (east, north, up) in metres from the hip
        bodyState(S, i);
        blendJoints(t, S.a.ph[i]);
    }
    function blendJoints(t, ph) {                                  // WT and BS describe the pose; fills JW
        JB.fill(0);
        for (let k = 0; k < 6; k++) { const w = WT[k]; if (w > .001) { const key = HK[k]; for (let j = 0; j < 45; j++) JB[j] += key[j] * w; } }
        const A = BS.amp, tum = BS.tum;
        const sA = Math.sin(t * 1.9 + ph), cA = Math.cos(t * 1.5 + ph), sB = Math.sin(t * 2.2 + ph + 1), cB = Math.cos(t * 1.2 + ph + 2);
        const off = (j, dx, dy, dz) => { JB[j * 3] += dx; JB[j * 3 + 1] += dy; JB[j * 3 + 2] += dz; };
        off(7, 0, sA * .05 * A, cA * .05 * A); off(8, 0, -sA * .05 * A, -cA * .05 * A);
        off(5, 0, 0, cB * .03 * A); off(6, 0, 0, -cB * .03 * A);
        off(13, sB * .04 * A, 0, sB * .07 * A); off(14, -sB * .04 * A, 0, -sB * .07 * A);
        off(11, 0, 0, sB * .03 * A); off(12, 0, 0, -sB * .03 * A);
        off(2, 0, 0, Math.sin(t * .7 + ph) * .02 * A);
        if (tum > 0) { off(7, .25 * tum * sA, .3 * tum * cB, .25 * tum * cA); off(8, -.25 * tum * cB, -.3 * tum * sA, .25 * tum * sB); off(13, -.3 * tum * cA, .25 * tum * sB, .3 * tum * cB); off(14, .3 * tum * sA, -.25 * tum * cB, -.3 * tum * sB); }
        const ax = pose(BS.yaw, BS.pitch, BS.roll);
        for (let j = 0; j < 15; j++) {
            const x = JB[j * 3], y = JB[j * 3 + 1], z = JB[j * 3 + 2];
            JW[j * 3] = x * ax[0] + y * ax[3] + z * ax[6]; JW[j * 3 + 1] = x * ax[1] + y * ax[4] + z * ax[7]; JW[j * 3 + 2] = x * ax[2] + y * ax[5] + z * ax[8];
        }
    }
    const SEGD = new Float32Array(16), SEGO = new Uint8Array(16);
    function sortSegs(n) { for (let i = 0; i < n; i++) SEGO[i] = i; for (let i = 1; i < n; i++) { const v = SEGO[i], d = SEGD[v]; let j = i - 1; while (j >= 0 && SEGD[SEGO[j]] > d) { SEGO[j + 1] = SEGO[j]; j--; } SEGO[j + 1] = v; } }
    const SLEEVE = {}; PAL.forEach((c) => { const n = parseInt(c.slice(1), 16); SLEEVE[c] = '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => ('0' + Math.round(v * .6).toString(16)).slice(-2)).join(''); });
    const roleColour = (role, suit) => role === 4 ? SLEEVE[suit] || suit : role ? ROLE_COL[role] : suit;
    const rgb = (c, sh) => 'rgb(' + ((c[0] * sh * 255) | 0) + ',' + ((c[1] * sh * 255) | 0) + ',' + ((c[2] * sh * 255) | 0) + ')';

    /* ---- one polygon model (aircraft) through any projection ----
       proj(e,n,u,o): writes screen x,y and "nearness" into o, returns false if behind the camera.
       facing(nE,nN,nU,cE,cN,cU): is a face with that outward normal and first vertex visible? */
    const OP = [0, 0, 0];
    function drawModel(ctx, m, ax, s, ox, oy, oz, proj, facing) {
        const vis = [];
        for (let q = 0; q < m.polys.length; q++) {
            const P = m.polys[q], n = P.n;
            const ne = ax[0] * n[0] + ax[3] * n[1] + ax[6] * n[2], nn = ax[1] * n[0] + ax[4] * n[1] + ax[7] * n[2], nu = ax[2] * n[0] + ax[5] * n[1] + ax[8] * n[2];
            const pts = []; let dep = 0, ok = true;
            for (let v = 0; v < P.p.length; v++) {
                const p = P.p[v], e = ox + (ax[0] * p[0] + ax[3] * p[1] + ax[6] * p[2]) * s, no = oy + (ax[1] * p[0] + ax[4] * p[1] + ax[7] * p[2]) * s, u = oz + (ax[2] * p[0] + ax[5] * p[1] + ax[8] * p[2]) * s;
                if (v === 0 && !facing(ne, nn, nu, e, no, u)) { ok = false; break; }
                if (!proj(e, no, u, OP)) { ok = false; break; }
                pts.push(OP[0], OP[1]); dep += OP[2];
            }
            if (!ok) continue;
            const sh = .55 + .45 * Math.max(0, ne * SUN[0] + nn * SUN[1] + nu * SUN[2]);
            vis.push({ pts: pts, d: dep / P.p.length, col: rgb(P.c, sh) });
        }
        vis.sort((p, q) => p.d - q.d);
        ctx.lineWidth = .6; ctx.strokeStyle = 'rgba(20,25,30,.55)'; ctx.lineJoin = 'round';
        for (let q = 0; q < vis.length; q++) {
            const v = vis[q]; ctx.beginPath(); ctx.moveTo(v.pts[0], v.pts[1]);
            for (let j = 2; j < v.pts.length; j += 2) ctx.lineTo(v.pts[j], v.pts[j + 1]);
            ctx.closePath(); ctx.fillStyle = v.col; ctx.fill(); ctx.stroke();
        }
    }
    function shadowModel(ctx, m, ax, s, ox, oy, proj) {           // upward-facing polygons flattened onto the ground
        ctx.beginPath();
        for (let q = 0; q < m.polys.length; q++) {
            const P = m.polys[q], nu = ax[2] * P.n[0] + ax[5] * P.n[1] + ax[8] * P.n[2];
            if (nu <= .05) continue;
            let started = false;
            for (let v = 0; v < P.p.length; v++) {
                const p = P.p[v], e = ox + (ax[0] * p[0] + ax[3] * p[1] + ax[6] * p[2]) * s, no = oy + (ax[1] * p[0] + ax[4] * p[1] + ax[7] * p[2]) * s;
                if (!proj(e, no, 0, OP)) { started = false; break; }
                started ? ctx.lineTo(OP[0], OP[1]) : ctx.moveTo(OP[0], OP[1]); started = true;
            }
            if (started) ctx.closePath();
        }
        ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fill();
    }

    /* ---- 2D: one canvas over the (possibly rotated) Leaflet map ---- */
    function init2D(S) {
        const host = (map.getContainer && map.getContainer()) || AEH.mapAreaEl;
        const cv = document.createElement('canvas');
        cv.className = 'sd-canvas'; cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:450';
        host.appendChild(cv);
        S.cv = cv; S.ctx = cv.getContext('2d'); S.host = host;
    }
    function sizeCanvas(S) {
        const r = S.host.getBoundingClientRect ? S.host.getBoundingClientRect() : { width: S.host.clientWidth, height: S.host.clientHeight };
        const w = Math.max(1, r.width | 0 || S.host.clientWidth), h = Math.max(1, r.height | 0 || S.host.clientHeight), dpr = Math.min(2, window.devicePixelRatio || 1);
        if (S.cv.width !== (w * dpr | 0) || S.cv.height !== (h * dpr | 0)) { S.cv.width = w * dpr | 0; S.cv.height = h * dpr | 0; }
        S.W = w; S.Hh = h; S.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const parallax = (z, sz) => Math.min(70, z * .014) * (sz / 10);
    function view2(S) {                                           // where the drop zone is on screen, and metres to pixels, with map rotation
        const z = map.getZoom(), size = map.getSize(), c = map.getCenter(), dz = L.latLng(S.ll[0], S.ll[1]);
        const pd = map.project(dz, z).subtract(map.project(c, z)), be = (map.getBearing ? map.getBearing() : 0) * D2R, cb = Math.cos(be), sb = Math.sin(be);
        const V = S.v || (S.v = {});
        V.cb = cb; V.sb = sb; V.x0 = size.x / 2 + pd.x * cb - pd.y * sb; V.y0 = size.y / 2 + pd.x * sb + pd.y * cb;
        V.k = Math.pow(2, z) / (156543.03392 * Math.cos(S.ll[0] * D2R)); V.be = be;
        return V;
    }
    function drawFigure2D(ctx, gx, gy, cb, sb, sc, suit) {        // JW already holds the posed joints
        for (let q = 0; q < 16; q++) { const g = SEGS[q], e = (JW[g[0] * 3] + JW[g[1] * 3]) / 2, n = (JW[g[0] * 3 + 1] + JW[g[1] * 3 + 1]) / 2, u = (JW[g[0] * 3 + 2] + JW[g[1] * 3 + 2]) / 2; SEGD[q] = .89 * u + .45 * (e * sb - n * cb); }
        sortSegs(16); ctx.lineCap = 'round';
        for (let o = 0; o < 16; o++) {
            const g = SEGS[SEGO[o]], a = g[0] * 3, b = g[1] * 3;
            const x0 = gx + (JW[a] * cb + JW[a + 1] * sb) * sc, y0 = gy + .89 * (JW[a] * sb - JW[a + 1] * cb) * sc - .45 * JW[a + 2] * sc;
            const x1 = gx + (JW[b] * cb + JW[b + 1] * sb) * sc, y1 = gy + .89 * (JW[b] * sb - JW[b + 1] * cb) * sc - .45 * JW[b + 2] * sc;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + (a === b ? .01 : 0), y1);
            ctx.strokeStyle = roleColour(g[3], suit); ctx.lineWidth = Math.max(1, 2 * g[2] * sc); ctx.stroke();
        }
        if (sc > 5) {                                                 // container (rig) on the back
            ctx.beginPath();
            [[-.02, -.15], [.42, -.15], [.42, .15], [-.02, .15]].forEach((c, q) => {
                const mx = c[0], my = c[1], mz = .24, e = mx * AX[0] + my * AX[3] + mz * AX[6], n = mx * AX[1] + my * AX[4] + mz * AX[7], u = mx * AX[2] + my * AX[5] + mz * AX[8];
                const px = gx + (e * cb + n * sb) * sc, py = gy + .89 * (e * sb - n * cb) * sc - .45 * u * sc; q ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
            });
            ctx.closePath(); ctx.fillStyle = '#23272d'; ctx.globalAlpha *= .92; ctx.fill(); ctx.globalAlpha /= .92;
        }
    }

    function render2D(S) {
        sizeCanvas(S);
        const ctx = S.ctx, sz = settings.size, a = S.a, N = S.N, V = view2(S), k = V.k, cb = V.cb, sb = V.sb;
        ctx.clearRect(0, 0, S.W, S.Hh);
        const gX = (e, n) => V.x0 + (e * cb + n * sb) * k, gY = (e, n) => V.y0 + (e * sb - n * cb) * k;
        ctx.beginPath(); ctx.arc(V.x0, V.y0, S.cfg.landR * k, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
        // ground shadows
        for (let p = 0; p < S.planes.length; p++) {
            const pl = S.planes[p]; if (!pl.alive) continue;
            const sc = Math.max(k, 2.6 * sz / pl.model.len), gx = gX(pl.x, pl.y), gy = gY(pl.x, pl.y);
            shadowModel(ctx, pl.model, pose(pl.hdg, 0, pl.bank * .6), 1, 0, 0, (e, n, u, o) => { o[0] = gx + 3 + (e * cb + n * sb) * sc; o[1] = gy + 2 + .89 * (e * sb - n * cb) * sc; return true; });
        }
        ctx.fillStyle = 'rgba(0,0,0,.24)'; ctx.beginPath();
        for (let i = 0; i < N; i++) {
            const s = a.state[i]; if (s === ST.WAIT || s === ST.DONE) continue;
            const alt = 1 + a.z[i] / 9000, r = Math.max(1.5, sz * .3 * alt) * (s >= ST.OPEN ? 1.6 * a.cs[i] + .4 : 1) * (s === ST.LAND ? a.ca[i] : 1);
            const gx = gX(a.x[i], a.y[i]), gy = gY(a.x[i], a.y[i]); ctx.moveTo(gx + r, gy); ctx.ellipse(gx, gy, r, r * .6, 0, 0, TAU);
        }
        ctx.fill();
        // people and canopies, low to high
        const order = S.order || (S.order = []); order.length = 0;
        for (let i = 0; i < N; i++) { const s = a.state[i]; if (s !== ST.WAIT && s !== ST.DONE) order.push(i); }
        order.sort((p, q) => a.z[p] - a.z[q]);
        for (let q = 0; q < order.length; q++) {
            const i = order[q], s = a.state[i], alt = 1 + a.z[i] / 9000, size = sz * alt, par = parallax(a.z[i], sz);
            const x = gX(a.x[i], a.y[i]), y = gY(a.x[i], a.y[i]) - par, fade = s === ST.LAND ? a.da[i] : 1;
            if (fade <= .01) continue;
            ctx.globalAlpha = fade;
            if (size < 5) { ctx.fillStyle = PAL[a.col[i]]; ctx.fillRect(x - 1.4, y - 1.4, 2.8, 2.8); }
            else { figureJoints(S, i, S.t); drawFigure2D(ctx, x, y, cb, sb, Math.max(k, size / 1.7), PAL[a.col[i]]); }
            if (s >= ST.OPEN) {
                const ca = s === ST.LAND ? a.ca[i] : 1, span = Math.max(size * 2.4, 9 * k) * a.cs[i] / 2;
                if (ca > .01 && span > .4) {
                    ctx.globalAlpha = ca; drawCanopy2D(ctx, x, y - .45 * 5.5 * size / 1.7 * a.cs[i], Math.max(.8, span), a.hdg[i] + V.be, PAL[a.col[i]]);
                }
            }
            ctx.globalAlpha = 1;
        }
        for (let p = 0; p < S.planes.length; p++) {
            const pl = S.planes[p]; if (!pl.alive) continue;
            const sc = Math.max(k, 2.6 * sz / pl.model.len), gx = gX(pl.x, pl.y), gy = gY(pl.x, pl.y) - parallax(pl.z, sz);
            drawModel(ctx, pl.model, pose(pl.hdg, pl.pitch, pl.bank), 1, 0, 0, 0,
                (e, n, u, o) => { o[0] = gx + (e * cb + n * sb) * sc; o[1] = gy + .89 * (e * sb - n * cb) * sc - .45 * u * sc; o[2] = .89 * u + .45 * (e * sb - n * cb); return true; },
                (ne, nn, nu) => .45 * sb * ne - .45 * cb * nn + .89 * nu > -.02);
        }
        if (S.sel >= 0 && a.state[S.sel] > ST.WAIT && a.state[S.sel] < ST.DONE) {
            const i = S.sel, x = gX(a.x[i], a.y[i]), y = gY(a.x[i], a.y[i]) - parallax(a.z[i], sz);
            ctx.beginPath(); ctx.arc(x, y, 16, 0, TAU); ctx.strokeStyle = '#ffc107'; ctx.lineWidth = 2; ctx.stroke();
        }
        if (settings.text) drawHud(S, ctx, S.W, S.Hh, (pl) => [gX(pl.x, pl.y) + 22, gY(pl.x, pl.y) - parallax(pl.z, sz) - 10]);
    }
    function drawCanopy2D(ctx, x, y, half, ang, colour) {         // modern ram-air wing: rounded rectangle with seven cells
        const hw = half, hc = half * .36, r = Math.min(hc, hw) * .45;
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(-hw + r, -hc); ctx.lineTo(hw - r, -hc); ctx.quadraticCurveTo(hw, -hc, hw, -hc + r); ctx.lineTo(hw, hc - r); ctx.quadraticCurveTo(hw, hc, hw - r, hc);
        ctx.lineTo(-hw + r, hc); ctx.quadraticCurveTo(-hw, hc, -hw, hc - r); ctx.lineTo(-hw, -hc + r); ctx.quadraticCurveTo(-hw, -hc, -hw + r, -hc); ctx.closePath();
        ctx.fillStyle = colour; ctx.fill();
        if (hw > 6) { ctx.beginPath(); for (let c = 1; c < 7; c++) { const px = -hw + 2 * hw * c / 7; ctx.moveTo(px, -hc); ctx.lineTo(px, hc); } ctx.lineWidth = .6; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke(); }
        ctx.lineWidth = .9; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.moveTo(-hw + r, -hc); ctx.lineTo(hw - r, -hc); ctx.lineTo(hw, -hc + r); ctx.lineTo(hw, hc - r); ctx.lineTo(hw - r, hc); ctx.lineTo(-hw + r, hc); ctx.lineTo(-hw, hc - r); ctx.lineTo(-hw, -hc + r); ctx.closePath(); ctx.stroke();
        ctx.restore();
    }
    function drawHud(S, ctx, W, Hh, labelAt) {
        const counts = S.counts || [], lead = leadAlt(S);
        ctx.font = '12px system-ui,sans-serif'; ctx.textBaseline = 'top'; ctx.globalAlpha = 1;
        const rows = [S.phaseName + '  \u00b7  team of ' + S.N + ' (' + S.info.key + ' \u00d7' + S.planes.length + ')',
            'Lead altitude ' + Math.round(lead.z) + ' m  \u00b7  fall ' + Math.round(-lead.vz) + ' m/s  \u00b7  wind ' + S.cfg.wind + ' m/s',
            'In the air ' + (S.N - (counts[ST.WAIT] || 0) - (counts[ST.DONE] || 0) - S.landed + (counts[ST.DONE] || 0) * 0) + '  \u00b7  landed ' + S.landed + ' / ' + S.N];
        const w = 280, h = rows.length * 17 + 10, x = 12, y = Hh - h - 12;
        ctx.fillStyle = 'rgba(15,20,26,.72)'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#fff';
        rows.forEach((r, i) => ctx.fillText(r, x + 8, y + 6 + i * 17));
        S.planes.forEach((pl) => {
            if (!pl.alive) return; const pos = labelAt(pl); if (!pos) return;
            const t = Math.round(pl.z) + ' m  ' + Math.round(pl.speed) + ' m/s';
            ctx.fillStyle = 'rgba(15,20,26,.72)'; ctx.fillRect(pos[0] - 3, pos[1] - 2, ctx.measureText(t).width + 8, 16); ctx.fillStyle = '#fff'; ctx.fillText(t, pos[0] + 1, pos[1]);
        });
        void W;
    }
    function leadAlt(S) {
        const a = S.a; let z = 0, vz = 0, any = false;
        for (let i = 0; i < S.N; i++) { const s = a.state[i]; if (s !== ST.WAIT && s !== ST.DONE && s !== ST.LAND && (!any || a.z[i] < z)) { z = a.z[i]; vz = a.vz[i]; any = true; } }
        return any ? { z: z, vz: vz } : { z: EXIT_ALT, vz: 0 };
    }

    /* ================= 6. 3D renderers ================= */
    /* (a) canvas 3D: the host (view3d) owns the orbit camera and draws the real map as ground; the egg draws on top.
           This follows the leaflet-3d-model-overlay approach: models are data, projected, depth sorted, shaded. */
    function renderC3D(S) {
        const V = V3(); if (!V) return;
        V.frame((ctx, cam) => drawC3D(S, ctx, cam));
    }
    function drawC3D(S, ctx, cam) {
        const V = V3(), dz = V.llToM(S.ll[0], S.ll[1]), ox = dz[0], oy = dz[1], sz = settings.size, a = S.a, N = S.N, F = cam.F, P = [0, 0, 0], Q = [0, 0, 0];
        const proj = (e, n, u, o) => cam.project(e, n, u, o), projNear = (e, n, u, o) => { const ok = cam.project(e, n, u, o); if (ok) o[2] = -o[2]; return ok; };
        const px = (zc, m) => m * F / zc;
        // ground shadows
        for (let p = 0; p < S.planes.length; p++) {
            const pl = S.planes[p]; if (!pl.alive) continue;
            if (!cam.project(ox + pl.x, oy + pl.y, pl.z, P)) continue;
            const s = Math.max(1, 2.6 * sz * P[2] / (F * pl.model.len));
            shadowModel(ctx, pl.model, pose(pl.hdg, 0, pl.bank * .6), s, ox + pl.x, oy + pl.y, proj);
        }
        ctx.fillStyle = 'rgba(0,0,0,.26)';
        for (let i = 0; i < N; i++) {
            const s = a.state[i]; if (s === ST.WAIT || s === ST.DONE) continue;
            if (!cam.project(ox + a.x[i], oy + a.y[i], 0, P)) continue;
            const sf = Math.max(1, sz * P[2] / (F * 1.7)), r = 1.0 * sf * (s >= ST.OPEN ? 1 + 4 * a.cs[i] * (s === ST.LAND ? a.ca[i] : 1) : 1);
            ctx.beginPath();
            for (let q = 0; q < 10; q++) { const an = q / 10 * TAU; if (!cam.project(ox + a.x[i] + Math.cos(an) * r, oy + a.y[i] + Math.sin(an) * r, 0, Q)) break; q ? ctx.lineTo(Q[0], Q[1]) : ctx.moveTo(Q[0], Q[1]); }
            ctx.closePath(); ctx.fill();
        }
        // depth-sorted draw list: people (with canopies) and aircraft, far to near
        const items = S.items || (S.items = []); items.length = 0;
        for (let i = 0; i < N; i++) { const s = a.state[i]; if (s === ST.WAIT || s === ST.DONE) continue; if (cam.project(ox + a.x[i], oy + a.y[i], a.z[i], P)) items.push({ d: P[2], i: i }); }
        for (let p = 0; p < S.planes.length; p++) { const pl = S.planes[p]; if (pl.alive && cam.project(ox + pl.x, oy + pl.y, pl.z, P)) items.push({ d: P[2], pl: pl }); }
        items.sort((p, q) => q.d - p.d);
        const SX = new Float32Array(45);
        for (let q = 0; q < items.length; q++) {
            const it = items[q];
            if (it.pl) {
                const pl = it.pl, s = Math.max(1, 2.6 * sz * it.d / (F * pl.model.len));
                drawModel(ctx, pl.model, pose(pl.hdg, pl.pitch, pl.bank), s, ox + pl.x, oy + pl.y, pl.z, projNear,
                    (ne, nn, nu, e, no, u) => ne * (cam.pos[0] - e) + nn * (cam.pos[1] - no) + nu * (cam.pos[2] - u) > 0);
                continue;
            }
            const i = it.i, s = a.state[i], fade = s === ST.LAND ? a.da[i] : 1; if (fade <= .01) continue;
            const wx = ox + a.x[i], wy = oy + a.y[i], wz = a.z[i], sf = Math.max(1, sz * it.d / (F * 1.7));
            ctx.globalAlpha = fade;
            const bodyPx = F * 1.7 * sf / it.d;
            if (bodyPx < 5) { cam.project(wx, wy, wz, P); ctx.fillStyle = PAL[a.col[i]]; ctx.fillRect(P[0] - 1.4, P[1] - 1.4, 2.8, 2.8); }
            else {
                figureJoints(S, i, S.t); let ok = true;
                for (let j = 0; j < 15; j++) { if (!cam.project(wx + JW[j * 3] * sf, wy + JW[j * 3 + 1] * sf, wz + JW[j * 3 + 2] * sf, P)) { ok = false; break; } SX[j * 3] = P[0]; SX[j * 3 + 1] = P[1]; SX[j * 3 + 2] = P[2]; }
                if (ok) {
                    for (let g = 0; g < 16; g++) SEGD[g] = -(SX[SEGS[g][0] * 3 + 2] + SX[SEGS[g][1] * 3 + 2]) / 2;
                    sortSegs(16); ctx.lineCap = 'round';
                    for (let o = 0; o < 16; o++) {
                        const g = SEGS[SEGO[o]], aa = g[0] * 3, bb = g[1] * 3, zc = (SX[aa + 2] + SX[bb + 2]) / 2;
                        ctx.beginPath(); ctx.moveTo(SX[aa], SX[aa + 1]); ctx.lineTo(SX[bb] + (aa === bb ? .01 : 0), SX[bb + 1]);
                        ctx.strokeStyle = roleColour(g[3], PAL[a.col[i]]); ctx.lineWidth = Math.max(1, 2 * g[2] * sf * F / zc); ctx.stroke();
                    }
                }
            }
            if (s >= ST.OPEN) {
                const cs = a.cs[i] * (s === ST.LAND ? a.ca[i] : 1);
                if (cs > .03) {
                    const sfc = Math.max(sf, 2.4 * sz * it.d / (F * 9)), span = 9 * sfc * cs, chord = 3 * sfc * cs, thick = .9 * sfc * cs, up = 5.5 * sf * (s === ST.LAND ? a.cs[i] : cs) + thick;
                    const hx = Math.sin(a.hdg[i]), hy = Math.cos(a.hdg[i]), rx = hy, ry = -hx;
                    const top = [], bot = []; let ok = true;
                    for (let t = 0; t < 16; t++) {
                        const an = t / 16 * TAU, ce = Math.cos(an) * span / 2, cf = Math.sin(an) * chord / 2, arch = (1 - Math.cos(an) * Math.cos(an) * .6) * thick * .5;
                        if (!cam.project(wx + rx * ce + hx * cf, wy + ry * ce + hy * cf, wz + up + arch, P)) { ok = false; break; } top.push(P[0], P[1]);
                        if (!cam.project(wx + rx * ce + hx * cf, wy + ry * ce + hy * cf, wz + up - thick, P)) { ok = false; break; } bot.push(P[0], P[1]);
                    }
                    if (ok) {
                        if (span * F / it.d > 14) {
                            ctx.strokeStyle = 'rgba(20,20,20,.55)'; ctx.lineWidth = .7; ctx.beginPath();
                            [0, 4, 8, 12].forEach((t) => { ctx.moveTo(bot[t * 2], bot[t * 2 + 1]); cam.project(wx, wy, wz + 1.2 * sf, P); ctx.lineTo(P[0], P[1]); });
                            ctx.stroke();
                        }
                        const poly = (pts, fill) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let t = 2; t < pts.length; t += 2) ctx.lineTo(pts[t], pts[t + 1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
                        poly(bot, 'rgba(0,0,0,.55)'); poly(top, PAL[a.col[i]]); ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.stroke();
                    }
                }
            }
            ctx.globalAlpha = 1;
        }
        if (settings.text) drawHud(S, ctx, cam.W, cam.H, (pl) => cam.project(ox + pl.x, oy + pl.y, pl.z, P) ? [P[0] + 22, P[1] - 10] : null);
    }

    /* (b) three.js: Andrew's Earth free 3D and the standalone page. Lit models when the host says so (overlay.lit),
       otherwise flat-colour materials. People are instanced: capsules for limbs and torso, spheres for helmet, hands, boots,
       a box for the container (rig); canopies are modern ram-air wings (arched, cells, suspension lines). */
    function toGeometry(model, flipY) {                           // polygon models to a flat-shaded, pre-lit geometry
        const T = window.THREE, pos = [], col = [], nor = [];
        const tri = (A, B, C, n, c) => {
            [A, B, C].forEach((p) => { pos.push(p[0], flipY ? -p[1] : p[1], p[2]); nor.push(n[0], flipY ? -n[1] : n[1], n[2]); col.push(c[0], c[1], c[2]); });
        };
        model.polys.forEach((P) => {
            for (let i = 1; i < P.p.length - 1; i++) { if (flipY) tri(P.p[0], P.p[i + 1], P.p[i], P.n, P.c); else tri(P.p[0], P.p[i], P.p[i + 1], P.n, P.c); }
        });
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        return g;
    }
    function ramAirGeo(T) {                                       // 8.4 m span, 2.7 m chord, arched, elliptical planform, airfoil thickness; x = chord (leading edge +x), y = span, z = up
        const NS = 28, NC = 10, span = 8.4, chord = 2.7, pos = [], uv = [], idx = [], W = NC + 1, base = (NS + 1) * W;
        for (let s = 0; s < 2; s++) for (let i = 0; i <= NS; i++) {
            const u = i / NS * 2 - 1, cu = chord * (1 - .28 * u * u), y = u * span / 2, z0 = -1.15 * u * u;
            for (let j = 0; j <= NC; j++) { const v = j / NC, th = s ? .44 * Math.sin(Math.PI * Math.pow(v, .6)) * (1 - .35 * u * u) : 0; pos.push((.5 - v) * cu, y, z0 + th); uv.push(i / NS * 7, v); }
        }
        for (let s = 0; s < 2; s++) for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++) { const a = s * base + i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        return g;
    }
    function cellTexture(T) {                                     // seams between the seven cells, slightly darker leading edge; tinted per canopy
        const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
        const c = cv.getContext('2d'); c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 64);
        c.fillStyle = 'rgba(0,0,0,.38)'; c.fillRect(0, 0, 3, 64); c.fillRect(61, 0, 3, 64);
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 0, 64, 6);
        const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; return t;
    }
    const ACCT = PAL.map((c) => { const n = parseInt(c.slice(1), 16); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => ('0' + Math.round(v * .6).toString(16)).slice(-2)).join(''); });
    function makeMat(T, lit, o) { return lit ? new T.MeshStandardMaterial(Object.assign({ roughness: .62, metalness: .08 }, o)) : new T.MeshBasicMaterial(o); }
    function makePlane(T, model, lit) {                           // body, rotating propellers, navigation lights
        const grp = new T.Group(), parts = { grp: grp, props: [], lights: [], geos: [], mats: [] };
        const geo = toGeometry(model, true), mat = makeMat(T, lit, { vertexColors: true, side: T.DoubleSide, metalness: .25, roughness: .5 });
        grp.add(new T.Mesh(geo, mat)); parts.geos.push(geo); parts.mats.push(mat);
        const dark = new T.MeshBasicMaterial({ color: 0x1b1e22, side: T.DoubleSide }), disc = new T.MeshBasicMaterial({ color: 0x101214, transparent: true, opacity: .16, side: T.DoubleSide, depthWrite: false });
        const bg = new T.BoxGeometry(.05, 1, .16), dg = new T.CircleGeometry(1, 24); parts.geos.push(bg, dg); parts.mats.push(dark, disc);
        (model.props || []).forEach((pp) => {
            const pg = new T.Group(); pg.position.set(pp.x, -pp.y, pp.z);
            for (let k = 0; k < 3; k++) { const b = new T.Mesh(bg, dark); b.scale.y = pp.r * 2; b.rotation.x = k * Math.PI / 3; pg.add(b); }
            const d = new T.Mesh(dg, disc); d.scale.set(pp.r, pp.r, 1); d.rotation.y = Math.PI / 2; pg.add(d); grp.add(pg); parts.props.push(pg);
        });
        const lg = new T.SphereGeometry(.13, 8, 6); parts.geos.push(lg);
        (model.lights || []).forEach((l) => { const m = new T.MeshBasicMaterial({ color: l.c }); parts.mats.push(m); const s = new T.Mesh(lg, m); s.position.set(l.x, -l.y, l.z); s.userData.strobe = l.c === '#ffffff'; grp.add(s); parts.lights.push(s); });
        return parts;
    }
    function init3D(S) {
        const E = E3(), T = window.THREE, o = E.overlay, lit = !!o.lit, lat = S.ll[0], lng = S.ll[1], N = S.N;
        const w0 = o.llToWorld(lat, lng), dla = 100 / 111320, dlo = 100 / (111320 * Math.cos(lat * D2R));
        const we = o.llToWorld(lat, lng + dlo), wn = o.llToWorld(lat + dla, lng);
        const ex = [(we.x - w0.x) / 100, 0, (we.z - w0.z) / 100], en = [(wn.x - w0.x) / 100, 0, (wn.z - w0.z) / 100];
        const u = Math.hypot(ex[0], ex[2]) || 1;
        const g = { group: new T.Group(), update() { } };
        const basis = { o: [w0.x, w0.y, w0.z], ex: ex, en: en, up: [0, u, 0], u: u };
        const geos = [], mats = [], keepG = (x) => { geos.push(x); return x; }, keepM = (x) => { mats.push(x); return x; };
        const pm = keepM(makeMat(T, lit, { side: T.DoubleSide }));
        const segMesh = new T.InstancedMesh(keepG(new T.CylinderGeometry(1, 1, 1, 10, 1, false)), pm, N * 11);
        const ballMesh = new T.InstancedMesh(keepG(new T.SphereGeometry(1, 12, 8)), pm, N * 6);
        const boxMesh = new T.InstancedMesh(keepG(new T.BoxGeometry(1, 1, 1)), pm, N);
        const tex = cellTexture(T); mats.push(tex);
        const cMesh = new T.InstancedMesh(keepG(ramAirGeo(T)), keepM(makeMat(T, lit, { map: tex, side: T.DoubleSide, roughness: .8 })), N);
        const shMesh = new T.InstancedMesh(keepG(new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2)), keepM(new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), N * 2);
        const lineGeo = keepG(new T.BufferGeometry()); lineGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 16 * 3), 3)); lineGeo.setDrawRange(0, 0);
        const lines = new T.LineSegments(lineGeo, keepM(new T.LineBasicMaterial({ color: 0x20242a, transparent: true, opacity: .65 }))); lines.frustumCulled = false;
        const ring = new T.Mesh(keepG(new T.RingGeometry(.88, 1, 32)), keepM(new T.MeshBasicMaterial({ color: 0xffc107, depthTest: false, transparent: true, side: T.DoubleSide }))); ring.renderOrder = 20; ring.visible = false; ring.frustumCulled = false;
        [segMesh, ballMesh, boxMesh, cMesh, shMesh].forEach((m) => {
            m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); g.group.add(m);
            // size the colour buffer from the full instance capacity BEFORE zeroing count: three r128 sizes setColorAt's buffer from m.count (r160 uses instanceMatrix.count), so a zero count left a 0-length buffer and every instance drew black
            m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); m.instanceColor.setUsage(T.DynamicDrawUsage); m.count = 0;
        });
        g.group.add(lines, ring);
        const shadowMat = keepM(new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        const pMeshes = S.planes.map((pl) => {
            const model = SM && SM.build ? SM.build(pl.info.key, 18) : pl.model, pp = makePlane(T, model, lit);
            const sh = new T.Mesh(pp.grp.children[0].geometry, shadowMat); sh.matrixAutoUpdate = false; sh.frustumCulled = false; pp.sh = sh;
            pp.grp.matrixAutoUpdate = false; pp.grp.frustumCulled = false; g.group.add(pp.grp, sh); pp.geos.forEach((x) => geos.push(x)); pp.mats.forEach((x) => mats.push(x)); pp.model = model; return pp;
        });
        o.add(g);
        S.r3 = { E: E, g: g, basis: basis, segMesh: segMesh, ballMesh: ballMesh, boxMesh: boxMesh, cMesh: cMesh, shMesh: shMesh, lines: lines, lineGeo: lineGeo, ring: ring, pMeshes: pMeshes, geos: geos, mats: mats, shadowMat: shadowMat, tmp: new T.Color(), shm: new T.Matrix4() };
    }
    function put3(arr, o, ax, sx, sy, sz, flip, B, e, n, u) {      // columns: model x, (flipped) y, z; translation from east/north/up metres
        const x0 = ax[0], x1 = ax[1], x2 = ax[2], y0 = ax[3] * flip, y1 = ax[4] * flip, y2 = ax[5] * flip, z0 = ax[6], z1 = ax[7], z2 = ax[8];
        const cx = [B.ex[0] * x0 + B.en[0] * x1, B.u * x2, B.ex[2] * x0 + B.en[2] * x1], cy = [B.ex[0] * y0 + B.en[0] * y1, B.u * y2, B.ex[2] * y0 + B.en[2] * y1], cz = [B.ex[0] * z0 + B.en[0] * z1, B.u * z2, B.ex[2] * z0 + B.en[2] * z1];
        arr[o] = cx[0] * sx; arr[o + 1] = cx[1] * sx; arr[o + 2] = cx[2] * sx; arr[o + 3] = 0;
        arr[o + 4] = cy[0] * sy; arr[o + 5] = cy[1] * sy; arr[o + 6] = cy[2] * sy; arr[o + 7] = 0;
        arr[o + 8] = cz[0] * sz; arr[o + 9] = cz[1] * sz; arr[o + 10] = cz[2] * sz; arr[o + 11] = 0;
        arr[o + 12] = B.o[0] + B.ex[0] * e + B.en[0] * n; arr[o + 13] = B.o[1] + B.u * u; arr[o + 14] = B.o[2] + B.ex[2] * e + B.en[2] * n; arr[o + 15] = 1;
    }
    function segMat(arr, o, x0, y0, z0, x1, y1, z1, rad) {         // cylinder along the segment (its y axis), radius rad
        let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; const len = Math.hypot(dx, dy, dz) || 1e-6; dx /= len; dy /= len; dz /= len;
        let ax = 0, ay = 0, az = 1; if (Math.abs(dz) > .9) { ax = 1; az = 0; }
        let bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax; const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
        const cx = dy * bz - dz * by, cy = dz * bx - dx * bz, cz = dx * by - dy * bx;
        arr[o] = bx * rad; arr[o + 1] = by * rad; arr[o + 2] = bz * rad; arr[o + 3] = 0;
        arr[o + 4] = dx * len; arr[o + 5] = dy * len; arr[o + 6] = dz * len; arr[o + 7] = 0;
        arr[o + 8] = cx * rad; arr[o + 9] = cy * rad; arr[o + 10] = cz * rad; arr[o + 11] = 0;
        arr[o + 12] = (x0 + x1) / 2; arr[o + 13] = (y0 + y1) / 2; arr[o + 14] = (z0 + z1) / 2; arr[o + 15] = 1;
    }
    function ballMat(arr, o, x, y, z, r) { arr.fill(0, o, o + 16); arr[o] = arr[o + 5] = arr[o + 10] = r; arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1; }
    const CAN_ROWS = [.1, .35, .6, .85];
    function render3D(S) {
        const E = E3(); if (!E) return;
        const R = S.r3, B = R.basis, o = E.overlay, v = o.view(), cam = v.camera, a = S.a, N = S.N, sz = settings.size, T = window.THREE, col = R.tmp, sun = o.sun || null;
        const fov = (cam && cam.fov) || v.FOV || 45, tanH = Math.tan(fov * D2R / 2), viewH = v.viewH || window.innerHeight || 800, cp = cam.position, tt = S.t;
        const wpos = (e, n, u) => [B.o[0] + B.ex[0] * e + B.en[0] * n, B.o[1] + B.u * u, B.o[2] + B.ex[2] * e + B.en[2] * n];
        const upx = (p) => 2 * Math.hypot(p[0] - cp.x, p[1] - cp.y, p[2] - cp.z) * tanH / viewH;
        const sH = sun && sun.y > .05 ? { e: sun.x / sun.y, n: -sun.z / sun.y } : null, shAmt = sun ? clamp(sun.y * 3, 0, 1) * (sun.k === undefined ? 1 : sun.k) : 0;
        R.shadowMat.opacity = .3 * shAmt; R.shMesh.material.opacity = .32 * shAmt;
        if (sun && sun.y > .05) R.shm.set(1, -sun.x / sun.y, 0, sun.x / sun.y * (B.o[1] + .15), 0, 0, 0, B.o[1] + .15, 0, -sun.z / sun.y, 1, sun.z / sun.y * (B.o[1] + .15), 0, 0, 0, 1);
        for (let p = 0; p < S.planes.length; p++) {
            const pl = S.planes[p], pp = R.pMeshes[p], vis = pl.alive; pp.grp.visible = vis; pp.sh.visible = vis && !!sH && shAmt > .02; if (!vis) continue;
            const wp = wpos(pl.x, pl.y, pl.z), sc = Math.max(1, 2.6 * sz * upx(wp) / (pp.model.len * B.u));
            put3(pp.grp.matrix.elements, 0, pose(pl.hdg, pl.pitch, pl.bank), sc, sc, sc, -1, B, pl.x, pl.y, pl.z);
            pp.grp.updateMatrixWorld(true);
            pp.props.forEach((g, i) => { g.rotation.x = tt * 85 + i * 1.3; });
            pp.lights.forEach((l) => { l.visible = l.userData.strobe ? ((tt * 1.4) % 1) < .12 : true; });
            if (pp.sh.visible) { pp.sh.matrix.multiplyMatrices(R.shm, pp.grp.matrix); pp.sh.updateMatrixWorld(true); }
        }
        let ns = 0, nb = 0, nx = 0, nc = 0, nh = 0, nl = 0, nsh = 0;
        const sa = R.segMesh.instanceMatrix.array, ba = R.ballMesh.instanceMatrix.array, xa = R.boxMesh.instanceMatrix.array, ca = R.cMesh.instanceMatrix.array, ha = R.shMesh.instanceMatrix.array, la = R.lineGeo.attributes.position.array;
        const wj = new Float32Array(45), sel = S.sel | 0, hasSel = S.sel >= 0; let selPos = null;
        for (let i = 0; i < N; i++) {
            const s = a.state[i]; if (s === ST.WAIT || s === ST.DONE) continue;
            const wp = wpos(a.x[i], a.y[i], a.z[i]), sf = Math.max(1, sz * upx(wp) / (1.7 * B.u)), fade = s === ST.LAND ? a.da[i] : 1; if (fade <= .01) continue;
            figureJoints(S, i, tt);
            const AXb = [AX[0], AX[1], AX[2], AX[3], AX[4], AX[5], AX[6], AX[7], AX[8]];
            for (let j = 0; j < 15; j++) { const q = wpos(a.x[i] + JW[j * 3] * sf, a.y[i] + JW[j * 3 + 1] * sf, a.z[i] + JW[j * 3 + 2] * sf); wj[j * 3] = q[0]; wj[j * 3 + 1] = q[1]; wj[j * 3 + 2] = q[2]; }
            const suit = PAL[a.col[i]], sleeve = ACCT[a.col[i]];
            for (let g = 0; g < 16; g++) {
                const sg = SEGS[g], aa = sg[0] * 3, bb = sg[1] * 3, rad = sg[2] * sf * B.u * fade;
                if (sg[0] === sg[1]) { ballMat(ba, nb * 16, wj[aa], wj[aa + 1], wj[aa + 2], rad * (sg[3] === 1 ? 1.08 : 1)); col.set(sg[3] === 2 ? ROLE_COL[2] : sg[3] === 1 ? ROLE_COL[1] : ROLE_COL[3]); R.ballMesh.setColorAt(nb, col); nb++; }
                else { segMat(sa, ns * 16, wj[aa], wj[aa + 1], wj[aa + 2], wj[bb], wj[bb + 1], wj[bb + 2], rad); col.set(sg[3] === 4 ? sleeve : suit); R.segMesh.setColorAt(ns, col); ns++; }
            }
            // container (rig) on the back; the body axes are still in AXb
            put3(xa, nx * 16, AXb, .4 * sf * fade, .3 * sf * fade, .16 * sf * fade, 1, B, a.x[i] + (.2 * AXb[0] + .16 * AXb[6]) * sf, a.y[i] + (.2 * AXb[1] + .16 * AXb[7]) * sf, a.z[i] + (.2 * AXb[2] + .16 * AXb[8]) * sf);
            col.set('#23272d'); R.boxMesh.setColorAt(nx, col); nx++;
            if (hasSel && i === sel) selPos = wpos(a.x[i], a.y[i], a.z[i]);
            let shE = a.x[i], shN = a.y[i];
            if (sH) { shE -= sH.e * a.z[i]; shN -= sH.n * a.z[i]; }
            if (shAmt > .02) { const q = Math.min(1, 1 + 0 * i), r = .9 * sf * fade * q; put3(ha, nsh * 16, [1, 0, 0, 0, 0, -1, 0, 1, 0], r, r, r * 1, 1, B, shE, shN, .12); nsh++; }
            if (s >= ST.OPEN) {
                const cs = (s === ST.LAND ? a.cs[i] * a.ca[i] : a.cs[i]);
                if (s === ST.OPEN && a.tState[i] < a.dur[i] * .45) {          // pilot chute leads the deployment
                    const pc = wpos(a.x[i] + Math.sin(a.hdg[i] + 3.14) * .5 * sf, a.y[i] + Math.cos(a.hdg[i] + 3.14) * .5 * sf, a.z[i] + (2.2 + 4 * a.tState[i]) * sf);
                    ballMat(ba, nb * 16, pc[0], pc[1], pc[2], .32 * sf * B.u); col.set('#ff7a1a'); R.ballMesh.setColorAt(nb, col); nb++;
                }
                if (cs > .02) {
                    const k = sf * cs, fl = s === ST.CANOPY ? clamp(1 - a.z[i] / 14, 0, 1) : s === ST.LAND ? 1 : 0, cx = pose(a.hdg[i], -.12 + fl * .5, a.roll[i] * .5), up = 6.9 * sf * cs;
                    const ce = a.x[i], cn = a.y[i], cu = a.z[i];
                    put3(ca, nc * 16, cx, k, k, k, -1, B, ce, cn, cu + up);
                    col.set(PAL[a.col[i]]); R.cMesh.setColorAt(nc, col); nc++;
                    if (shAmt > .02) { let sE = ce, sN = cn; if (sH) { sE -= sH.e * (cu + up); sN -= sH.n * (cu + up); } const hh = a.hdg[i], rx = 4.2 * k * fade, ry = 1.4 * k * fade, ox = Math.cos(hh), oy = -Math.sin(hh), fx = Math.sin(hh), fy = Math.cos(hh);
                        const O = nsh * 16; ha[O] = (B.ex[0] * ox + B.en[0] * oy) * rx; ha[O + 1] = 0; ha[O + 2] = (B.ex[2] * ox + B.en[2] * oy) * rx; ha[O + 3] = 0; ha[O + 4] = 0; ha[O + 5] = 1; ha[O + 6] = 0; ha[O + 7] = 0;
                        ha[O + 8] = (B.ex[0] * fx + B.en[0] * fy) * ry; ha[O + 9] = 0; ha[O + 10] = (B.ex[2] * fx + B.en[2] * fy) * ry; ha[O + 11] = 0;
                        ha[O + 12] = B.o[0] + B.ex[0] * sE + B.en[0] * sN; ha[O + 13] = B.o[1] + .12; ha[O + 14] = B.o[2] + B.ex[2] * sE + B.en[2] * sN; ha[O + 15] = 1; nsh++; }
                    if (cs > .35) {                                       // suspension lines: four rows each side, canopy underside to the shoulders
                        for (let sd = -1; sd <= 1; sd += 2) for (let r = 0; r < 4; r++) {
                            const cu2 = 2.7 * (1 - .28 * .48), lx = (.5 - CAN_ROWS[r]) * cu2, ly = sd * 2.9, lz = -.55;
                            const e = ce + (lx * cx[0] + ly * cx[3] + lz * cx[6]) * k, n2 = cn + (lx * cx[1] + ly * cx[4] + lz * cx[7]) * k, uu = cu + up + (lx * cx[2] + ly * cx[5] + lz * cx[8]) * k;
                            const p1 = wpos(e, n2, uu), jj = sd > 0 ? 3 : 4;
                            la[nl * 3] = p1[0]; la[nl * 3 + 1] = p1[1]; la[nl * 3 + 2] = p1[2]; nl++; la[nl * 3] = wj[jj * 3]; la[nl * 3 + 1] = wj[jj * 3 + 1]; la[nl * 3 + 2] = wj[jj * 3 + 2]; nl++;
                        }
                    }
                }
            }
        }
        R.segMesh.count = ns; R.ballMesh.count = nb; R.boxMesh.count = nx; R.cMesh.count = nc; R.shMesh.count = nsh; R.lineGeo.setDrawRange(0, nl); R.lineGeo.attributes.position.needsUpdate = true;
        [R.segMesh, R.ballMesh, R.boxMesh, R.cMesh, R.shMesh].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
        if (selPos) { R.ring.visible = true; R.ring.position.set(selPos[0], selPos[1], selPos[2]); R.ring.quaternion.copy(cam.quaternion); R.ring.scale.setScalar(upx(selPos) * 18); } else R.ring.visible = false;
        o.invalidate();
    }
    function dispose3D(S) {
        const R = S.r3; if (!R) return;
        try { const E = E3() || R.E; E.overlay.remove(R.g); E.overlay.invalidate(); } catch (e) { /* ignore */ }
        try { [R.segMesh, R.ballMesh, R.boxMesh, R.cMesh, R.shMesh].forEach((m) => m.dispose()); } catch (e) { /* ignore */ }
        R.geos.forEach((x) => x.dispose && x.dispose()); R.mats.forEach((x) => x.dispose && x.dispose());
        R.g.group.clear(); S.r3 = null;
    }

    /* previews for a model viewer: kind 'plane' (key = aircraft key), 'diver' (key = belly, dive, track, hang, stand, flare) or 'canopy'.
       Returns { group, update(t), dispose() }; the group uses plain three coordinates (x east, y up, z south), metres. */
    function preview3d(kind, key, lit) {
        const T = window.THREE; if (!T) return null;
        const group = new T.Group(), geos = [], mats = [];
        if (kind === 'plane') {
            const model = SM && SM.build ? SM.build(key, 18) : planeModel(key), pp = makePlane(T, model, lit);
            group.add(pp.grp); pp.geos.forEach((x) => geos.push(x)); pp.mats.forEach((x) => mats.push(x));
            pp.grp.rotation.set(0, Math.PI / 2, 0);                  // nose to the east
            return { group: group, model: model, update(t) { pp.props.forEach((g, i) => { g.rotation.x = t * 85 + i; }); pp.lights.forEach((l) => { l.visible = l.userData.strobe ? ((t * 1.4) % 1) < .12 : true; }); }, dispose() { geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose()); } };
        }
        const cm = makeMat(T, lit, { side: T.DoubleSide }), cg = [new T.CylinderGeometry(1, 1, 1, 12), new T.SphereGeometry(1, 14, 10), new T.BoxGeometry(1, 1, 1)];
        geos.push(cg[0], cg[1], cg[2]); mats.push(cm);
        const meshes = [], mk = (g, c) => { const m = new T.Mesh(g, makeMat(T, lit, { color: c, side: T.DoubleSide })); m.matrixAutoUpdate = false; mats.push(m.material); group.add(m); return m; };
        const suit = PAL[5];
        for (let g = 0; g < 16; g++) { const sg = SEGS[g]; meshes.push(mk(sg[0] === sg[1] ? cg[1] : cg[0], sg[3] === 4 ? ACCT[5] : sg[3] ? ROLE_COL[sg[3]] : suit)); }
        const rig = mk(cg[2], '#23272d');
        let can = null, cmat = null, lineMesh = null;
        if (kind === 'canopy' || key === 'hang') {
            const tex = cellTexture(T); cmat = makeMat(T, lit, { map: tex, color: PAL[0], side: T.DoubleSide, roughness: .8 }); const g = ramAirGeo(T); geos.push(g); mats.push(cmat, tex);
            can = new T.Mesh(g, cmat); group.add(can);
            const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(new Float32Array(16 * 3), 3)); geos.push(lg); lineMesh = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x20242a })); mats.push(lineMesh.material); group.add(lineMesh);
        }
        const wk = { belly: [1, 0, 0, 0, 0, 0], dive: [0, 1, 0, 0, 0, 0], track: [0, 0, 1, 0, 0, 0], hang: [0, 0, 0, 1, 0, 0], stand: [0, 0, 0, 0, 1, 0], flare: [0, 0, 0, 0, 0, 1] }[key] || [1, 0, 0, 0, 0, 0];
        const pitches = { belly: 0, dive: -1.1, track: -.55, hang: 1.45, stand: 1.5, flare: 1.45 }, up = key === 'hang' || key === 'stand' || key === 'flare';
        const tmp = new Float32Array(16);
        return {
            group: group, update(t) {
                WT.set(wk); BS.yaw = Math.PI / 2; BS.pitch = key === 'canopy' ? 1.45 : (pitches[key] || 0); BS.roll = 0; BS.amp = 1; BS.tum = 0;
                if (kind === 'canopy') { WT.set([0, 0, 0, 1, 0, 0]); }
                blendJoints(t, 1.3);
                const hy = up || kind === 'canopy' ? 1.0 : 0, J = (j) => [JW[j * 3], JW[j * 3 + 2] + hy, -JW[j * 3 + 1]];
                for (let g = 0; g < 16; g++) {
                    const sg = SEGS[g], A = J(sg[0]), Bq = J(sg[1]), m = meshes[g];
                    if (sg[0] === sg[1]) { ballMat(tmp, 0, A[0], A[1], A[2], sg[2] * (sg[3] === 1 ? 1.08 : 1)); } else segMat(tmp, 0, A[0], A[1], A[2], Bq[0], Bq[1], Bq[2], sg[2]);
                    m.matrix.fromArray(tmp); m.matrixWorldNeedsUpdate = true; m.updateMatrixWorld(true);
                }
                const X = [AX[0], AX[2] , -AX[1]], Y = [AX[3], AX[5], -AX[4]], Z = [AX[6], AX[8], -AX[7]], c = [.2 * X[0] + .16 * Z[0], .2 * X[1] + .16 * Z[1] + hy, .2 * X[2] + .16 * Z[2]];
                tmp.set([X[0] * .4, X[1] * .4, X[2] * .4, 0, Y[0] * .3, Y[1] * .3, Y[2] * .3, 0, Z[0] * .16, Z[1] * .16, Z[2] * .16, 0, c[0], c[1], c[2], 1]); rig.matrix.fromArray(tmp); rig.updateMatrixWorld(true);
                if (can) {
                    const cy = hy + 6.9; can.position.set(0, cy, 0); can.rotation.set(-Math.PI / 2, 0, 0);
                    const p = lineMesh.geometry.attributes.position.array; let n = 0;
                    for (let sd = -1; sd <= 1; sd += 2) for (let r = 0; r < 4; r++) {
                        const lx = (.5 - CAN_ROWS[r]) * 2.34, ly = sd * 2.9, lz = -.55;
                        p[n++] = lx; p[n++] = cy + lz; p[n++] = -ly;
                        const j = sd > 0 ? 3 : 4; p[n++] = JW[j * 3]; p[n++] = JW[j * 3 + 2] + hy; p[n++] = -JW[j * 3 + 1];
                    }
                    lineMesh.geometry.attributes.position.needsUpdate = true;
                }
            }, dispose() { geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose && x.dispose()); }
        };
    }

    /* ================= 7. sound (off by default; starts from the Launch click) ================= */
    const snd = {
        ctx: null, nodes: null, last: 0, lastOpen: 0,
        start() {
            if (this.ctx) return;
            try {
                const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
                const c = new AC(), out = c.createGain(); out.gain.value = .5; out.connect(c.destination);
                const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), dg = c.createGain();
                o1.type = o2.type = 'sawtooth'; o1.frequency.value = 52; o2.frequency.value = 55.5; lp.type = 'lowpass'; lp.frequency.value = 240; dg.gain.value = 0;
                o1.connect(lp); o2.connect(lp); lp.connect(dg); dg.connect(out); o1.start(); o2.start();
                const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
                const ns = c.createBufferSource(); ns.buffer = nb; ns.loop = true;
                const bp = c.createBiquadFilter(), wg = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = .6; wg.gain.value = 0;
                ns.connect(bp); bp.connect(wg); wg.connect(out); ns.start();
                this.ctx = c; this.nodes = { out: out, o1: o1, o2: o2, dg: dg, wg: wg, nb: nb, bp: bp };
            } catch (e) { this.ctx = null; }
        },
        update(S) {
            if (!this.ctx) return;
            const c = this.ctx, n = this.nodes, cn = S.counts || [], fall = ((cn[ST.EXIT] || 0) + (cn[ST.FREE] || 0) + (cn[ST.HOLD] || 0) + (cn[ST.BREAK] || 0)) / S.N;
            let planes = 0; S.planes.forEach((p) => { if (p.alive) planes++; });
            n.dg.gain.setTargetAtTime(planes ? .05 : 0, c.currentTime, .3); n.wg.gain.setTargetAtTime(.1 * fall, c.currentTime, .3);
            if (S.evOpen > this.lastOpen && c.currentTime - this.last > .15) {
                this.last = c.currentTime; this.lastOpen = S.evOpen;
                const b = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); b.buffer = n.nb; f.type = 'lowpass'; f.frequency.value = 1400;
                g.gain.setValueAtTime(.18, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .35); b.connect(f); f.connect(g); g.connect(n.out); b.start(c.currentTime, Math.random()); b.stop(c.currentTime + .4);
            }
        },
        stop() { if (!this.ctx) return; try { this.ctx.close(); } catch (e) { /* ignore */ } this.ctx = null; this.nodes = null; this.lastOpen = 0; }
    };

    /* ================= 8. launch / stop / API ================= */
    let running = false, raf = 0, token = 0, scene = null, finalStats = null, finalProf = null;
    const toast = (m, i) => { try { AEH.showToast(m, i || 'fa-parachute-box'); } catch (e) { /* ignore */ } };
    function stopOthers() {
        try {
            const defs = (window.AE_EGGS && window.AE_EGGS.defs) || [];
            defs.forEach((d) => {
                if (d.key === 'skydive' || !/dogfight|raid|car/i.test(d.key)) return;
                const api = d.api && d.api(); if (api && api.isRunning && api.isRunning()) (api.stop || api.die).call(api);
            });
        } catch (e) { /* ignore */ }
    }
    function setRenderer(S, kind) {
        if (S.kind === kind) return;
        if (S.cv) { try { S.cv.remove(); } catch (e) { /* ignore */ } S.cv = null; }
        if (S.r3) dispose3D(S);
        S.kind = kind; S.t3 = kind !== 'canvas2d';
        if (kind === 'canvas2d') init2D(S); else if (kind === 'three') init3D(S);
    }
    function renderScene(S) {
        const k = kindNow(); if (k !== S.kind) setRenderer(S, k);
        if (k === 'canvas2d') render2D(S); else if (k === 'three') render3D(S); else renderC3D(S);
    }
    function sampleProfile(S) {
        if (S.t < S.nextSample) return; S.nextSample = S.t + .5;
        const a = S.a, P = S.prof; let mn = 1e9, mx = 0, sum = 0, n = 0;
        for (let i = 0; i < S.N; i++) { const s = a.state[i]; if (s > ST.WAIT && s < ST.LAND) { const z = a.z[i]; if (z < mn) mn = z; if (z > mx) mx = z; sum += z; n++; } }
        let zp = 0; S.planes.forEach((p) => { if (p.alive && p.z > zp) zp = p.z; });
        P.t.push(+S.t.toFixed(1)); const none = S.landed > 0 ? 0 : null;   // nobody airborne yet (before the first exit) is no data, not 0 m; after landing 0 m is right
        P.zmax.push(n ? mx : none); P.zmin.push(n ? mn : none); P.zmean.push(n ? sum / n : none); P.zplane.push(zp);
    }
    let lastRun = null, lastEnd = 0;
    function disposeRenderers(S) {
        if (S.cv) { try { S.cv.remove(); } catch (e) { /* ignore */ } S.cv = null; }
        if (S.r3) dispose3D(S);
    }
    function advanceTo(S, t) { while (S.t < t && !S.done) simStep(S, H); }
    /* starts a scene (after the camera is in place); t0 > 0 fast-forwards, used by the timeline */
    function beginScene(ll, cfg, t0, paused, sel) {
        const my = ++token; running = true; cancelAnimationFrame(raf);
        scene = buildScene(ll, cfg); lastRun = { ll: ll, cfg: cfg };
        scene.paused = !!paused; scene.sel = sel === undefined ? -1 : sel;
        if (t0 > 0) advanceTo(scene, t0);
        setRenderer(scene, kindNow());
        if (settings.sound) snd.start();
        const capped = scene.N < settings.crowd;
        status((paused ? 'Paused: ' : 'Running: ') + scene.N + ' divers' + (capped ? ' (limited by the aircraft)' : '') + (SM ? '' : ' \u00b7 models file missing, simple shapes'));
        let last = performance.now(), acc = 0;
        const tick = (now) => {
            if (my !== token || !scene) return;
            const t0m = performance.now(), S = scene;
            const dt = Math.min(.05, (now - last) / 1000); last = now;
            if (!S.paused) acc += dt * settings.speed; else acc = 0;
            let steps = 0;
            while (acc >= H && steps < MAXSTEPS) { simStep(S, H); acc -= H; steps++; if (S.done) break; }
            if (steps >= MAXSTEPS) acc = 0;
            renderScene(S);
            snd.update(S);
            if (my !== token || !scene) return;
            status((S.paused ? 'Paused \u00b7 ' : '') + S.phaseName + ': ' + S.landed + ' of ' + S.N + ' landed');
            if (S.done) { lastEnd = S.t; endScene('Everyone is down and the aircraft have left. Press Launch to run again, or drag the timeline'); return; }
            const ms = performance.now() - t0m; S.frameMs += ms; S.frames++; if (ms > S.frameMax) S.frameMax = ms;
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
    }
    async function launch() {
        if (running) return;
        let ll;
        if (settings.dz === 'pick') {
            if (!picked) { open(); setPick(true); toast('Click the map to choose the drop zone, then press Launch'); return; }
            ll = picked.slice();
        } else if (V3()) { ll = V3().targetLL(); } else if (AEH.targetLL && E3()) { ll = AEH.targetLL(); } else { const c = map.getCenter(); ll = [c.lat, c.lng]; }
        running = true; const my = ++token; open(); stopOthers();
        try {
            status('Travelling to the drop zone\u2026');
            await AEH.goTo(ll, { zoom: VIEW.zoom, range: VIEW.range, pitch: VIEW.pitch, frame: true });
            if (my !== token) return;
            beginScene(ll, Object.assign({}, settings), 0, false);
        } catch (err) {
            teardown(); status('Could not start: ' + (err && err.message || err));
            toast('Formation Skydivers could not start', 'fa-triangle-exclamation');
        }
    }
    /* timeline: rebuild the same jump (same seed) and fast-forward to t, keeping the pause state and selection */
    function seek(t) {
        t = Math.max(0, t);
        if (scene) { const S = scene; disposeRenderers(S); beginScene(S.ll, S.cfg, t, S.paused, S.sel); }
        else if (lastRun) { stopOthers(); beginScene(lastRun.ll, lastRun.cfg, t, true, -1); }
    }
    function pause(on) { if (scene) { scene.paused = on === undefined ? !scene.paused : !!on; } return scene ? scene.paused : false; }
    function setSpeed(v) { settings.speed = clamp(+v || 1, .25, 8); put('speed', settings.speed); try { const el = $('speed'); el.value = Math.min(8, Math.max(1, settings.speed)); $('speed-val').textContent = settings.speed + '\u00d7'; } catch (e) { /* ignore */ } }
    const STNAME = ['Waiting', 'Exit', 'Freefall', 'Formation', 'Breakoff', 'Opening', 'Under canopy', 'Landing', 'Down'];
    function obj(kind, i) {
        const S = scene; if (!S) return null;
        if (kind === 'plane') { const p = S.planes[i]; return p ? { x: p.x, y: p.y, z: p.z, vh: p.speed, vz: p.vx === undefined ? 0 : -(p.state === 'leave' ? 9 : 0), hdg: p.hdg, label: 'Jump plane ' + (i + 1), state: p.alive ? (p.state === 'run' ? 'Jump run' : 'Leaving') : 'Gone', alive: p.alive } : null; }
        const a = S.a; if (i < 0 || i >= S.N) return null;
        const st = a.state[i];
        return { x: a.x[i], y: a.y[i], z: a.z[i], vh: Math.hypot(a.vx[i] - S.w.x, a.vy[i] - S.w.y), vz: a.vz[i], hdg: a.hdg[i], label: 'Jumper ' + (i + 1), state: STNAME[st], alive: st > ST.WAIT && st < ST.DONE, phase: S.phaseName, canopy: a.cs[i] };
    }
    function snapshot(S) { return S ? stats(S) : null; }
    function teardown() {
        token++; cancelAnimationFrame(raf); raf = 0;
        if (scene) {
            finalStats = snapshot(scene); finalProf = scene.prof; lastEnd = scene.t;
            if (scene.cv) { try { scene.cv.remove(); } catch (e) { /* ignore */ } }
            dispose3D(scene); scene = null;
        }
        snd.stop(); running = false;
        try { V3() && AEH.view3d.invalidate(); } catch (e) { /* ignore */ }
    }
    function endScene(msg) { teardown(); status(msg); }
    function stop() { if (!running) return; teardown(); status('Stopped. Press Launch to run again'); }
    function stats(S) {
        S = S || scene; if (!S) return finalStats;
        const c = Array.from(S.counts || new Int32Array(9));
        return {
            crowd: S.N, t: +S.t.toFixed(2), tr: +(S.t - S.tMean).toFixed(2), phase: S.phaseName, mode: S.kind === 'canvas2d' ? '2d' : '3d', kind: S.kind, planes: S.planes.filter((p) => p.alive).length,
            counts: { wait: c[0], exit: c[1], free: c[2], hold: c[3], breakoff: c[4], opening: c[5], canopy: c[6], landing: c[7], done: c[8] },
            landed: S.landed, opened: S.opened, slotErr: +S.maxErr.toFixed(2), slotErrBeforeBreakoff: S.errBeforeBreak == null ? null : +S.errBeforeBreak.toFixed(2),
            frameMsAvg: S.frames ? +(S.frameMs / S.frames).toFixed(2) : 0, frameMsMax: +S.frameMax.toFixed(2)
        };
    }
    function enuToLl(S, e, n) { return [S.ll[0] + n / 111320, S.ll[1] + e / (111320 * Math.cos(S.ll[0] * D2R))]; }
    function focusObjects() {
        const S = scene; if (!S) return [];
        const out = [];
        S.planes.forEach((p, i) => { if (p.alive) out.push({ id: 'plane' + i, name: 'Jump plane ' + (i + 1), ll: enuToLl(S, p.x, p.y), kind: 'aircraft' }); });
        for (let i = 0; i < S.N && out.length < 14; i++) { const st = S.a.state[i]; if (st > ST.WAIT && st < ST.DONE) out.push({ id: 'diver' + i, name: 'Skydiver ' + (i + 1), ll: enuToLl(S, S.a.x[i], S.a.y[i]), kind: 'person' }); }
        return out;
    }

    window.SkydiveEgg = {
        version: 1, open, close, isOpen, launch, stop, die: stop,
        isRunning: () => running,
        focusObjects: focusObjects,
        profile: () => scene ? scene.prof : finalProf,
        pause: pause, isPaused: () => !!(scene && scene.paused), seek: seek, restart: () => seek(0), setSpeed: setSpeed, speed: () => settings.speed,
        time: () => scene ? scene.t : lastEnd, obj: obj, count: () => scene ? { divers: scene.N, planes: scene.planes.length } : lastRun ? { divers: 0, planes: 0 } : null,
        pick2d(x, y) {
            const S = scene; if (!S || !S.v || S.kind !== 'canvas2d') return -1; const V = S.v, a = S.a; let best = -1, bd = 22;
            for (let i = 0; i < S.N; i++) { const st = a.state[i]; if (st <= ST.WAIT || st >= ST.DONE) continue; const gx = V.x0 + (a.x[i] * V.cb + a.y[i] * V.sb) * V.k, gy = V.y0 + (a.x[i] * V.sb - a.y[i] * V.cb) * V.k - parallax(a.z[i], settings.size), d = Math.hypot(gx - x, gy - y); if (d < bd) { bd = d; best = i; } }
            return best;
        },
        select: (i) => { if (scene) scene.sel = i; }, selected: () => scene ? scene.sel : -1, hasRun: () => !!lastRun, origin: () => scene ? scene.ll : lastRun ? lastRun.ll : null,
        preview3d: preview3d, models: () => (SM && SM.aircraftInfo ? SM.aircraftInfo.map((a) => ({ key: a.key, name: a.name })) : []),
        debug: {
            stats: () => stats(), scene: () => scene,
            // test aid: run the simulation without drawing; returns the stats
            advance(seconds) { const S = scene; if (!S) return null; for (let q = 0; q < seconds / H && !S.done; q++) simStep(S, H); return stats(S); },
            // test aid: build a scene without a renderer and run it to the end
            headless(cfg, seconds) {
                const S = buildScene([-42.88, 147.33], Object.assign({}, settings, cfg || {}));
                for (let q = 0; q < (seconds || 600) / H && !S.done; q++) simStep(S, H);
                return stats(S);
            }
        }
    };
})();

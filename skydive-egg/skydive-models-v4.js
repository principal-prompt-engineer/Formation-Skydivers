/* =====================================================================================================
   skydive-egg/skydive-models.js  -  Formation Skydivers egg: models and formations (data only).
   Loaded by the egg on first launch. Sets window.SkydiveModels. Nothing runs at load except building
   the tables below. Original generic models: no real liveries, operators or registrations.

   Model format (leaflet-3d-model-overlay convention): metres, nose +x, right side +y, up +z.
   model = { name, len, span, polys: [ { p: [[x,y,z],...], n: [nx,ny,nz] (outward), c: [r,g,b] 0..1 } ] }
   Every polygon is convex and carries its own outward normal, so renderers never recompute it.
   ===================================================================================================== */
(function () {
    'use strict';
    const SM = window.SkydiveModels = { version: 1 };

    /* ---------- tiny vector helpers ---------- */
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

    /* A solid is described by "loops" (cross-sections with the same point count). loft() turns them into
       faces: quads between neighbouring loops plus the two end caps. Boxes, extruded outlines, fuselages
       and nacelles are all lofts. emit() orients every face away from the solid's centre. */
    function loft(loops) {
        const faces = [], n = loops[0].length;
        for (let i = 0; i < loops.length - 1; i++) {
            for (let j = 0; j < n; j++) {
                const k = (j + 1) % n;
                faces.push([loops[i][j], loops[i][k], loops[i + 1][k], loops[i + 1][j]]);
            }
        }
        faces.push(loops[0].slice()); faces.push(loops[loops.length - 1].slice());
        return faces;
    }
    function dedupe(f) {
        const o = [];
        for (let i = 0; i < f.length; i++) {
            const a = f[i], b = f[(i + 1) % f.length];
            if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 1e-6) o.push(a);
        }
        return o;
    }
    function emit(model, faces, col) {
        let c = [0, 0, 0], k = 0;
        faces.forEach((f) => f.forEach((p) => { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; k++; }));
        c = [c[0] / k, c[1] / k, c[2] / k];
        faces.forEach((f0) => {
            const f = dedupe(f0);
            if (f.length < 3) return;
            const n0 = cross(sub(f[1], f[0]), sub(f[2], f[0]));
            if (Math.hypot(n0[0], n0[1], n0[2]) < 1e-9) return;
            let m = [0, 0, 0];
            f.forEach((p) => { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; });
            m = [m[0] / f.length, m[1] / f.length, m[2] / f.length];
            const p = dot(n0, sub(m, c)) < 0 ? f.slice().reverse() : f;
            model.polys.push({ p: p, n: unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))), c: col });
        });
    }
    const boxLoops = (x0, x1, y0, y1, z0, z1) => [x0, x1].map((x) => [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]]);
    const slab = (outline, z0, z1) => [z0, z1].map((z) => outline.map((p) => [p[0], p[1], z]));      // horizontal: outline in xy
    const fin = (outline, y0, y1) => [y0, y1].map((y) => outline.map((p) => [p[0], y, p[1]]));       // vertical: outline in xz
    const ell = (x, y0, z0, w, h, n) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.push([x, y0 + w * Math.cos(a), z0 + h * Math.sin(a)]); } return o; };

    /* ---------- generic high-wing jump aircraft ---------- */
    const C = { body: hex('#eef1f4'), belly: hex('#c9d0d8'), wing: hex('#dde3ea'), engine: hex('#57616c'), prop: hex('#252a30'), accent: hex('#d9731a'), stripe: hex('#2f6aa8') };
    function aircraft(name, s, seg) {
        seg = seg || 8;
        const m = { name: name, len: s.len, span: s.span, polys: [], props: [], lights: [] };
        const L = s.len, x0 = L / 2;
        // fuselage stations: [fraction from nose, width scale, height scale, centre z offset]
        const st = [[0, .10, .12, -.05], [.05, .55, .60, -.03], [.14, .90, .90, 0], [.26, 1, 1, 0], [.60, 1, 1, 0], [.80, .62, .70, s.upsweep * .5], [1, .14, .20, s.upsweep]];
        emit(m, loft(st.map((q) => ell(x0 - q[0] * L, 0, s.zc + q[3], s.w * q[1], s.h * q[2], seg))), C.body);
        // belly strip (darker) under the middle of the fuselage
        emit(m, loft([x0 - .22 * L, x0 - .62 * L].map((x) => [[x, -s.w * .55, s.zc - s.h * .98], [x, s.w * .55, s.zc - s.h * .98], [x, s.w * .5, s.zc - s.h * .75], [x, -s.w * .5, s.zc - s.h * .75]])), C.belly);
        // wing: two straight tapered slabs (one per side)
        const wx = x0 - s.wingAt * L, c0 = s.chord, c1 = s.chord * .72, b = s.span / 2, wz = s.zc + s.h * s.wingHigh;
        [1, -1].forEach((sd) => {
            emit(m, loft(slab([[wx + c0 / 2, 0], [wx + c1 / 2, sd * b], [wx - c1 / 2, sd * b], [wx - c0 / 2, 0]], wz - .09, wz + .09)), C.wing);
        });
        // engines
        s.engines.forEach((e) => {
            const ex = wx + c0 / 2 + e.fwd, ez = e.z === undefined ? wz - .35 : e.z;
            emit(m, loft([ex, ex - e.len * .3, ex - e.len].map((x, i) => ell(x, e.y, ez, e.r * (i === 2 ? .7 : 1), e.r * (i === 2 ? .7 : 1), Math.max(8, seg)))), C.engine);
            m.props.push({ x: ex + .06, y: e.y, z: ez, r: e.r * 2.6 });
            emit(m, loft([ex + .02, ex + .1].map((x) => ell(x, e.y, ez, e.r * 2.6, e.r * 2.6, 10))), C.prop);
        });
        // tail: horizontal stabiliser (two slabs), fin
        const tx = -x0 + s.tailAt, tz = s.zc + s.upsweep + (s.tTail ? s.finH : .05);
        [1, -1].forEach((sd) => {
            emit(m, loft(slab([[tx + s.tchord / 2, 0], [tx + s.tchord / 2 - .35, sd * s.tspan / 2], [tx - s.tchord / 2 - .1, sd * s.tspan / 2], [tx - s.tchord / 2, 0]], tz - .05, tz + .05)), C.wing);
        });
        const fz0 = s.zc + s.upsweep;
        emit(m, loft(fin([[tx + s.tchord / 2 + .5, fz0], [tx - s.tchord / 2 - .1, fz0], [tx - s.tchord / 2 - .5, fz0 + s.finH], [tx + s.tchord / 2 - .5, fz0 + s.finH]], -.09, .09)), C.accent);
        // plain stripe on the fuselage sides (generic, not a livery)
        [1, -1].forEach((sd) => {
            const y = sd * s.w * 1.0;
            emit(m, loft([x0 - .2 * L, x0 - .66 * L].map((x) => [[x, y, s.zc + s.h * .12], [x, y * 1.01, s.zc + s.h * .12], [x, y * 1.01, s.zc - s.h * .08], [x, y, s.zc - s.h * .08]])), C.stripe);
        });
        m.lights.push({ x: wx - c1 / 2, y: -b, z: wz, c: '#ff2a2a' }, { x: wx - c1 / 2, y: b, z: wz, c: '#2aff5a' }, { x: tx - s.tchord / 2 - .3, y: 0, z: fz0 + s.finH, c: '#ffffff' });
        // jump door on the left side (dark opening, generic)
        emit(m, loft([x0 - .46 * L, x0 - .66 * L].map((x) => [[x, -s.w * 1.012, s.zc + s.h * .55], [x, -s.w * 1.012, s.zc - s.h * .5], [x, -s.w * 1.0, s.zc - s.h * .5], [x, -s.w * 1.0, s.zc + s.h * .55]])), hex('#1b2128'));
        return m;
    }
    const wingEng = (ys, len, r, fwd) => ys.map((y) => ({ y: y, len: len, r: r, fwd: fwd }));
    const SPECS = {
        caravan: ['Caravan-type single turboprop', { len: 11.5, span: 15.9, w: .75, h: .8, zc: 0, upsweep: .35, wingAt: .30, chord: 1.9, wingHigh: .85, engines: [{ y: 0, len: 1.6, r: .4, fwd: 2.3, z: .0 }], tailAt: 1.2, tchord: 1.3, tspan: 5.6, finH: 2.1, tTail: false }],
        twinotter: ['Twin-turboprop utility', { len: 15.8, span: 19.8, w: .95, h: 1.0, zc: 0, upsweep: .5, wingAt: .36, chord: 2.0, wingHigh: .9, engines: wingEng([-3.7, 3.7], 3.4, .45, .9), tailAt: 1.4, tchord: 1.5, tspan: 6.3, finH: 2.9, tTail: true }],
        porter: ['Single-turboprop STOL', { len: 10.9, span: 15.1, w: .7, h: .85, zc: 0, upsweep: .3, wingAt: .34, chord: 1.6, wingHigh: .85, engines: [{ y: 0, len: 1.9, r: .42, fwd: 2.0, z: .0 }], tailAt: 1.1, tchord: 1.2, tspan: 5.0, finH: 1.9, tTail: false }],
        large: ['Large four-engine transport', { len: 29.8, span: 40.4, w: 1.7, h: 1.8, zc: 0, upsweep: 1.5, wingAt: .40, chord: 4.6, wingHigh: .9, engines: wingEng([-11.5, -5.2, 5.2, 11.5], 4.2, .6, 1.2), tailAt: 2.5, tchord: 3.2, tspan: 14.5, finH: 5.4, tTail: true }]
    };
    const AIR = {}; Object.keys(SPECS).forEach((k) => { AIR[k] = aircraft(SPECS[k][0], SPECS[k][1], 8); });
    SM.build = (k, seg) => aircraft(SPECS[k][0], SPECS[k][1], seg || 8);   // higher segment counts for the lit 3D view
    SM.aircraft = AIR;
    SM.aircraftInfo = [
        { key: 'caravan', name: 'Cessna 208 Caravan (single turboprop)', speed: 45, cap: 16 },
        { key: 'twinotter', name: 'Twin Otter (twin turboprop)', speed: 40, cap: 22 },
        { key: 'porter', name: 'Pilatus Porter', speed: 40, cap: 10 },
        { key: 'large', name: 'Large jump plane (big-way transport)', speed: 55, cap: 100 }
    ];

    /* ---------- a skydiver, belly to earth: head +x, back +z, arms and legs spread ---------- */
    (function () {
        const m = { name: 'diver', len: 1.8, span: 1.6, polys: [] };
        const suit = [1, 1, 1], dark = [.32, .32, .34], skin = [.85, .85, .85];
        emit(m, loft(boxLoops(-.30, .30, -.22, .22, -.11, .11)), suit);                               // torso
        emit(m, loft(boxLoops(.32, .54, -.09, .09, -.08, .10)), dark);                               // helmet
        [1, -1].forEach((sd) => {
            const leg = [[-.28, sd * .06, -.07], [-.28, sd * .20, -.07], [-.28, sd * .20, .07], [-.28, sd * .06, .07]];
            const legEnd = [[-.98, sd * .30, -.06], [-.98, sd * .44, -.06], [-.98, sd * .44, .06], [-.98, sd * .30, .06]];
            emit(m, loft([leg, legEnd]), suit);
            const arm = [[.22, sd * .20, -.06], [.22, sd * .28, -.06], [.22, sd * .28, .06], [.22, sd * .20, .06]];
            const armEnd = [[.62, sd * .72, -.05], [.62, sd * .82, -.05], [.62, sd * .82, .05], [.62, sd * .72, .05]];
            emit(m, loft([arm, armEnd]), suit);
            emit(m, loft(boxLoops(.62, .72, sd > 0 ? .72 : -.86, sd > 0 ? .86 : -.72, -.04, .04)), skin);   // hands
        });
        SM.diver = m;
    })();

    /* ---------- formations: { key, name, minN, maxN, make(n) -> [{x,y,phase}] } ----------
       Slot offsets in metres in the formation frame (x = along the jump run, y = to the left), centre at 0,0.
       phase = ring or row index (the egg breaks outer phases off first). make(n) always returns exactly n slots.
       A formation sequence returns its first stage as the array and all stages on `.stages` (with `.names`). */
    const SP = 1.9;                                 // grip-to-grip spacing in metres
    function centre(a) {
        let cx = 0, cy = 0;
        a.forEach((p) => { cx += p.x; cy += p.y; });
        cx /= a.length; cy /= a.length;
        a.forEach((p) => { p.x -= cx; p.y -= cy; });
        return a;
    }
    function rings(n, sp, r0, middle) {
        const out = []; let left = n, k = 0, r = r0;
        if (middle && left > 0) { out.push({ x: 0, y: 0, phase: 0 }); left--; k = 1; }
        while (left > 0) {
            const cap = Math.max(3, Math.floor(2 * Math.PI * r / sp)), m = Math.min(cap, left), off = (k % 2) * Math.PI / m;
            for (let i = 0; i < m; i++) { const a = off + 2 * Math.PI * i / m; out.push({ x: r * Math.cos(a), y: r * Math.sin(a), phase: k }); }
            left -= m; r += sp * .95; k++;
        }
        return out;
    }
    const mkStar = (n) => centre(n <= 16 ? rings(n, SP, Math.max(SP * 1.1, n * SP / (2 * Math.PI)), false) : rings(n, SP, SP, true));
    const mkDiamond = (n) => {
        let m = 0; while (2 * m * m + 2 * m + 1 < n) m++;
        const pts = [];
        for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) { const d = Math.abs(i) + Math.abs(j); if (d <= m) pts.push({ x: i * SP, y: j * SP, phase: d, a: Math.atan2(j, i) }); }
        pts.sort((p, q) => p.phase - q.phase || p.a - q.a);
        return centre(pts.slice(0, n).map((p) => ({ x: p.x, y: p.y, phase: p.phase })));
    };
    const mkLine = (n) => {
        const W = Math.max(3, Math.ceil(Math.sqrt(n * 1.5))), out = [];
        for (let i = 0; i < n; i++) { const r = Math.floor(i / W), c = i % W; out.push({ x: (c + (r % 2 ? .5 : 0)) * SP, y: r * SP * .87, phase: r }); }
        return centre(out);
    };
    const mkDonut = (n) => centre(rings(n, SP, SP * 2.0, false));
    const mkBig = (n) => {
        const sp = 2.5, R = Math.ceil(Math.sqrt(n)) + 2, pts = [];
        for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) { const x = sp * (q + r / 2), y = sp * (Math.sqrt(3) / 2) * r; pts.push({ x: x, y: y, d: Math.hypot(x, y) }); }
        pts.sort((a, b) => a.d - b.d);
        return centre(pts.slice(0, n).map((p) => ({ x: p.x, y: p.y, phase: Math.floor(p.d / sp) })));
    };
    const mkSeq = (n) => { const st = [mkStar(n), mkDiamond(n), mkLine(n)], a = st[0].slice(); a.stages = st; a.names = ['Star', 'Diamond', 'Line']; return a; };
    SM.formations = [
        { key: 'star', name: 'Star', minN: 4, maxN: 16, make: mkStar },
        { key: 'diamond', name: 'Diamond', minN: 9, maxN: 16, make: mkDiamond },
        { key: 'line', name: 'Line / snowflake', minN: 4, maxN: 200, make: mkLine },
        { key: 'donut', name: 'Accordion / donut', minN: 12, maxN: 40, make: mkDonut },
        { key: 'bigway', name: 'Big-way', minN: 50, maxN: 200, make: mkBig },
        { key: 'sequence', name: 'Sequence (star, diamond, line)', minN: 8, maxN: 24, make: mkSeq }
    ];

    /* ---------- people: skeleton keyframes ----------
       Body frame in metres: x = head direction, y = right, z = back (belly faces -z). Hip joint at the origin.
       Each key lists the right side; the left side is mirrored (y -> -y) by the egg.
       belly = relaxed arched "frog" freefall, dive = head-down streamlined, track = arms swept back, legs apart,
       hang = upright under canopy, hands up on the toggles, stand = on the ground, flare = legs forward, hands down. */
    SM.human = { height: 1.7, keys: {
        belly: { chest: [.42, 0, .02], head: [.64, 0, .12], sh: [.42, .20, 0], elb: [.46, .47, .04], hand: [.80, .46, .10], hp: [0, .10, 0], kn: [-.30, .30, -.04], ft: [-.66, .24, .30] },
        dive:  { chest: [.42, 0, 0], head: [.62, 0, .02], sh: [.42, .20, 0], elb: [.22, .27, -.04], hand: [.00, .24, -.05], hp: [0, .09, 0], kn: [-.43, .10, 0], ft: [-.86, .09, .02] },
        track: { chest: [.42, 0, 0], head: [.64, 0, .10], sh: [.42, .20, 0], elb: [.20, .36, -.02], hand: [-.10, .44, 0], hp: [0, .10, 0], kn: [-.44, .20, 0], ft: [-.88, .30, .02] },
        hang:  { chest: [.42, 0, 0], head: [.64, 0, .05], sh: [.42, .20, 0], elb: [.34, .30, -.14], hand: [.66, .22, -.18], hp: [0, .10, 0], kn: [-.40, .11, -.14], ft: [-.78, .12, -.26] },
        stand: { chest: [.42, 0, 0], head: [.64, 0, .03], sh: [.42, .20, 0], elb: [.18, .25, 0], hand: [-.04, .24, .02], hp: [0, .10, 0], kn: [-.43, .11, 0], ft: [-.86, .11, 0] },
        flare: { chest: [.42, 0, 0], head: [.62, 0, 0], sh: [.42, .20, 0], elb: [.18, .26, -.10], hand: [0, .26, -.18], hp: [0, .10, 0], kn: [-.36, .11, -.30], ft: [-.70, .12, -.52] }
    } };

    SM.palette = ['#e63946', '#f4a261', '#2a9d8f', '#3d5a80', '#e9c46a', '#8338ec', '#06d6a0', '#118ab2'];
})();

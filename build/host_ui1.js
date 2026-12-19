/* ===== Host UI part 1: view controls from track-view-controls, adapted to the canvas 3D camera ===== */
(function () {
'use strict';
var S = SDV, $ = S.$, lm = S.lm, V3 = S.V3, PF = S.PF, savePF = S.savePF, clamp = S.clamp, D = S.D;
var mode2D = true, tw = null, follow = -1;
var IN = {lx:0,ly:0,mx:0,my:0,zoom:0}, MODES = ['cube','earth','drone','off'], NAMES = {cube:'View cube',earth:'Orbit',drone:'Fly',bar:'Buttons',off:'Mouse only'};
var ctlMode = 'cube', padSync = [], cubeObj = null, easeId = 0;
try { ctlMode = localStorage.getItem('ctlm2') || 'cube'; } catch (e) {}
if (MODES.indexOf(ctlMode) < 0) ctlMode = 'cube';
var T3 = { min: 3, max: 250000 };
/* camera adapter: the same shape as a MapLibre map, over the orbit camera (bearing = compass direction the camera looks, pitch from straight down) */
var camMap = (function () {
  var L = new Set(), lb = -1, lp = -1, o = V3.orb;
  var api = {
    getBearing: function () { return ((o.bearing % 360) + 360) % 360; },
    getPitch: function () { return o.pitch; },
    getMaxPitch: function () { return 87.1; },
    setBearing: function (b) { tw = null; easeId++; o.bearing = b; V3.touch(); },
    setPitch: function (p) { tw = null; easeId++; o.pitch = Math.max(2.9, Math.min(87.1, p)); V3.touch(); },
    easeTo: function (op) { tw = null; var id = ++easeId, b0 = api.getBearing(), p0 = api.getPitch(), d = op.duration || 600, t0 = performance.now(), db = op.bearing === undefined ? 0 : ((op.bearing - b0 + 540) % 360) - 180;
      var step = function (now) { if (id !== easeId) return; var k = Math.min(1, (now - t0) / d), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        if (op.bearing !== undefined) o.bearing = b0 + db * e; if (op.pitch !== undefined) o.pitch = Math.max(2.9, Math.min(87.1, p0 + (op.pitch - p0) * e)); V3.touch(); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step); },
    on: function (t, f) { if (t === 'move') L.add(f); }, off: function (t, f) { L.delete(f); },
    tick: function () { if (!L.size) return; var b = api.getBearing(), p = api.getPitch(); if (Math.abs(b - lb) > .01 || Math.abs(p - lp) > .01) { lb = b; lp = p; L.forEach(function (f) { f(); }); } }
  };
  return api;
})();
S.cubeSync = function () { camMap.tick(); };
/* ---------- orientation cube (verbatim from the skill) ---------- */
function createOrientationCube(map, host) {
  if (!document.getElementById('oc-css')) {
    var st0 = document.createElement('style'); st0.id = 'oc-css';
    st0.textContent = `
.oc-box{position:relative;width:146px;height:146px;perspective:420px;cursor:grab;touch-action:none;user-select:none}
.oc-cube{position:absolute;left:43px;top:43px;width:60px;height:60px;transform-style:preserve-3d}
.oc-face{position:absolute;width:60px;height:60px;display:grid;grid-template:12px 1fr 12px/12px 1fr 12px;backface-visibility:hidden;background:#d5d9df;border:1px solid #6c7686}
.oc-z{display:flex;align-items:center;justify-content:center;font:700 10px system-ui,sans-serif;color:#3a424e;cursor:pointer;box-shadow:inset 0 0 0 .5px rgba(80,90,105,.55)}
.oc-z.k,.oc-z.e{background:linear-gradient(135deg,#e6e9ee,#c4cad3)}
.oc-z.c{background:linear-gradient(135deg,#eef0f3,#cfd4db)}
.oc-z.hl{background:#8ab8f2!important;color:#102a4c}
.oc-f-s{transform:translateZ(30px)}.oc-f-n{transform:rotateY(180deg) translateZ(30px)}
.oc-f-e{transform:rotateY(90deg) translateZ(30px)}.oc-f-w{transform:rotateY(-90deg) translateZ(30px)}
.oc-f-t{transform:rotateX(90deg) translateZ(30px)}.oc-f-b{transform:rotateX(-90deg) translateZ(30px)}
.oc-ring{position:absolute;left:-35px;top:-35px;width:130px;height:130px;box-sizing:border-box;border-radius:50%;border:15px solid rgba(46,54,70,.88);transform:rotateX(90deg) translateZ(-30px);cursor:ew-resize}
.oc-ring b{position:absolute;width:20px;height:20px;margin:-10px;line-height:20px;text-align:center;font:800 16px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 2px #000;cursor:pointer}
.oc-ring b:hover{color:#8ab8f2}
.oc-ring b:nth-child(1){left:50%;top:-8px}.oc-ring b:nth-child(2){left:calc(100% + 8px);top:50%}
.oc-ring b:nth-child(3){left:50%;top:calc(100% + 8px)}.oc-ring b:nth-child(4){left:-8px;top:50%}`;
    document.head.appendChild(st0);
  }
  const NB = {s:{n:'FRONT', up:'t', dn:'b', lf:'w', rt:'e'}, n:{n:'BACK', up:'t', dn:'b', lf:'e', rt:'w'}, e:{n:'RIGHT', up:'t', dn:'b', lf:'s', rt:'n'},
    w:{n:'LEFT', up:'t', dn:'b', lf:'n', rt:'s'}, t:{n:'TOP', up:'n', dn:'s', lf:'w', rt:'e'}, b:{n:'BOTTOM', up:'s', dn:'n', lf:'w', rt:'e'}};
  const FROM = {s:0, w:90, n:180, e:270};
  const box = document.createElement('div'), cube = document.createElement('div'), ring = document.createElement('div');
  box.className = 'oc-box'; cube.className = 'oc-cube'; ring.className = 'oc-ring';
  [['N', 0], ['E', 90], ['S', 180], ['W', 270]].forEach(([t, b]) => { const l = document.createElement('b'); l.textContent = t; l.dataset.b = b; ring.appendChild(l); });
  cube.appendChild(ring);
  for (const f in NB) {
    const face = document.createElement('div'); face.className = 'oc-face oc-f-' + f;
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
      const set = [f]; if (r < 0) set.push(NB[f].up); if (r > 0) set.push(NB[f].dn); if (c < 0) set.push(NB[f].lf); if (c > 0) set.push(NB[f].rt);
      const z = document.createElement('div'); z.className = 'oc-z ' + (r === 0 && c === 0 ? 'c' : r === 0 || c === 0 ? 'e' : 'k');
      z.dataset.k = set.sort().join('');
      if (r === 0 && c === 0) z.textContent = NB[f].n; face.appendChild(z);
    }
    cube.appendChild(face);
  }
  box.appendChild(cube); host.appendChild(box);
  function viewFor(key) {
    if (key === 'b') return null;
    const side = [...key].filter(x => FROM[x] !== undefined); let bearing = map.getBearing();
    if (side.length) { let sx = 0, sy = 0; side.forEach(f => { sx += Math.sin(FROM[f] * Math.PI / 180); sy += Math.cos(FROM[f] * Math.PI / 180); }); bearing = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360; }
    return [bearing, key.includes('t') ? (side.length ? 50 : 0) : 80];
  }
  const sync = () => { cube.style.transform = 'rotateX(' + (map.getPitch() - 90) + 'deg) rotateY(' + map.getBearing() + 'deg)'; };
  map.on('move', sync); sync();
  let st = null, moved = false, ringDrag = false;
  const hl = (k, on) => cube.querySelectorAll('.oc-z').forEach(z => { if (z.dataset.k === k) z.classList.toggle('hl', on); });
  box.addEventListener('mouseover', e => { const z = e.target.closest('.oc-z'); if (z) hl(z.dataset.k, true); });
  box.addEventListener('mouseout', e => { const z = e.target.closest('.oc-z'); if (z) hl(z.dataset.k, false); });
  box.addEventListener('pointerdown', e => { st = [e.clientX, e.clientY]; moved = false; ringDrag = !!e.target.closest('.oc-ring'); box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => {
    if (!st) return; const dx = e.clientX - st[0], dy = e.clientY - st[1]; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true; if (!moved) return; st = [e.clientX, e.clientY];
    map.setBearing(map.getBearing() + dx * .6);
    if (!ringDrag) map.setPitch(Math.max(0, Math.min(map.getMaxPitch(), map.getPitch() - dy * .5)));
  });
  box.addEventListener('pointerup', e => {
    if (st && !moved) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el && el.dataset.b !== undefined) map.easeTo({bearing:+el.dataset.b, duration:600});
      else if (el && el.classList.contains('oc-z')) { const v = viewFor(el.dataset.k); if (v) map.easeTo({bearing:v[0], pitch:Math.min(map.getMaxPitch(), v[1]), duration:650}); }
    }
    st = null;
  });
  return {destroy() { map.off('move', sync); box.remove(); }};
}

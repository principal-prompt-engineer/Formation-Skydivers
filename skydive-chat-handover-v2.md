# Formation Skydivers: chat handover v2

Next build number: **v5** (never reuse v4). Supersedes handover v1.

## 1. What changed since v1 (build v4)
First session with a **real browser**: Playwright + Chromium (SwiftShader WebGL), three **r128** as the page loads it. Every item was found by rendering and looking, then fixed by cause.

| # | Found in a real render | Cause | Fix (file) |
|---|---|---|---|
| 1 | Divers and canopies drew **black** in the 3D scene | three r128 `setColorAt` sizes its buffer from `mesh.count`; code set `count = 0` first, so `instanceColor` was a 0-length buffer. Node tests used three 0.160, which sizes it differently, so they passed | egg: colour buffer allocated at full capacity before `count = 0` |
| 2 | Free 3D camera showed only ground | camera ~1 km up; aircraft/jumpers at 2300-4000 m | host: **auto-frame** (3D) fits aircraft-on-run + jumpers; user drag/wheel/sticks take over; **Free** button re-enables. Egg launch passes `frame: true` to `goTo` |
| 3 | 2D: exit was a smear, 16-way star a ~25 px clump | fixed zoom 15 while the action spans 20-400 m | host: **2D auto-frame** (continuous zoom 14-19.5, centred on where sprites are drawn, i.e. compensating the egg's altitude parallax); map `zoomSnap` .25 to .05 |
| 4 | Profile chart: lowest/average lines at 0 m before the first exit, then a ramp to 4000 m | sampler pushed 0 when nobody was airborne | sampler pushes `null` before first exit; chart skips nulls (0 m after landing is kept) |
| 5 | Follow cameras slow to settle (~9 s under SwiftShader) | easing was per frame (k = .18) | now time-based (`1-exp(-dt*rate)`) |

Realism changes (decided, not asked):
- **Exit pace:** groups now leave 100-140 m of aircraft travel apart (about 2.5-4 s at Twin Otter speed), was 45-70 m (1.2-1.7 s). Within a group: 0.09 s and 1.6 m lateral, unchanged. Slot error before breakoff improved (big-way 1.94 to 1.11 m).
- **Scale:** default "Formation scale (visual)" 4x to **2x**. Measured: 1x gives 1.8 m neighbour spacing and 5 m radius for a 16-way star (realistic); 4x was ~3x real size. Auto-zoom keeps 2x readable. Saved user settings override the default.
- Build label in the status bar: `Build v4-2026-12-19`.

## 2. Verified in this session
- Real Chromium render, no console errors apart from the harmless "GPU stall due to ReadPixels" warning: boot, Launch, 2D, 2D-to-3D, follow aircraft/jumper, jumper stepping, model viewer (plane, diver, canopy), pause/seek/replay, 8x speed.
- Interaction: drag takes over in 2D and 3D; Free re-enables; wheel takes over in 3D.
- Node tests on **r128**: t1 (7 setups, all land, error before breakoff 0.29-1.11 m), t7, t10, t11, all `errs []`.
- Build reproduces: packaged `build.py` output is byte-identical to the shipped page (sha 2db2676ccc74).

## 3. NOT verified / known issues
- **Ground imagery is synthetic.** The sandbox blocks Esri/OSM, so tile loading with `crossOrigin='anonymous'`, the real look of the satellite ground, haze, and the grey placeholder while the zoom-18 mosaic loads (cosmetic) are unseen.
- Frame rate on real GPUs and at 200 divers; SwiftShader is slow.
- Sound (WebAudio), Nominatim search, Locate me, phone/touch layout, light/dark look, leaflet-rotate with a rotated map, keyboard-only use.
- Inside Andrew's Earth (hub, hotkey, `stopEggs` exemption, flat 3D): `index.html` and `earth3d.js` still not provided.
- When the whole 400 m exit string is framed in 3D, jumpers are small (~8 px; "Size on screen" floor is 10 px). Consider a closer default pitch or framing per group.
- 3D: the line-of-sight between the exit string and the ground is long; no altitude cue (no ground shadow marks at 4000 m).
- Auto-frame uses a fit radius of `0.5*bbox diagonal * 2.7 + 60` m (3D) and a 25 m minimum radius (2D); tune after seeing real imagery.
- Old known issues from v1 still apply: `obj('plane').vz` placeholder; labels overlay uses the Esri reference URL for every base map; Pick-on-map only in 2D; canvas-3D fallback has no realism upgrades; the jumper readout "Canopy" row is opening fraction.

## 4. Files
| File | Note |
|---|---|
| `formation-skydivers-v4.html` | standalone page, sha 2db2676ccc74 |
| `skydive-egg-v4.js` | sha 638410612b43 |
| `skydive-models-v4.js` | content unchanged from v3, versioned name |
| `skydive-build-v4.zip` | build/, tests/, render/ (Playwright harness), skydive-egg/ |

## 5. Render harness (how to look at it)
`render/pw.py` + `render/shoot.py`. Needs `pip install playwright`, Chromium, and `render/vendor` with `npm i three@0.128.0 leaflet@1.9.4 leaflet-rotate@0.2.8`. Launch args: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --disable-gpu-compositing` (**the last one is required**: without it screenshots hang once the egg runs). Libraries and tiles are served by request interception. Use `SkydiveEgg.pause(true)` + `SkydiveEgg.seek(t)`, then wait (auto-frame eases; software GL is slow), then screenshot. Never `pkill -f chrome` (it kills your own shell); use `pkill -x chrome`.

## 6. Working agreements
- You can see your work: render in headless Chromium, scrub to the frame being fixed, look at it. Do not guess or ask the user to describe it.
- Debug the cause; do not rebuild. Decide and document; run tests after each change; say plainly what was and was not verified.

## 7. Next steps
1. Real-browser look by Andrew (real tiles), then tune framing and sprite size.
2. Apply the two outside edits in Andrew's Earth and run the spec test plan there.
3. 3D readability of the exit string (closer default framing, altitude cue).
4. Exit variants if wanted: flat vs floater groups, per-plane stagger for big-ways.

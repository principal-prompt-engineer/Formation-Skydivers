skydive-build-v4: sources and tests for Formation Skydivers (build v4).
build/        host page pieces + build.py (assembles build/out.html from ../skydive-egg/*-v4.js; paths are relative)
tests/        Node scripts. Install in tests/: npm i three@0.128.0 jsdom leaflet@1.9.4 leaflet-rotate@0.2.8
              (three is pinned to r128 because that is what the page loads; r160 hid the instanceColor bug)
render/       real-browser harness (Playwright + Chromium SwiftShader). See render/shoot.py
              NOTE: launch needs --disable-gpu-compositing or screenshots hang once the egg runs.
skydive-egg/  skydive-egg-v4.js, skydive-models-v4.js

const {w,errs,setMode}=require('./h.js');const E=w.SkydiveEgg;
const s=E.debug.headless({formation:'bigway',aircraft:'large',planes:4,crowd:200},900);console.log('bigway errBB',s.slotErrBeforeBreakoff);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const cv=()=>w.document.querySelectorAll('.sd-canvas').length;
 for(let r=0;r<3;r++){ E.launch(); await sleep(150); const a=E.isRunning(); E.debug.advance(40); await sleep(100); const st=E.debug.stats(); E.stop(); console.log('2D run',r,a,st.mode,st.phase,'canvases after stop',cv(),'running',E.isRunning()); }
 // run to the end in 2D
 E.launch(); await sleep(100); E.debug.advance(100); const m=Date.now(); while(E.isRunning()&&Date.now()-m<20000){E.debug.advance(5);await sleep(30);} console.log('ended by itself',!E.isRunning(),JSON.stringify(E.debug.stats()));
 // 3D
 setMode('free'); E.launch(); await sleep(150); E.debug.advance(70); await sleep(100);
 const sc=E.debug.scene(); console.log('3D',sc&&sc.t3,'groups',w.Earth3D.overlay.groups.length,'dCount',sc.r3.dMesh.count,'cCount',sc.r3.cMesh.count,'plane0 matrix finite',sc.r3.pMeshes[0].matrix.elements.every(Number.isFinite));
 E.debug.advance(30); await sleep(80); console.log('after more',sc.r3&&sc.r3.dMesh.count,sc.r3&&sc.r3.cMesh.count);
 setMode('off'); await sleep(150); console.log('mode switch -> running',E.isRunning(),'groups',w.Earth3D.overlay.groups.length);
 setMode('free'); E.launch(); await sleep(100); E.stop(); console.log('3D stop groups',w.Earth3D.overlay.groups.length,E.isRunning());
 console.log('focus',E.focusObjects().length,'errs',errs);
 process.exit(0);
})();

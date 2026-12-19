const {w,errs,setMode}=require('./h.js');const E=w.SkydiveEgg;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const T=w.THREE;
w.Earth3D.overlay.lit=true;w.Earth3D.overlay.sun={x:.4,y:.8,z:-.3};w.Earth3D.overlay.view=()=>({camera:Object.assign(new T.PerspectiveCamera(50,1.4,1,100000),{}),viewH:700});
w.Earth3D.overlay.view().camera.position.set(0,2500,2500);
const cam=new T.PerspectiveCamera(50,1.4,1,100000);cam.position.set(0,2500,2500);cam.updateMatrixWorld();
w.Earth3D.overlay.view=()=>({camera:cam,viewH:700});
(async()=>{setMode('free');E.launch();await sleep(150);
 for(const adv of [20,25,15,20,30,40]){E.debug.advance(adv);await sleep(60);}
 const sc=E.debug.scene();const R=sc.r3;console.log('kind',sc.kind,'seg',R.segMesh.count,'ball',R.ballMesh.count,'box',R.boxMesh.count,'canopy',R.cMesh.count,'shadow',R.shMesh.count,'lineverts',R.lineGeo.drawRange.count,'finite',[R.segMesh,R.cMesh,R.boxMesh,R.shMesh].every(m=>m.instanceMatrix.array.slice(0,m.count*16).every(Number.isFinite)));
 E.select(2);E.debug.advance(1);await sleep(50);console.log('ring',R.ring.visible,'obj',JSON.stringify(E.obj('diver',2)).slice(0,120));
 E.pause(true);const t0=E.time();await sleep(150);console.log('paused holds',E.time()===t0,E.isPaused());
 E.seek(50);await sleep(100);console.log('seek ->',E.time().toFixed(1),E.debug.stats().kind,'sel',E.selected());
 E.pause(false);E.debug.advance(400);await sleep(300);console.log('ended',!E.isRunning());E.seek(30);await sleep(100);console.log('replay after end',E.isRunning(),E.time().toFixed(1),E.isPaused());
 const pv=E.preview3d('plane','twinotter',true),pd=E.preview3d('diver','belly',true),pc=E.preview3d('canopy','',true),ph=E.preview3d('diver','hang',true);
 [pv,pd,pc,ph].forEach(p=>p.update(1.2));console.log('previews',pv.group.children.length,pd.group.children.length,pc.group.children.length);
 E.stop();console.log('groups',w.Earth3D.overlay.groups.length,'errs',errs);process.exit(0)})();

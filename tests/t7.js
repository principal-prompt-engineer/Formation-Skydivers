const {w,calls,setV3,setBearing}=require('./h2.js');const E=w.SkydiveEgg;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
process.on('unhandledRejection',e=>{console.log('REJ',e);process.exit(1)});
(async()=>{
 const set=(id,v)=>{const el=w.document.getElementById('sd-'+id);if(el.type==='checkbox'){el.checked=v;el.dispatchEvent(new w.Event('change'))}else{el.value=v;el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input'))}};
 set('text',true);set('crowd',20);
 E.launch();await sleep(100);
 for(const [lab,b,v3] of [['2d',0,false],['2d rot 40',40,false],['3d canvas',0,true],['back 2d',0,false]]){setBearing(b);setV3(v3);for(let k=0;k<6;k++){E.debug.advance(9);await sleep(40)}console.log(lab,E.debug.stats().kind,E.debug.stats().phase,'strokes',calls.stroke|0,'fills',calls.fill|0);}
 E.debug.advance(300);await sleep(200);console.log('end',E.isRunning(),JSON.stringify(E.debug.stats()).slice(0,100));
 const pr=E.profile();console.log('profile pts',pr.t.length,Math.round(pr.zmax[10]),Math.round(pr.zmin[60]));
 process.exit(0)})();

const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
let html=fs.readFileSync(require('path').join(__dirname,'../build/out.html'),'utf8');
const L=fs.readFileSync('node_modules/leaflet/dist/leaflet.js','utf8'),R=fs.readFileSync('node_modules/leaflet-rotate/dist/leaflet-rotate-src.js','utf8');
html=html.replace(/<script src="[^"]*leaflet\.min\.js"><\/script>/,()=>'<script>'+L+'</script>').replace(/<script src="[^"]*leaflet-rotate[^"]*"><\/script>/,()=>'<script>'+R+'</script>').replace(/<script src="[^"]*three[^"]*"><\/script>/,'').replace(/<link[^>]*>/g,'');
const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e.stack||e.message).slice(0,400)));vc.on('error',e=>errs.push(String(e)));
const THREE=require('three');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,url:'http://localhost/',beforeParse(w){
 const ctx=new Proxy({}, {get:(t,k)=>k==='measureText'?()=>({width:50}):k==='canvas'?{}:(()=>ctx),set:()=>true});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;
 Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return 1000}});Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{get(){return 600}});
 w.HTMLElement.prototype.getBoundingClientRect=function(){return{left:0,top:0,width:1000,height:600,right:1000,bottom:600}};
 w.ResizeObserver=class{observe(){}};w.HTMLDialogElement.prototype.showModal=function(){};w.Image=class{set src(v){}};
 const T=Object.assign({},THREE);T.WebGLRenderer=class{constructor(){this.calls=0;this.pr=1}setPixelRatio(v){this.pr=v}getPixelRatio(){return this.pr}setSize(){}render(){this.calls++;w.__renders=this.calls}};
 w.THREE=T;}});
const w=dom.window,sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(600);const E=w.SkydiveEgg,$=s=>w.document.querySelector(s);
 console.log('boot errs',errs.length,errs[0]||'','THREE gl',!!w.SDV.V3.gl);
 $('#sd-go').click();await sleep(300);E.debug.advance(30);await sleep(100);
 $('#vtog').click();await sleep(150);E.debug.advance(40);await sleep(300);
 console.log('3D kind',E.debug.stats().kind,'renders',w.__renders,'cgl shown',$('#cgl').style.display);
 const sc=E.debug.scene();console.log('canopy',sc.r3&&sc.r3.cMesh.count);
 $('[data-cam=plane]').click();await sleep(100);console.log('follow',JSON.stringify(w.SDV.V3.follow));
 $('[data-cam=jumper]').click();await sleep(100);console.log('follow',JSON.stringify(w.SDV.V3.follow),'hud',!$('#hud').hidden);
 $('#c-next').click();await sleep(300);console.log('hud text',$('#hud').textContent.slice(0,80));
 for(const m of ['dusk','night','day']){[...w.document.querySelectorAll('#rail button')].find(b=>b.dataset.s==='settings').click();[...w.document.querySelectorAll('#lseg button')].find(b=>b.dataset.lt===m).click();await sleep(50)}
 E.pause(true);const line=$('#t-line');line.value='45';line.dispatchEvent(new w.Event('change'));await sleep(150);console.log('seek',E.time().toFixed(1),'paused',E.isPaused());
 [...w.document.querySelectorAll('#rail button')].find(b=>b.dataset.s==='models').click();
 for(const m of ['plane|twinotter','diver|belly','diver|hang','canopy|']){[...w.document.querySelectorAll('#modbody [data-m]')].find(b=>b.dataset.m===m).click();await sleep(120);console.log('viewer',m,w.SDV.V3.inViewer())}
 $('#modback').click();await sleep(50);console.log('viewer closed',!w.SDV.V3.inViewer());
 $('#vtog').click();await sleep(100);console.log('back to 2D',E.debug.stats().kind);
 E.pause(false);E.debug.advance(400);await sleep(300);$('#t-play').click();await sleep(200);console.log('replay from end',E.isRunning());
 console.log('errs',errs);process.exit(0)})();

const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
let html=fs.readFileSync(require('path').join(__dirname,'../build/out.html'),'utf8');
const L=fs.readFileSync('node_modules/leaflet/dist/leaflet.js','utf8'),R=fs.readFileSync('node_modules/leaflet-rotate/dist/leaflet-rotate-src.js','utf8');
html=html.replace(/<script src="[^"]*leaflet\.min\.js"><\/script>/,()=>'<script>'+L+'</script>').replace(/<script src="[^"]*leaflet-rotate[^"]*"><\/script>/,()=>'<script>'+R+'</script>').replace(/<link[^>]*>/g,'');
const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e.stack||e.message).slice(0,300)));vc.on('error',e=>errs.push(String(e)));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,url:'http://localhost/',beforeParse(w){
 const ctx=new Proxy({}, {get:(t,k)=>k==='measureText'?()=>({width:50}):k==='canvas'?{}:(()=>ctx),set:()=>true});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;
 Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return 1000}});Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{get(){return 600}});
 w.HTMLElement.prototype.getBoundingClientRect=function(){return{left:0,top:0,width:1000,height:600,right:1000,bottom:600}};
 w.ResizeObserver=class{observe(){}};w.HTMLDialogElement.prototype.showModal=function(){};w.Image=class{set src(v){}};}});
const w=dom.window,sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(500);const E=w.SkydiveEgg,$=s=>w.document.querySelector(s);
 console.log('boot errs',errs.length,errs[0]||'');
 $('#sd-go').click();await sleep(300);E.debug.advance(40);await sleep(100);console.log('2d',E.debug.stats().kind,E.isRunning());
 $('#vtog').click();await sleep(100);E.debug.advance(30);await sleep(200);console.log('after toggle',E.debug.stats().kind,'pad children',$('#pad').children.length,'cube',!!$('.oc-box'));
 for(const m of ['earth','drone','off','cube']){[...w.document.querySelectorAll('#rail button')][2].click();[...w.document.querySelectorAll('#cseg button')].find(b=>b.dataset.c===m).click();await sleep(50)}
 $('#vtog').click();await sleep(100);E.debug.advance(20);await sleep(150);console.log('back',E.debug.stats().kind);
 w.document.querySelector('#rail button[data-s=map]').click();[...w.document.querySelectorAll('#mapbody [data-l]')].find(b=>b.dataset.l==='osm').click();[...w.document.querySelectorAll('#mapbody [data-l]')].find(b=>b.dataset.l==='sat').click();
 E.debug.advance(400);await sleep(500);console.log('end',E.isRunning(),'chart svg',!!$('#chart svg')||$('#chart').innerHTML.slice(0,40));
 console.log('errs',errs);process.exit(0)})();

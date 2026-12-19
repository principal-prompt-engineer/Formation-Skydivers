const {JSDOM}=require('jsdom');const fs=require('fs');
const dom=new JSDOM('<!doctype html><body><div id="map"></div></body>',{pretendToBeVisual:true,runScripts:'outside-only'});
const w=dom.window;w.THREE=require('three');
const calls={};const ctx=new Proxy({}, {get:(t,k)=>{if(k==='measureText')return()=>({width:50});return(...a)=>{calls[k]=(calls[k]||0)+1}},set:()=>true});
w.HTMLCanvasElement.prototype.getContext=()=>ctx;
const mapEl=w.document.getElementById('map');mapEl.getBoundingClientRect=()=>({width:1000,height:700});
w.L={latLng:(a,b)=>({lat:a,lng:b}),circleMarker:()=>({addTo(){return this}})};
const proj=(ll,z)=>{const s=256*Math.pow(2,z);return {x:(ll.lng+180)/360*s,y:(1-Math.log(Math.tan(ll.lat*Math.PI/180)+1/Math.cos(ll.lat*Math.PI/180))/Math.PI)/2*s,subtract(o){return{x:this.x-o.x,y:this.y-o.y}}}};
let bearing=0;
const map={getContainer:()=>mapEl,getCenter:()=>({lat:-42.88,lng:147.33}),getZoom:()=>15,getSize:()=>({x:1000,y:700}),project:proj,getBearing:()=>bearing,on(){},off(){},removeLayer(){}};
let v3on=false;const P3=[0,0,0];
const view3d={active:()=>v3on,targetLL:()=>[-42.88,147.33],llToM:(la,ln)=>[(ln-147.33)*111320*Math.cos(42.88*Math.PI/180),(la+42.88)*111320],invalidate(){},
 frame(fn){const cam={W:1000,H:700,F:700/2/Math.tan(25*Math.PI/180),pos:[0,0,3000],out:[0,0,0],project(e,n,u,o){const zc=3000-u;if(zc<5)return false;o[0]=500+cam.F*e/zc;o[1]=350-cam.F*n/zc;o[2]=zc;return true}};fn(ctx,cam)}};
w.AE_EGG_HOST={map,mapAreaEl:mapEl,closeEditorPanel(){},syncDock(){},showToast(){},goTo:async()=>true,view3d,panelDocked:true};
w.eval(fs.readFileSync('../skydive-egg/skydive-models-v4.js','utf8'));w.eval(fs.readFileSync('../skydive-egg/skydive-egg-v4.js','utf8'));
module.exports={w,calls,setV3:v=>v3on=v,setBearing:b=>bearing=b};

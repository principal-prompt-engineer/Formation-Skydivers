const {JSDOM}=require('jsdom');const fs=require('fs');
const dom=new JSDOM('<!doctype html><body><div id="map" style="width:1000px;height:700px"></div></body>',{pretendToBeVisual:true,runScripts:'outside-only'});
const w=dom.window;w.THREE=require('three');
const errs=[];
const ctxCalls={n:0};
const ctx=new Proxy({}, {get:(t,k)=>k==='measureText'?()=>({width:50}):(()=>{ctxCalls.n++}) ,set:()=>true});
w.HTMLCanvasElement.prototype.getContext=()=>ctx;
const mapEl=w.document.getElementById('map');
mapEl.getBoundingClientRect=()=>({width:1000,height:700});
const map={getContainer:()=>mapEl,getCenter:()=>({lat:-42.88,lng:147.33}),getZoom:()=>15,latLngToContainerPoint:()=>({x:500,y:350}),on(){},off(){},removeLayer(){}};
w.performance=w.performance||performance;
let mode='off';
w.Earth3D={overlay:{ready:()=>true,groups:[],add(g){this.groups.push(g)},remove(g){this.groups=this.groups.filter(x=>x!==g)},invalidate(){},
 llToWorld:(la,ln)=>({x:(ln-147.33)*111320*Math.cos(42.88*Math.PI/180),y:5,z:-(la+42.88)*111320}),
 view:()=>({camera:{fov:45,position:new w.THREE.Vector3(0,3000,3000)},viewH:700})},mode:()=>mode,cam:{}};
w.AE_EGG_HOST={map,mapAreaEl:mapEl,closeEditorPanel(){},syncDock(){},showToast:m=>console.log('toast',m),goTo:async()=>true};
w.eval(fs.readFileSync('../skydive-egg/skydive-models-v4.js','utf8'));
w.eval(fs.readFileSync('../skydive-egg/skydive-egg-v4.js','utf8'));
w.addEventListener('error',e=>errs.push(e.message));
module.exports={w,errs,setMode:m=>mode=m};

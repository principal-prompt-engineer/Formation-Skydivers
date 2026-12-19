/* ---------- compass skins (verbatim from the skill) ---------- */
const P6=(a,r)=>[60+r*Math.sin(a*Math.PI/180),60-r*Math.cos(a*Math.PI/180)].map(v=>+v.toFixed(2));
const star=(n,R,r,f,s)=>{let d='';for(let i=0;i<2*n;i++){const [x,y]=P6(i*180/n,i%2?r:R);d+=(i?'L':'M')+x+' '+y}return '<path d="'+d+'Z" fill="'+f+'"'+(s?' stroke="'+s+'" stroke-width=".7"':'')+'/>'};
const tcks=(c,r1,r2,st,w)=>{let s='';for(let a=0;a<360;a+=st){const [x1,y1]=P6(a,r1),[x2,y2]=P6(a,r2);s+='<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"/>'}return '<g stroke="'+c+'" stroke-width="'+w+'">'+s+'</g>'};
const ltrs=(r,c,fs,so)=>[['N',0],['E',90],['S',180],['W',270]].map(([t,a])=>{const [x,y]=P6(a,r);return '<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-weight="700" font-size="'+fs+'" fill="'+c+'"'+(so?' stroke="'+so+'" stroke-width="1.5" paint-order="stroke"':'')+'>'+t+'</text>'}).join('');
const cc=(r,f,s,w)=>'<circle cx="60" cy="60" r="'+r+'" fill="'+f+'"'+(s?' stroke="'+s+'" stroke-width="'+w+'"':'')+'/>';
const arcs=(r,c,w)=>[0,1,2,3].map(q=>{const [a,b]=P6(q*90+16,r),[x,y]=P6(q*90+74,r);return '<path d="M'+a+' '+b+'A'+r+' '+r+' 0 0 1 '+x+' '+y+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"/>'}).join('');
const dia=(t,b)=>'<path d="M60 14L67 60H53Z" fill="'+t+'"/><path d="M60 106L67 60H53Z" fill="'+b+'"/>';
let CID=0;const CSK=[['classic','Classic'],['slate','Slate'],['rings','Rings'],['brass','Brass'],['silver','Silver']],CMODES=[['needle','Needle'],['dial','Dial']],LEGACY={needle:['slate','needle'],brassn:['brass','needle']};
const FACE='<rect x="59" y="2" width="2" height="8" fill="#e8453c"/>',BTIP='<path d="M57 1h6l-3 5z" fill="#e8453c"/>',hub=(f,s)=>cc(4,f,s,1);
function cmpPrefs(){let k=PF.compass||'classic',m=PF.cmode;if(LEGACY[k]){m=m||LEGACY[k][1];k=LEGACY[k][0]}if(!CSK.some(c=>c[0]===k))k='classic';return[k,m==='dial'?'dial':'needle']}
function compassSVG(k,m){const N=m!=='dial';let fx='',dl='',nd='',tp='';
  if(k==='classic'){fx='<circle cx="60" cy="60" r="58" fill="#fff" fill-opacity=".92" stroke="#c9ccd1" stroke-width="2"/>';dl=tcks('#9aa0a6',57,51,45,2)+(N?'':ltrs(42,'#6b7078',12));
    nd=N?'<g transform="scale(2.5)"><path d="M24 6.5L30 24H18Z" fill="#e8453c"/><path d="M24 41.5L30 24H18Z" fill="#b6bac0"/><circle cx="24" cy="24" r="2.2" fill="#fff" stroke="#8a8f96"/><text x="24" y="19.2" text-anchor="middle" font-family="system-ui,sans-serif" font-size="6.5" font-weight="800" fill="#fff">N</text></g>':'';tp=N?'':FACE}
  else if(k==='slate'){fx=cc(58,'#2b3440','#8d939c',3)+cc(52,'#222a34');
    dl=tcks('#9aa4b0',49,53,5,.7)+(N?cc(33,'none','#6f7886',.8)+star(8,31,7,'#59636f'):tcks('#c5ccd5',47,53,45,1.5)+cc(33,'none','#7d8794',.8)+star(8,31,7,'#8c96a3'))+ltrs(41,'#e6e9ee',11);
    nd=N?dia('#e8453c','#f1f3f5')+cc(3.5,'#fff','#8a8f96',1):'';tp=FACE}
  else if(k==='rings'){fx=cc(58,'#f3f5f7','#d5dae0',1);dl=arcs(52,'#3f6592',2.4)+arcs(40,'#3f6592',2)+ltrs(52,'#5c6f87',12)+star(8,34,9,'#6f84a0')+star(4,28,7,'#d9b36c')+(N?'':cc(6,'#fff','#d5dae0',1)+cc(3,'#d9b36c'));
    nd=N?dia('#3f6592','#d9b36c')+hub('#fff','#8a93a0'):'';tp=N?'':FACE}
  else if(k==='brass'){fx=cc(58,'#1d2733','#b08d4a',3)+cc(47,'none','#7a5f2c',.8);dl=star(16,44,14,'#c9a35a','#7a5f2c')+cc(26,'none','#3f7cc0',1.5)+star(8,36,10,'#2f5f96')+ltrs(51,'#e6e9ee',9)+(N?'':cc(8,'#c9a35a','#7a5f2c',1.2)+cc(3,'#7a5f2c'));
    nd=N?'<path d="M60 14L67 60H53Z" fill="#c8402f" stroke="#5a1a12" stroke-width=".9"/><path d="M60 106L67 60H53Z" fill="#c9a35a" stroke="#7a5f2c" stroke-width=".9"/>'+hub('#c9a35a','#7a5f2c'):'';tp=BTIP}
  else{const u='s'+(++CID),G=(id,x2,y2,stops,ex)=>'<'+(ex||'linearGradient')+' id="'+u+id+'" '+(ex?'cx=".38" cy=".3" r=".9"':'x1="0" y1="0" x2="'+x2+'" y2="'+y2+'"')+'>'+stops.map(([o,c])=>'<stop offset="'+o+'" stop-color="'+c+'"/>').join('')+'</'+(ex||'linearGradient')+'>';
    const defs='<defs>'+G('b',1,1,[[0,'#fbfcfd'],[.35,'#9aa4af'],[.6,'#e4e8ed'],[1,'#6e7884']])+G('f',0,0,[[0,'#6f879c'],[.6,'#3f5468'],[1,'#27384a']],'radialGradient')+G('n',1,0,[[0,'#8d99a6'],[.5,'#ffffff'],[1,'#8d99a6']])+G('r',1,0,[[0,'#b3261c'],[.5,'#ff7a6b'],[1,'#b3261c']])+G('h',0,0,[[0,'#ffffff'],[1,'#7d8793']],'radialGradient')+'<filter id="'+u+'s" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1.3" stdDeviation="1.3" flood-color="#000" flood-opacity=".6"/></filter></defs>';
    const hb=cc(6,'url(#'+u+'h)','#4b5662',.9)+cc(2.2,'#3a4552');
    fx=defs+cc(59,'url(#'+u+'b)')+cc(51.5,'#16202b')+cc(50,'url(#'+u+'f)');
    dl=tcks('#e8eef5',44.5,48.5,10,.9)+tcks('#ffffff',42,48.5,90,1.7)+cc(34,'none','#cfd9e4',.8)+star(8,34,6,'rgba(220,230,240,.18)','#d3dde8')+star(4,24,5,'rgba(255,255,255,.14)','#eef3f8')+ltrs(40,'#ffffff',10,'#16202b');
    nd=N?'<g filter="url(#'+u+'s)"><path d="M60 15L65.5 60L60 105L54.5 60Z" fill="url(#'+u+'n)" stroke="#4d5966" stroke-width=".7"/><path d="M60 15L65.5 60H54.5Z" fill="url(#'+u+'r)" stroke="#7a1a14" stroke-width=".5"/></g>'+hb:'';
    tp='<path d="M60 11l4.4 9.5h-8.8z" fill="url(#'+u+'r)" stroke="#7a1a14" stroke-width=".5"/>'+(N?'':hb)+'<ellipse cx="44" cy="30" rx="30" ry="14" fill="#fff" opacity=".09" transform="rotate(-30 44 30)"/>'}
  return '<svg viewBox="0 0 120 120" aria-hidden="true"><g>'+fx+'</g><g class="dial" style="transform-origin:60px 60px">'+dl+'</g><g class="nd" style="transform-origin:60px 60px">'+nd+'</g><g>'+tp+'</g></svg>'}
function cmpUpdate(deg){const b=$('#cmp'),n=b.querySelector('.nd'),d=b.querySelector('.dial'),t='rotate('+deg+'deg)';if(b.dataset.cm==='dial'){if(d)d.style.transform=t;if(n)n.style.transform=''}else{if(n)n.style.transform=t;if(d)d.style.transform=''}}
function mountCompass(){const b=$('#cmp'),[k,m]=cmpPrefs();b.dataset.sk=k;b.dataset.cm=m;b.innerHTML=compassSVG(k,m);cmpUpdate(lm&&lm.getBearing?lm.getBearing():0)}
function northTween(){const b0=lm.getBearing(),d=((0-b0+540)%360)-180,t0=performance.now(),s=n=>{const k=Math.min(1,(n-t0)/400);lm.setBearing(((b0+d*k)%360+360)%360);if(k<1)requestAnimationFrame(s)};requestAnimationFrame(s)}
(()=>{const b=$('#cmp');let st=null;const ang=e=>{const r=b.getBoundingClientRect();return Math.atan2(e.clientX-r.left-r.width/2,-(e.clientY-r.top-r.height/2))*180/Math.PI};
  b.addEventListener('pointerdown',e=>{if(!lm||!lm.setBearing)return;st={a:ang(e),b:lm.getBearing(),x:e.clientX,y:e.clientY,m:false};b.setPointerCapture(e.pointerId)});
  b.addEventListener('pointermove',e=>{if(!st)return;if(!st.m&&Math.hypot(e.clientX-st.x,e.clientY-st.y)>4)st.m=true;if(st.m)lm.setBearing(((st.b+ang(e)-st.a)%360+360)%360)});
  b.addEventListener('pointerup',()=>{if(st&&!st.m)northTween();st=null})})();
lm.on('rotate',function(){cmpUpdate(lm.getBearing())});

/* ---------- 3D controls: sticks, zoom column, pad (adapted: the camera is the orbit camera V3.orb) ---------- */
function setDist(d){V3.orb.dist=Math.max(T3.min,Math.min(T3.max,d));tw=null;V3.touch()}
function north(){camMap.setBearing(0)}
const SV='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',EYE=SV+'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',HAND=SV+'<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>';
function stick(kind){const e=document.createElement('div'),kx=kind==='look'?'l':'m';e.className='stk';e.title=kind==='look'?(ctlMode==='drone'?'Look around':'Rotate and tilt'):(ctlMode==='drone'?'Fly':'Pan');
  e.innerHTML='<i class=u>▲</i><i class=d>▼</i><i class=l>◀</i><i class=r>▶</i><div class=knob>'+(kind==='look'?EYE:HAND)+'</div>';
  const kn=e.querySelector('.knob');let id=null;
  const set=ev=>{const r=e.getBoundingClientRect();let dx=(ev.clientX-r.left-r.width/2)/(r.width/2-14),dy=(ev.clientY-r.top-r.height/2)/(r.height/2-14);const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m}kn.style.transform='translate('+dx*22+'px,'+dy*22+'px)';IN[kx+'x']=dx;IN[kx+'y']=-dy};
  const end=()=>{id=null;kn.style.transform='';IN[kx+'x']=0;IN[kx+'y']=0};
  e.onpointerdown=ev=>{id=ev.pointerId;e.setPointerCapture(id);set(ev)};e.onpointermove=ev=>{if(id===ev.pointerId)set(ev)};e.onpointerup=e.onpointercancel=end;return e}
function zoomCol(){const w=document.createElement('div');w.className='zv-'+(ctlMode==='cube'?'classic':'orbit');w.style.cssText='display:flex;flex-direction:column;align-items:center;gap:6px';
  const LO=Math.log(T3.min),HI=Math.log(T3.max),zr=()=>[lm.getMinZoom(),lm.getMaxZoom()],
    frac=()=>{if(mode2D&&lm){const [a,b]=zr();return Math.max(0,Math.min(1,1-(lm.getZoom()-a)/(b-a)))}return Math.max(0,Math.min(1,(Math.log(V3.orb.dist)-LO)/(HI-LO)))},
    setF=f=>{if(mode2D&&lm){const [a,b]=zr();lm.setZoom(a+(1-f)*(b-a),{animate:false});return}easeId++;setDist(Math.exp(LO+f*(HI-LO)))};
  const hold=(b,z)=>{b.onpointerdown=()=>{easeId++;IN.zoom=z};b.onpointerup=b.onpointerleave=()=>IN.zoom=0},mk=(c,ti)=>{const b=document.createElement('button');b.className='zb '+c;b.title=ti;b.setAttribute('aria-label',ti);return b};
  const up=mk('p','Zoom in'),dn=mk('m','Zoom out'),zs=document.createElement('div');zs.className='zs';zs.innerHTML='<div class=th></div>';const th=zs.firstChild;let drag=false;
  const place=()=>{th.style.top=frac()*(zs.clientHeight-24)+'px'},setD=ev=>{const r=zs.getBoundingClientRect();setF(Math.max(0,Math.min(1,(ev.clientY-r.top-12)/(r.height-24))));place()};
  zs.onpointerdown=ev=>{drag=true;zs.setPointerCapture(ev.pointerId);setD(ev)};zs.onpointermove=ev=>drag&&setD(ev);zs.onpointerup=()=>drag=false;hold(up,-1);hold(dn,1);w.append(up,zs,dn);padSync.push(place);return w}
function barPad(){const g=document.createElement('div');g.className='bar';
  [['↺','lx',-1,'Rotate left'],['↑','my',1,'Move forward'],['↻','lx',1,'Rotate right'],['←','mx',-1,'Pan left'],['N',0,0,'Face north'],['→','mx',1,'Pan right'],['⇡','ly',1,'Tilt up'],['↓','my',-1,'Move back'],['⇣','ly',-1,'Tilt down'],['+','zoom',-1,'Zoom in'],['',0,0,''],['−','zoom',1,'Zoom out']].forEach(([t,k,v,tt])=>{
    const b=document.createElement('button');b.textContent=t;b.title=tt;if(!tt)b.style.visibility='hidden';
    if(k){b.onpointerdown=()=>IN[k]=v;b.onpointerup=b.onpointerleave=()=>IN[k]=0}else b.onclick=north;g.appendChild(b)});return g}
function buildPad(){const p=$('#pad');if(cubeObj){cubeObj.destroy();cubeObj=null}p.innerHTML='';padSync=[];p.hidden=ctlMode==='off'&&!mode2D;Object.keys(IN).forEach(k=>IN[k]=0);p.className='';const rw=document.createElement('div');rw.className='padrow';if(mode2D){p.appendChild(rw);rw.appendChild(zoomCol());return}if(ctlMode!=='off')p.appendChild(rw)
  if(ctlMode==='bar'){p.appendChild(barPad());return}if(ctlMode==='off')return;
  if(ctlMode==='cube'){const h=document.createElement('div');rw.appendChild(h);cubeObj=createOrientationCube(camMap,h);rw.appendChild(zoomCol());return}
  const ring=document.createElement('div');ring.className='ring';ring.innerHTML='<div class=n><b title="Face north">N</b></div>';ring.appendChild(stick('look'));
  const nb=ring.querySelector('b'),nn=ring.querySelector('.n');nb.onclick=north;padSync.push(()=>nn.style.transform='rotate('+(-V3.orb.bearing*D)+'rad)');
  rw.append(ring,stick('move'),zoomCol())}
const syncPad=()=>padSync.forEach(f=>f());
function applyIn(dt){
  if(mode2D){if(IN.zoom&&lm)lm.setZoom(lm.getZoom()-IN.zoom*dt*1.6,{animate:false});return}
  const o=V3.orb,b=o.bearing*D,fx=Math.sin(b),fy=Math.cos(b),rx=Math.cos(b),ry=-Math.sin(b);
  if(IN.mx||IN.my){follow=-1;V3.follow=null;tw=null;const sp=Math.max(10,o.dist)*.9*dt;o.tx+=(fx*IN.my+rx*IN.mx)*sp;o.ty+=(fy*IN.my+ry*IN.mx)*sp;V3.touch()}
  if(IN.lx||IN.ly){tw=null;
    if(ctlMode==='drone'){const p0=o.pitch*D,cz=Math.cos(p0)*o.dist,cx=o.tx-Math.sin(b)*Math.sin(p0)*o.dist,cy=o.ty-Math.cos(b)*Math.sin(p0)*o.dist;
      const nb=b+IN.lx*1.4*dt,np=Math.max(.09,Math.min(1.49,p0+IN.ly*.9*dt)),nd=cz/Math.cos(np);
      o.bearing=nb/D;o.pitch=np/D;o.dist=nd;o.tx=cx+Math.sin(nb)*Math.sin(np)*nd;o.ty=cy+Math.cos(nb)*Math.sin(np)*nd}
    else{o.bearing+=IN.lx*1.6*dt/D;o.pitch=Math.max(.08,Math.min(1.5,o.pitch*D-IN.ly*dt))/D}V3.touch()}
  if(IN.zoom)setDist(o.dist*Math.exp(IN.zoom*dt*1.3))}

/* ---------- vtog: the single 2D/3D toggle ---------- */
const IC3='<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12v10M12 12L3 7"/></svg>',IC2='<svg viewBox="0 0 24 24"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>';
function refreshTog(){const b=$('#vtog'),tx=PF.tog==='text';b.classList.toggle('ico',!tx);b.innerHTML=(mode2D?IC3:IC2)+(tx?(mode2D?'3D view':'2D map'):'');b.title=mode2D?'Show the 3D view':'Back to the 2D map';b.setAttribute('aria-label',b.title);$('#vm').textContent=mode2D?'2D map':'3D view'}
const mainH=()=>Math.max(300,$('#mapwrap').clientHeight);
function setMode(m2){if(m2===mode2D)return;
  if(!m2){/* 2D to 3D */const c=lm.getCenter(),z=lm.getZoom(),th=lm.getBearing?lm.getBearing():0,mpp=156543.03392*Math.cos(c.lat*D)/Math.pow(2,z);
    V3.origin=[c.lat,c.lng];V3.tiles.clear();V3.queue.length=0;V3.orb.tx=0;V3.orb.ty=0;V3.orb.dist=Math.max(5,Math.min(T3.max,mpp*mainH()/.933));V3.orb.bearing=(360-th)%360;
    V3.orb.tz=0;V3.follow=null;V3.autoFrame=!!(window.SkydiveEgg&&window.SkydiveEgg.count());mode2D=false;V3.on=true;$('#map2d').style.display='none';V3.setVisible(true);if(V3.gl)V3.canvas.style.display='none';S.resize3();V3.touch()}
  else{/* 3D to 2D */const ll=V3.mToLL(V3.orb.tx,V3.orb.ty),mpp=.933*V3.orb.dist/mainH(),z=Math.log2(156543.03392*Math.cos(ll[0]*D)/mpp),b3=camMap.getBearing();
    V3.follow=null;V3.autoFrame=false;V3.autoFrame2D=!!(window.SkydiveEgg&&window.SkydiveEgg.count());V3.hideModel&&V3.hideModel();mode2D=true;V3.on=false;V3.setVisible(false);V3.canvas.style.display='none';$('#map2d').style.display='block';lm.invalidateSize();
    lm.setView(ll,Math.max(lm.getMinZoom(),Math.min(lm.getMaxZoom(),z)),{animate:false});if(lm.setBearing)lm.setBearing((360-b3)%360)}
  refreshTog();buildPad();$('#cmp').hidden=!m2;PF.view=m2?'2d':'3d';savePF()}
$('#vtog').onclick=()=>setMode(!mode2D);
mountCompass();refreshTog();buildPad();$('#cmp').hidden=false;
let last=performance.now();
(function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;applyIn(dt);syncPad();camMap.tick();
  if(V3.on){if(V3.gl)V3.gl();else if(performance.now()-V3.eggAt>120)V3.frame(null)}})(performance.now());

/* exposed to the settings and command palette */
S.ctl={get mode(){return ctlMode},set:function(m){ctlMode=m;try{localStorage.setItem('ctlm2',m)}catch(e){}buildPad()},names:NAMES,modes:MODES,
  skins:CSK,skinSVG:compassSVG,prefs:cmpPrefs,remount:mountCompass,toggle:function(){setMode(!mode2D)},refreshTog:refreshTog,is2D:function(){return mode2D}};

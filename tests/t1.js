const {w,errs}=require('./h.js');const E=w.SkydiveEgg;
for(const c of [{formation:'star',crowd:16},{formation:'sequence',crowd:16},{formation:'diamond',crowd:12},{formation:'donut',crowd:20},{formation:'line',crowd:30},{formation:'bigway',aircraft:'large',planes:4,crowd:200},{formation:'star',crowd:16,wind:12,windDir:90}]){
 const t0=Date.now();const s=E.debug.headless(c,900);console.log(JSON.stringify(c),'ms',Date.now()-t0,JSON.stringify({t:s.t,landed:s.landed,done:s.counts.done,errBB:s.slotErrBeforeBreakoff,phase:s.phase}));}
console.log('errs',errs);

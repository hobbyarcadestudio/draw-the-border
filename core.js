/* Rules shared by the game and the scoring checker: outlines, choosing the missing part, scoring. */
window.CORE=(function(){'use strict';
const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v;
const pts=a=>{const o=[];for(let i=0;i<a.length;i+=2)o.push([a[i],a[i+1]]);return o};
function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function ring(flat){const p=pts(flat),cum=[0];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];cum.push(cum[i]+hyp(b[0]-a[0],b[1]-a[1]))}return{p,cum,len:cum[p.length]}}
function at(r,s){s=((s%r.len)+r.len)%r.len;let lo=0,hi=r.p.length;while(hi-lo>1){const m=lo+hi>>1;if(r.cum[m]<=s)lo=m;else hi=m}const a=r.p[lo],b=r.p[(lo+1)%r.p.length],t=(s-r.cum[lo])/((r.cum[lo+1]-r.cum[lo])||1);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
/* The outline from distance s0 to s1 (s1 may run past the start again). */
function slice(r,s0,s1){const o=[at(r,s0)],n=r.p.length;for(let turn=0;turn<2;turn++)for(let i=0;i<n;i++){const s=r.cum[i]+turn*r.len;if(s>s0+1e-6&&s<s1-1e-6)o.push(r.p[i])}o.push(at(r,s1));return o}
function resample(p,n){const c=[0];for(let i=1;i<p.length;i++)c.push(c[i-1]+hyp(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const L=c[c.length-1]||1,o=[];let j=0;for(let i=0;i<n;i++){const s=L*i/(n-1);while(j<p.length-2&&c[j+1]<s)j++;const t=clamp((s-c[j])/((c[j+1]-c[j])||1),0,1),a=p[j],b=p[j+1]||a;o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}return o}
function segD(q,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?clamp(((q[0]-a[0])*dx+(q[1]-a[1])*dy)/l,0,1):0;return hyp(q[0]-a[0]-dx*t,q[1]-a[1]-dy*t)}
function meanD(A,B,tol){let s=0;for(const q of A){let m=1e9;for(let i=1;i<B.length;i++){const d=segD(q,B[i-1],B[i]);if(d<m)m=d}s+=Math.max(0,m-tol)}return s/A.length}
/* Average gap between the two lines, both ways, so skipping a bump and scribbling extra both cost points. */
const off=(a,b,tol)=>{const A=resample(a,120),B=resample(b,120);return Math.max(meanD(A,B,tol),meanD(B,A,tol))};
const chord=t=>off([t[0],t[t.length-1]],t,0);
function score(drawn,truth){if(drawn.length<2)return 0;const scale=clamp(chord(truth),45,100);return Math.round(100*Math.exp(-1.5*off(drawn,truth,5)/scale))}
/* Pick a missing part covering share f of the outline: ends well apart, and not just a straight line. */
function gap(r,f,rand){let best=null,bq=-1;for(let k=0;k<14;k++){const s0=rand()*r.len,s1=s0+f*r.len,t=slice(r,s0,s1),a=t[0],b=t[t.length-1],d=hyp(a[0]-b[0],a[1]-b[1]),q=Math.min(d/170,1)*Math.min(chord(t)/60,1);if(q>bq){bq=q;best={s0,s1,truth:t}}if(q>=1)break}{const k=best.s1%r.len;best.known=slice(r,k,k+(1-f)*r.len)}return best}
/* Difficulty of round n (0 = first). */
const ROUNDS=10; // one game
const LOOK=3; // seconds the full border is shown
const level=n=>({f:Math.min(.15+.022*n,.5),peek:LOOK,target:Math.min(80,50+3*n)});
return{pts,rng,ring,slice,resample,score,gap,level,LOOK,ROUNDS,clamp}})();

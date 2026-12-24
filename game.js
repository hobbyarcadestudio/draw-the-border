/* Draw the Border: screens, drawing, sound, saving. Rules are in core.js, borders in data.js. */
(function(){'use strict';
const P=window.PLATFORM,C=window.CORE,clamp=C.clamp,cv=document.getElementById('c'),g=cv.getContext('2d');
const MAPS=COUNTRIES.map(c=>({...c,ring:C.ring(c.m),isl:c.i.map(C.pts),holes:c.o.map(C.pts)}));
const SEA='#0b2a4a',SEA2='#11406b',INK='#06182c',WHITE='#ffffff',PALE='#bcd9f2',GOLD='#ffd23f',GREEN='#5dff9b',RED='#ff5470',BTN='#1c5c96';
const coarse=matchMedia('(pointer:coarse)').matches,TAU=Math.PI*2;

/* ---------- size ---------- */
let W=0,H=0,D=1,u=1,map={x:0,y:0,s:1};
function resize(){W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;D=Math.min(window.devicePixelRatio||1,2.5);cv.width=Math.round(W*D);cv.height=Math.round(H*D);u=clamp(Math.min(W/390,H/680),.45,1.5);fit()}
function fit(){const c=cur&&cur.c;if(!c)return;const top=74*u,bot=116*u,side=26*u,w=W-2*side,h=H-top-bot,s=Math.min(w/c.w,h/c.h);map={s,x:(W-c.w*s)/2,y:top+(h-c.h*s)/2}}
const toMap=p=>[(p.x-map.x)/map.s,(p.y-map.y)/map.s];

/* ---------- save ---------- */
const save={v:2,best:0,bestPct:0,runs:0,dDay:-99,dPct:0,dStreak:0,sound:true,seen:false,done:[]};
function readSave(str){let d;try{d=JSON.parse(str||'null')}catch(e){}if(!d||typeof d!=='object')return;
  for(const k of['best','bestPct','runs','dDay','dPct','dStreak'])if(Number.isFinite(d[k]))save[k]=Math.floor(d[k]);if(d.v!==2)save.best=0;save.sound=d.sound!==false;save.seen=!!d.seen;save.done=[...new Set(Array.isArray(d.done)?d.done:[])].filter(n=>MAPS.some(m=>m.n===n))}
const store=()=>P.save(JSON.stringify(save));
const today=()=>{const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5)};

/* ---------- sound: made in code, no files ---------- */
let AC=null,out,pen,askedAt=0,platformAudio=true,paused=false;
function unlock(){if(paused)return;if(!AC){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;try{AC=new A()}catch(e){return}askedAt=performance.now();
    out=AC.createGain();out.connect(AC.destination);applyAudio();
    const b=AC.createBuffer(1,AC.sampleRate,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const s=AC.createBufferSource(),f=AC.createBiquadFilter();s.buffer=b;s.loop=true;f.type='bandpass';f.frequency.value=2600;f.Q.value=.8;pen=AC.createGain();pen.gain.value=0;s.connect(f);f.connect(pen);pen.connect(out);s.start()}
  if(AC.state!=='running')AC.resume().catch(()=>{})}
const applyAudio=()=>{if(AC)out.gain.value=platformAudio&&save.sound?.8:0};
const soundBlocked=()=>AC&&AC.state!=='running'&&platformAudio&&save.sound&&performance.now()-askedAt>900;
function tone(f,len=.15,vol=.25,type='triangle',when=0,to){if(!AC||AC.state!=='running')return;const t=AC.currentTime+when,o=AC.createOscillator(),q=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+len);
  q.gain.setValueAtTime(0,t);q.gain.linearRampToValueAtTime(vol,t+.008);q.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(q);q.connect(out);o.start(t);o.stop(t+len+.02)}
const penSound=v=>{if(AC&&pen)pen.gain.setTargetAtTime(v,AC.currentTime,.03)};
const SFX={click:()=>tone(620,.08,.2),look:()=>{tone(523,.12,.15);tone(784,.2,.15,'triangle',.09)},go:()=>tone(330,.18,.2,'triangle',0,240),
  great:()=>[523,659,784,1047].forEach((f,i)=>tone(f,.35,.22,'triangle',i*.07)),good:()=>[440,554,659].forEach((f,i)=>tone(f,.28,.2,'triangle',i*.07)),
  miss:()=>{tone(220,.3,.25,'sawtooth',0,150);tone(165,.4,.2,'triangle',.12,110)},over:()=>[440,392,330,262].forEach((f,i)=>tone(f,.35,.2,'triangle',i*.14))};

/* ---------- state ---------- */
let scr='title',cur=null,run=null,stT=0,T=0,phase='',line=[],drawing=false,res=null,hits=[],press=null,ptrId=null,busy=false,parts=[],shake=0,note='',noteT=0,overs=0,lastTick=0,newBest=false;
function setPhase(p){phase=p;stT=0}
function shuffled(rand,avoid){const a=MAPS.map((m,i)=>i);for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}/* first 5 rounds: famous countries not done yet; then the others not done yet; finished ones only when nothing new is left */
  const fresh=i=>!save.done.includes(MAPS[i].n),five=a.filter(i=>i<FAMOUS&&i!==avoid&&fresh(i)).slice(0,5);return[...five,...a.filter(i=>!five.includes(i)&&fresh(i)),...a.filter(i=>!five.includes(i)&&!fresh(i))]}
const dailyOrder=(()=>{const r=C.rng(77),a=MAPS.map((m,i)=>i);for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a})();
function newRun(){run={n:0,ok:0,sum:0,won:false,score:0,hearts:3,streak:0,peeks:1,bag:[],last:-1,continued:false,daily:false};newBest=false;scr='play';round()}
function newDaily(){run={n:0,score:0,hearts:1,streak:0,peeks:0,daily:true};scr='play';round()}
/* A new player's first round is always the heel of Italy: easy to see and fun to draw. */
function heel(r,f){let k=0;r.p.forEach((q,i)=>{if(q[0]>r.p[k][0])k=i});const a=(r.cum[k]-f*r.len/2+r.len)%r.len;return{s0:a,s1:a+f*r.len,truth:C.slice(r,a,a+f*r.len),known:C.slice(r,(a+f*r.len)%r.len,(a+f*r.len)%r.len+(1-f)*r.len)}}
function round(){let i,lv,rand;
  if(run.daily){const d=today();rand=C.rng(d*7919);i=dailyOrder[d%MAPS.length];lv={f:.36,peek:C.LOOK,target:0}}
  else{rand=Math.random;lv=C.level(run.n);if(!save.seen&&run.n===0){i=0;run.bag=shuffled(rand,0).filter(k=>k)}else{if(!run.bag.length)run.bag=shuffled(rand,run.last);i=run.bag.shift()}run.last=i}
  const c=MAPS[i];cur={c,lv,...(save.seen||run.daily?C.gap(c.ring,lv.f,rand):heel(c.ring,lv.f))};line=[];drawing=false;res=null;parts=[];fit();setPhase('look');SFX.look()}
function peek(){if(phase!=='draw'||!run.peeks||drawing)return;run.peeks--;setPhase('look');cur.lv={...cur.lv,peek:C.LOOK};SFX.look()}
const PRAISE=[[95,'PERFECT!'],[88,'AMAZING!'],[78,'GREAT!'],[65,'NICE!'],[50,'NOT BAD'],[0,'OOPS!']];
function finish(){drawing=false;penSound(0);const a=cur.truth[0],b=cur.truth[cur.truth.length-1],d=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  let L=line.slice();if(d(L[0],a)>d(L[0],b))L.reverse();L=[a,...L,b];line=L;const pct=C.score(L,cur.truth),ok=pct>=cur.lv.target;
  res={pct,ok,shown:0,done:false,t120:C.resample(cur.truth,160),pts:0,mult:1};
  if(run.daily){const t=today();if(save.dDay!==t){save.dStreak=save.dDay===t-1?save.dStreak+1:1;save.dDay=t;save.dPct=pct}}
  else{if(pct>=80)run.streak++;else run.streak=0;res.mult=1+Math.min(4,Math.floor(run.streak/2))*.5;run.sum+=pct;res.pts=ok?Math.round(pct*res.mult):0;run.score+=res.pts;if(ok)run.ok++;else run.hearts--}
  if(ok&&!run.daily&&!save.done.includes(cur.c.n))save.done.push(cur.c.n);
  save.bestPct=Math.max(save.bestPct,pct);save.seen=true;
  if(!run.daily&&run.score>save.best){save.best=run.score;newBest=run.n>0||save.runs>0}
  store();setPhase('reveal')}
function settled(){res.done=true;res.shown=res.pct;const p=res.pct;if(!run.daily&&!res.ok){SFX.miss();shake=1}else if(p>=78){SFX.great();burst(p>=88?46:24)}else SFX.good()}
function burst(n){const e=at120(.5);for(let i=0;i<n;i++){const a=Math.random()*TAU,v=(60+Math.random()*220)*u;parts.push({x:map.x+e[0]*map.s,y:map.y+e[1]*map.s,vx:Math.cos(a)*v,vy:Math.sin(a)*v-80*u,l:.8+Math.random()*.5,c:[GOLD,GREEN,WHITE,cur.c.c][i%4],r:(2+Math.random()*3)*u})}}
const at120=t=>res.t120[Math.round(clamp(t,0,1)*159)];
function go(){if(busy||phase!=='reveal'||!res.done)return;SFX.click();if(run.daily){scr='title';return}if(run.hearts<=0){over();return}if(run.n>=C.ROUNDS-1){win();return}run.n++;round()}
function win(){run.won=true;run.score+=run.hearts*100;if(run.score>save.best){newBest=save.best>0;save.best=run.score}scr='over';stT=0;save.runs++;store();P.score(save.best);SFX.great();SFX.look();
  for(let i=0;i<90;i++)parts.push({x:Math.random()*W,y:-Math.random()*H*.5,vx:(Math.random()-.5)*60*u,vy:(60+Math.random()*120)*u,l:1.6+Math.random()*1.4,c:[GOLD,GREEN,WHITE,RED][i%4],r:(2.5+Math.random()*3)*u})}
function over(){scr='over';stT=0;save.runs++;store();P.score(save.best);SFX.over()}
async function again(){if(busy)return;if(P.hasAds&&++overs%2===0){busy=true;await P.interstitial();busy=false}newRun()}
async function carryOn(){if(busy)return;busy=true;const ok=await P.rewarded('extra-heart');busy=false;if(ok){run.continued=true;run.hearts=1;if(run.n>=C.ROUNDS-1){win();return}run.n++;scr='play';round()}}

/* ---------- drawing helpers ---------- */
const font=(s,w=700)=>g.font=`${w} ${s*u}px DrawUbuntu,sans-serif`;
function text(s,x,y,size,col=WHITE,al='center',max=0){s=String(s);let z=size;font(z);if(max){const w=g.measureText(s).width;if(w>max){z=size*max/w;font(z)}}g.textAlign=al;g.textBaseline='middle';g.fillStyle=col;g.fillText(s,x,y)}
function rr(x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function btn(x,y,w,h,label,fn,o={}){const p=press&&press.x>=x&&press.x<x+w&&press.y>=y&&press.y<y+h,d=p?2*u:0;g.fillStyle='rgba(0,0,0,.3)';rr(x,y+4*u,w,h,12*u);g.fill();g.fillStyle=o.bg||BTN;rr(x,y+d,w,h,12*u);g.fill();text(label,x+w/2,y+h/2+d+u,o.size||17,o.col||WHITE,'center',w-14*u);if(!o.off)hits.push({x,y,w,h,fn})}
function trace(p,close){g.beginPath();p.forEach((q,i)=>{const x=map.x+q[0]*map.s,y=map.y+q[1]*map.s;i?g.lineTo(x,y):g.moveTo(x,y)});if(close)g.closePath()}
function stroke(p,col,w,close){trace(p,close);g.strokeStyle=col;g.lineWidth=w*u;g.lineJoin=g.lineCap='round';g.stroke()}
function smooth(p,col,w){if(!p.length)return;const X=q=>map.x+q[0]*map.s,Y=q=>map.y+q[1]*map.s;g.beginPath();g.moveTo(X(p[0]),Y(p[0]));for(let i=1;i<p.length-1;i++)g.quadraticCurveTo(X(p[i]),Y(p[i]),(X(p[i])+X(p[i+1]))/2,(Y(p[i])+Y(p[i+1]))/2);const e=p[p.length-1];g.lineTo(X(e),Y(e));g.strokeStyle=col;g.lineWidth=w*u;g.lineJoin=g.lineCap='round';g.stroke()}
function heart(x,y,s,on){g.beginPath();g.moveTo(x,y+s*.9);g.bezierCurveTo(x-s*1.5,y-s*.1,x-s*.75,y-s*1.1,x,y-s*.3);g.bezierCurveTo(x+s*.75,y-s*1.1,x+s*1.5,y-s*.1,x,y+s*.9);g.fillStyle=on?RED:'rgba(255,255,255,.16)';g.fill()}
function sea(){const q=g.createRadialGradient(W/2,H*.45,0,W/2,H*.45,Math.hypot(W,H)*.6);q.addColorStop(0,SEA2);q.addColorStop(1,SEA);g.fillStyle=q;g.fillRect(-20,-20,W+40,H+40);g.strokeStyle='rgba(190,225,255,.055)';g.lineWidth=1;const k=52*u,o=(T*4)%k;g.beginPath();for(let x=-k+o;x<W+k;x+=k){g.moveTo(x,0);g.lineTo(x,H)}for(let y=-k+o;y<H+k;y+=k){g.moveTo(0,y);g.lineTo(W,y)}g.stroke()}
function fillCountry(c,a){trace(c.ring.p,true);for(const h of c.holes)h.forEach((p,i)=>{const x=map.x+p[0]*map.s,y=map.y+p[1]*map.s;i?g.lineTo(x,y):g.moveTo(x,y)});g.globalAlpha=a;g.fillStyle=c.c;g.fill('evenodd');g.globalAlpha=1}
function extras(c){for(const r of c.isl){trace(r,true);g.globalAlpha=.55;g.fillStyle=c.c;g.fill();g.globalAlpha=1}for(const h of c.holes)stroke(h,'rgba(255,255,255,.5)',1.5,true)}
function dot(p,col,pulse){const x=map.x+p[0]*map.s,y=map.y+p[1]*map.s;if(pulse){g.globalAlpha=.35;g.fillStyle=col;g.beginPath();g.arc(x,y,(13+4*Math.sin(T*6))*u,0,TAU);g.fill();g.globalAlpha=1}g.fillStyle=WHITE;g.beginPath();g.arc(x,y,7*u,0,TAU);g.fill();g.fillStyle=col;g.beginPath();g.arc(x,y,4.6*u,0,TAU);g.fill()}

/* ---------- screens ---------- */
function play(){const c=cur.c,A=cur.truth[0],B=cur.truth[cur.truth.length-1];extras(c);
  if(phase==='look'){fillCountry(c,.85);stroke(c.ring.p,WHITE,3.5,true);stroke(cur.truth,GOLD,6)}
  else if(phase==='draw'){stroke(cur.known,PALE,3.5);if(!line.length&&stT<.35){g.globalAlpha=1-stT/.35;stroke(cur.truth,GOLD,6);g.globalAlpha=1}
    smooth(line,INK,9);smooth(line,GOLD,5.5);dot(A,GOLD,!drawing||line.from===1);dot(B,GOLD,!drawing||line.from===0);
    if(!save.seen&&!drawing&&!line.length){const t=(T*.55)%1.25;if(t<1){const q=C.resample(cur.truth,60)[Math.floor(t*59)],x=map.x+q[0]*map.s,y=map.y+q[1]*map.s;g.globalAlpha=.9;g.fillStyle=WHITE;g.beginPath();g.arc(x,y,11*u,0,TAU);g.fill();g.globalAlpha=.3;g.beginPath();g.arc(x,y,20*u,0,TAU);g.fill();g.globalAlpha=1}}}
  else{const k=clamp(stT/.8,0,1),e=clamp((stT-.75)/.4,0,1);stroke(cur.known,WHITE,3.5);
    if(e>0){fillCountry(c,.8*e);trace([...line,...cur.truth.slice().reverse()],true);g.globalAlpha=.85*e;g.fillStyle='#b3123a';g.fill('evenodd');g.globalAlpha=1;stroke(cur.known,WHITE,3.5)}
    smooth(line,INK,8);smooth(line,GOLD,4.5);const n=Math.max(2,Math.round(k*160));stroke(res.t120.slice(0,n),INK,8);stroke(k<1?res.t120.slice(0,n):cur.truth,GREEN,4.5)}
  hud()}
function hud(){const c=cur.c,m=W/2,top=26*u;
  btn(10*u,10*u,40*u,34*u,'✕',()=>{SFX.click();penSound(0);scr='title'},{size:16,bg:'rgba(255,255,255,.12)'});
  text(c.n.toUpperCase(),m,top,25,WHITE,'center',W-190*u);text(run.daily?'DAILY COUNTRY':'COUNTRY '+(run.n+1)+' OF '+C.ROUNDS,m,top+22*u,12,PALE);
  if(!run.daily){for(let i=0;i<3;i++)heart(W-(18+i*21)*u,20*u,8*u,i<run.hearts);text(run.score,W-10*u,43*u,17,GOLD,'right')}
  const y=H-52*u;
  if(phase==='look'){text('REMEMBER THE GOLD LINE!',m,y-16*u,21,GOLD,'center',W-30*u);const w=Math.min(260*u,W-60*u),k=1-clamp(stT/cur.lv.peek,0,1);g.fillStyle='rgba(255,255,255,.15)';rr(m-w/2,y+8*u,w,8*u,4*u);g.fill();if(k>.04){g.fillStyle=GOLD;rr(m-w/2,y+8*u,w*k,8*u,4*u);g.fill()}}
  else if(phase==='draw'){const s=noteT>0?note:line.length&&!drawing?'KEEP GOING TO THE OTHER DOT':'DRAW FROM DOT TO DOT';text(s,m,y-22*u,18,noteT>0||line.length&&!drawing?GOLD:WHITE,'center',W-30*u);if(cur.lv.target)text('SCORE '+cur.lv.target+'% OR MORE TO KEEP YOUR HEART',m,y+1*u,12,PALE,'center',W-30*u);
    if(line.length&&!drawing)btn(m-62*u,y+13*u,124*u,32*u,'START AGAIN',()=>{line=[];SFX.click()},{size:14});else if(run.peeks&&!drawing)btn(m-62*u,y+13*u,124*u,32*u,'LOOK AGAIN (1)',peek,{size:14})}
  else{const p=Math.round(res.shown),col=res.done?(run.daily||res.ok?p>=78?GREEN:GOLD:RED):WHITE,pop=res.done?1+.35*Math.max(0,1-(stT-1.5)*5):1;
    text(p+'%',m,y-32*u,44*pop,INK);text(p+'%',m,y-34*u,44*pop,col);
    if(res.done){const pr=PRAISE.find(q=>p>=q[0])[1];let s=run.daily?pr+'  COME BACK TOMORROW':!res.ok?'NEEDED '+cur.lv.target+'%  -1 HEART':pr+'  +'+res.pts+(res.mult>1?'  (STREAK x'+res.mult+')':'');text(s,m,y+0*u,15,run.daily||res.ok?WHITE:RED,'center',W-20*u);
      btn(m-70*u,y+13*u,140*u,34*u,run.daily?'DONE':run.hearts<=0?'SEE RESULT':run.n>=C.ROUNDS-1?'FINISH':'NEXT',go,{bg:'#1fa35c'})}}}
function title(){const m=W/2,i=Math.floor(T/3)%MAPS.length,c=MAPS[i],t=T%3,wide=W>H*1.25,s=Math.min(wide?W*.34:W*.62,H*(wide?.62:.36))/1000;
  map={s,x:(wide?W*.27:m)-c.w*s/2,y:(wide?H*.52:H*.35)-c.h*s/2};const r=c.ring,k=clamp(t/1.6,0,1);if(t>1.6)fillCountry(c,.75*clamp((t-1.6)/.3,0,1)*clamp((3-t)/.25,0,1));g.globalAlpha=clamp((3-t)/.25,0,1);stroke(C.slice(r,0,Math.max(1,r.len*k*.999)),GOLD,4);g.globalAlpha=1;
  const x=wide?W*.72:m,y0=wide?H*.5-120*u:H*.58;text('DRAW THE',x,wide?y0-8*u:H*.075,24,PALE);text('BORDER',x,wide?y0+28*u:H*.075+36*u,46,GOLD);
  const y=wide?y0+70*u:y0,bw=230*u;btn(x-bw/2,y,bw,54*u,'PLAY',()=>{SFX.click();newRun()},{bg:'#1fa35c',size:26});const dn=save.dDay===today();
  btn(x-bw/2,y+66*u,bw,44*u,dn?'TODAY: '+save.dPct+'%  DONE':'DAILY COUNTRY',()=>{if(dn)return;SFX.click();newDaily()},{off:dn,bg:dn?'rgba(255,255,255,.1)':BTN,size:17});
  const line2=[save.best?'BEST '+save.best:'',save.dStreak>1&&save.dDay>=today()-1?save.dStreak+' DAY STREAK':'',save.done.length?save.done.length+' OF '+MAPS.length+' COUNTRIES':''].filter(Boolean).join('   ');if(line2)text(line2,x,y+130*u,15,GOLD,'center',wide?W*.5:W-20*u);
  btn(x-55*u,y+148*u,110*u,30*u,save.sound?'SOUND ON':'SOUND OFF',()=>{save.sound=!save.sound;applyAudio();store();SFX.click()},{size:13,bg:'rgba(255,255,255,.1)',col:PALE})}
function overScreen(){const m=W/2,y=H/2-160*u;text(run.won?'YOU FINISHED!':'GAME OVER',m,y,run.won?30:24,run.won?GREEN:PALE);text(run.score,m,y+58*u,68*clamp(stT*3,.2,1),GOLD);text(newBest?'NEW BEST!':'BEST '+save.best,m,y+108*u,18,newBest&&T%.6<.4?GREEN:WHITE);text(run.won?'AVERAGE '+Math.round(run.sum/C.ROUNDS)+'%   HEART BONUS +'+run.hearts*100:run.ok+' RIGHT IN THIS GAME',m,y+134*u,14,PALE,'center',W-20*u);
  const bw=230*u;let yy=y+164*u;if(P.hasAds&&!run.continued&&!run.won){btn(m-bw/2,yy,bw,42*u,'WATCH AD: 1 MORE HEART',carryOn,{size:15});yy+=54*u}const n=save.done.length,left=MAPS.length-n;text(left?n+' OF '+MAPS.length+' COUNTRIES DONE':'YOU HAVE DRAWN ALL '+MAPS.length+' COUNTRIES!',m,yy+6*u,14,GOLD,'center',W-20*u);yy+=22*u;
  btn(m-bw/2,yy,bw,54*u,run.won&&left?left<C.ROUNDS?left===1?'LAST NEW COUNTRY':'LAST '+left+' COUNTRIES':'NEXT 10 COUNTRIES':'PLAY AGAIN',()=>{SFX.click();again()},{bg:'#1fa35c',size:21});btn(m-55*u,yy+68*u,110*u,32*u,'HOME',()=>{SFX.click();scr='title'},{size:14,bg:'rgba(255,255,255,.12)'})}
let ready=false;
function draw(){g.setTransform(D,0,0,D,0,0);hits=[];if(shake>0)g.translate(Math.sin(T*70)*7*u*shake,0);sea();if(!ready)return;
  if(scr==='title')title();else{fit();if(scr==='play')play();else overScreen()}
  for(const p of parts){g.globalAlpha=clamp(p.l*1.6,0,1);g.fillStyle=p.c;g.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2)}g.globalAlpha=1;
  if(soundBlocked())btn(W/2-65*u,64*u,130*u,28*u,'TAP FOR SOUND',()=>{},{size:13})}
function update(dt){T+=dt;stT+=dt;noteT-=dt;shake=Math.max(0,shake-dt*3);for(const p of parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*u*dt;p.l-=dt}parts=parts.filter(p=>p.l>0);
  if(scr!=='play')return;if(phase==='look'&&stT>cur.lv.peek){setPhase('draw');SFX.go()}
  if(phase==='reveal'&&!res.done){const k=clamp((stT-.7)/.7,0,1);res.shown=res.pct*(1-Math.pow(1-k,2));const s=Math.floor(res.shown/6);if(k>0&&s!==lastTick){lastTick=s;tone(300+res.shown*7,.05,.1)}if(k>=1)settled()}}

/* ---------- input ---------- */
const pos=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
const pxTo=(p,q)=>Math.hypot(p.x-map.x-q[0]*map.s,p.y-map.y-q[1]*map.s);
const ends=()=>[cur.truth[0],cur.truth[cur.truth.length-1]];
function down(p){const h=hits.slice().reverse().find(h=>p.x>=h.x&&p.x<h.x+h.w&&p.y>=h.y&&p.y<h.y+h.h);if(h){press=p;return}
  if(scr!=='play'||phase!=='draw')return;const R=46*u;
  if(line.length){const e=line[line.length-1];if(pxTo(p,e)<R*1.3)drawing=true;else{note='CONTINUE FROM WHERE YOU STOPPED';noteT=1.4;tone(200,.1,.15)}return}
  const[a,b]=ends(),da=pxTo(p,a),db=pxTo(p,b);if(Math.min(da,db)>R){note='START AT A GLOWING DOT';noteT=1.4;tone(200,.1,.15);return}
  line=[da<=db?a:b];line.from=da<=db?0:1;drawing=true;tone(500,.06,.15)}
function move(p,speed){if(!drawing)return;const q=toMap(p),l=line[line.length-1];if(Math.hypot(q[0]-l[0],q[1]-l[1])*map.s<2.5)return;line.push([clamp(q[0],-150,cur.c.w+150),clamp(q[1],-150,cur.c.h+150)]);penSound(clamp(speed/40,.03,.16))}
function up(p){if(press){const q=press;press=null;const h=hits.slice().reverse().find(h=>q.x>=h.x&&q.x<h.x+h.w&&q.y>=h.y&&q.y<h.y+h.h&&p.x>=h.x-10&&p.x<h.x+h.w+10&&p.y>=h.y-10&&p.y<h.y+h.h+10);if(h&&!busy)h.fn();return}
  if(!drawing)return;drawing=false;penSound(0);const to=ends()[1-line.from],from=ends()[line.from],e=line[line.length-1],px=q=>Math.hypot(e[0]-q[0],e[1]-q[1])*map.s;
  if(px(to)<30*u&&line.length>2)finish();else if(line.length<4&&px(from)<20*u)line=[]}
let lp=null;
cv.addEventListener('pointerdown',e=>{if(paused||busy||!ready||ptrId!==null)return;unlock();ptrId=e.pointerId;try{cv.setPointerCapture(e.pointerId)}catch(q){}lp=pos(e);down(lp)});
cv.addEventListener('pointermove',e=>{if(e.pointerId!==ptrId)return;const ev=e.getCoalescedEvents?e.getCoalescedEvents():[];for(const x of ev.length?ev:[e]){const p=pos(x);move(p,Math.hypot(p.x-lp.x,p.y-lp.y)*2);lp=p}});
cv.addEventListener('pointerup',e=>{if(e.pointerId!==ptrId)return;ptrId=null;unlock();const p=pos(e);move(p,0);up(p)});
cv.addEventListener('pointercancel',e=>{if(e.pointerId!==ptrId)return;ptrId=null;press=null;drawing=false;penSound(0)});
cv.addEventListener('contextmenu',e=>e.preventDefault());for(const n of['touchend','click'])addEventListener(n,unlock,{passive:true});
addEventListener('keydown',e=>{if(e.repeat||paused||busy||!ready||(e.code!=='Enter'&&e.code!=='Space'))return;e.preventDefault();unlock();if(scr==='title')newRun();else if(scr==='over')again();else go()});

/* ---------- loop ---------- */
let last=0,raf=0;function frame(now){raf=0;if(paused)return;const dt=clamp((now-(last||now))/1000,0,.05);last=now;if(!drawing||now-lastMove>60)penSound(0);update(dt);draw();raf=requestAnimationFrame(frame)}
let lastMove=0;cv.addEventListener('pointermove',()=>{lastMove=performance.now()});
function pause(){if(paused)return;paused=true;if(raf)cancelAnimationFrame(raf);raf=0;ptrId=press=null;drawing=false;if(AC)AC.suspend().catch(()=>{})}
function resume(){if(!paused)return;paused=false;last=0;if(AC)AC.resume().catch(()=>{});if(!raf)raf=requestAnimationFrame(frame)}
new ResizeObserver(()=>{resize();if(!paused)draw()}).observe(cv);
(async function(){resize();P.onPause(pause);P.onResume(resume);platformAudio=P.audioOn();P.onAudio(v=>{platformAudio=v;applyAudio()});draw();P.firstFrame();raf=requestAnimationFrame(frame);
  const f=document.fonts?document.fonts.load('700 20px DrawUbuntu').catch(()=>{}):0;readSave(await P.load());await f;ready=true;if(!save.seen)newRun();if(!paused)draw();P.ready()})(); // new players start drawing straight away
if(/[?&]debug/.test(location.search)&&(P.name==='web'||window.FAKE))window.DB={save,update,draw,get s(){return{scr,phase,W,H,n:run&&run.n,hearts:run&&run.hearts,score:run&&run.score,country:cur&&cur.c.n,target:cur&&cur.lv.target,pct:res&&res.pct,done:res&&res.done,streak:run&&run.streak,won:run&&run.won,look:cur&&cur.lv.peek,line:line.length,daily:run&&run.daily}},
  bag:()=>shuffled(Math.random,-1).map(i=>MAPS[i].n),famous:()=>MAPS.slice(0,FAMOUS).map(m=>m.n),all:()=>MAPS.map(m=>m.n),truth(n=40){return C.resample(cur.truth,n).map(q=>[map.x+q[0]*map.s,map.y+q[1]*map.s])},hits:()=>hits,show(x){scr=x}};
})();

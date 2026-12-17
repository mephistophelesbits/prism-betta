'use strict';
const $=id=>document.getElementById(id),scene=$('scene'),water=$('water'),ctx=water.getContext('2d');
const rand=(a,b)=>mix(a,b,Math.random()),ease=(speed,dt)=>1-exp(-speed*dt);
let detail=0,sizePercent=100;
try{
 const n=Number(localStorage.getItem('prism.size'));
 if(n>=60&&n<=135&&n%5===0)sizePercent=n
}catch{}
let w=innerWidth,h=innerHeight,scale=1,lengthPx,model=buildFish(),renderer,t=0;
// Model coordinates in the water. Positive z is toward the front glass.
// The camera projects every point, including morsels and the swim target.
const L=1490, lens=3750, shoulder=350;
const angleDiff=(a,b)=>atan2(sin(a-b),cos(a-b));
const fish={x:0,y:0,cx:0,cy:0,cz:0,yaw:0,pitch:.018,drive:.13,phase:0,
 unit:1,spread:1,gulp:0,depth:1,turn:0,bank:0,speed:0,heave:0,coast:0,restPitch:.024,restFan:.92,calm:.64,finTime:0};
let foods=[],bubbles=[],rings=[],target=null,wait=rand(4,7),action='rest',stroke=0;
let mode=0,waterTint=[1,1,1],fishTint=[1,1,1];
const moods=[[[1,1,1],[1,1,1]],[[1.43,.77,.48],[1.12,.85,.70]],[[.22,.41,.85],[.52,.71,1.02]]];
let motes=Array.from({length:165},()=>[Math.random(),Math.random(),rand(.23,1.45),rand(.09,.53),rand(0,6.28)]);
// Velocities below are body lengths per second, with y positive down.
// Smooth eddies share a phase field with the particles and floating food.
let wake;
const disturbance=[0,0,0];
function current(x,y,z,time,out){
 ambientCurrent(x,y,z,time,out);
 const inv=(1-z*L/lens)/lengthPx;
 wake.sample((x-.5)*w*inv,(y-.5)*h*inv,z,disturbance);
 for(let i=0;i<3;i++)out[i]+=disturbance[i]
}
function ambientCurrent(x,y,z,time,out){
 if(!fluid.currentScale){out.fill(0);return}
 const a=3.9*x+2.3*y+z+time*.78;
 const b=2.4*y-3.1*z+time*1.47-.54*cos(.72*time);
 const c=4.3*x-1.7*z-1.2*y-.53*time;
 out[0]=.026*cos(a)+.013*sin(b)+.009*cos(c);
 out[1]=-.016*cos(a)+.012*sin(c)+.006*cos(b);
 out[2]=.024*sin(b+.5)+.018*cos(c)+.006*sin(a);
}
const fluid=makeSwimmer(),waterSample=[0,0,0];
function projectMouth(f){
 // Average tangent of the head segment used by the contact detector.
 const pitch=f.pitch+.085*f.heave,yaw=f.yaw+.119*f.turn+.68*headRecoil(f);
 const q=f.unit*lens/(lens-f.cz-shoulder*sin(yaw)*cos(pitch));
 f.x=w*.5+q*(f.cx-shoulder*cos(yaw)*cos(pitch));
 f.y=h*.5+q*(f.cy-shoulder*sin(pitch));
}
function resize(first=false){
 let nw=innerWidth,nh=innerHeight;
 let sx=nw/w,sy=nh/h,old=fish.unit;
 for(let p of [...foods,...bubbles,...rings,...(target?[target]:[])]){p.x*=sx;p.y*=sy}
 w=nw;h=nh;scale=detail?min(max(devicePixelRatio||1,detail===8?2:detail===6?1.5:1.25),3,
    sqrt((detail===8?16777216:detail===6?10000000:8294400)/(w*h)),8192/max(w,h)):
    min(devicePixelRatio||1,2.25,Math.sqrt(3200000/(w*h)));
 for(let c of [scene,water]){c.width=Math.round(w*scale);c.height=Math.round(h*scale)}
 ctx.setTransform(scale,0,0,scale,0,0);
 // Ease into portrait framing and leave room for depth magnification.
 // Keep the landscape field of view unchanged.
 const shortSide=.46+.059*smooth((w/h-.52)/.48);
 lengthPx=min(w<h?w*shortSide:w*.74,h*.70,w*.304+h*.215);
 const rows=w<h?clamp(Math.ceil(h/lengthPx/.095)+4,34,64):24;
 if(first||wake.dims[1]!==rows)wake=w<h?makeWake(24,rows):makeWake(32,24);
 // Keep the water grid resolution stable while scaling the animal.
 lengthPx*=sizePercent/100;
 fish.unit=lengthPx/L;
 if(first){fish.cx=.014*w/ fish.unit-.49*L+shoulder;fish.cy=-.028*h/fish.unit}
 else {fish.cx*=sx*old/fish.unit;fish.cy*=sy*old/fish.unit}
 projectMouth(fish)
}
resize(true);window.addEventListener('resize',()=>resize());
function bubble(x,y,r,speed){bubbles.push({x,y,r,speed,a:rand(0,6.28)})}
function ring(x,y,size=1,flat=true){rings.push({x,y,size,flat,age:0})}
function sizeFish(n){
 const ratio=n/sizePercent;
 fish.cx/=ratio;fish.cy/=ratio;
 fish.unit*=ratio;lengthPx*=ratio;sizePercent=n;
 projectMouth(fish)
}
// Normalized drives on compressed aquarium time. The coefficients are
// animation parameters, not physiological measurements of a particular fish.
// Behavioral basis: Alton et al. (PMID 23178457), Life beyond a jar
// (Cambridge Animal Welfare, article 001D7050503D7D31F937B5C72CCC668B).
const twin={air:.25,full:.28,fatigue:.18,effort:0,pulse:0,gulps:0,pellets:0,
 lastAir:null,meal:null,searchAfter:0,reason:'Holding position with small fin strokes'};
function metabolism(dt){
 const work=clamp(.72*fish.drive+.48*fish.speed/L+.24*abs(fluid.steer));
 twin.effort+=(work-twin.effort)*ease(1.1,dt);
 twin.air=clamp(twin.air+dt*(1+1.65*twin.effort)/70);
 twin.full=clamp(twin.full-dt*(1+.45*twin.effort)/140);
 twin.fatigue=clamp(twin.fatigue+dt*(twin.effort*.134-(target ? .006 : .029)));
 twin.pulse=(twin.pulse+dt*(1.22+.9*twin.effort))%1;
}
let swimsSinceRest=1;
function plan(x,y,type,z,intent=''){
 const f=fish;
 const turnSide=cos(f.yaw)>0?1:-1;
 const bias=(z>f.cz?1:-1)*turnSide;
 const pace=type==='feed'?.91:type==='look'?.69:type==='breathe'?.47:
            type==='glide'?rand(.18,.29):rand(.28,.48);
 twin.reason=({breathe:'Air demand has reached its peak',feed:'Following a drifting pellet',look:'Investigating a ripple',
  shelter:mode===2?'Seeking cover in moonlight':'Seeking a place to rest',search:'Searching for food near the plants',
  memory:'Returning to the last feeding spot',glide:'Following the current heading',cruise:'Exploring open water'})[intent||type];
 target={x,y,z,type,intent,age:0,bias,speed:pace,arc:rand(-.18,.18),bend:rand(1.48,2.13)};
 action=type;wait=0;
}
function wander(){
 const f=fish;
 if(twin.air>=1){
  const x=clamp(f.x/w-cos(f.yaw)*rand(.13,.33),.24,.76);
  plan(w*x,max(h*.055,lengthPx*.097),'breathe',-310);return;
 }
 // Plant regions track the two habitat layouts. Rest takes priority over
 // foraging when tired. Feeding sites are stored in viewport coordinates.
 const left=f.cx<0,edge=left?rand(.13,.19):rand(.79,.85);
 if(twin.fatigue>.52 || (mode===2&&Math.random()<.70)){
  if((f.x/w<.22||f.x/w>.76)&&f.y/h>.48){
   target=null;f.coast=f.yaw;f.restPitch=clamp(f.pitch,-.21,.21);
   action='rest';wait=rand(12,22);beginHold();swimsSinceRest=0;
   twin.reason='Resting near the plants';return
  }
  plan(edge*w,h*rand(.56,.68),'glide',-620,'shelter');return
 }
 if(t>twin.searchAfter&&Math.random()<(.65-twin.full)*(mode===2?.25:1)){
  twin.searchAfter=t+rand(24,38);
  if(twin.meal&&t-twin.meal.time<180){
   plan(w*twin.meal.x,h*max(.19,twin.meal.y),'cruise',-85,'memory')
  }else plan(edge*w,h*rand(.41,.69),'glide',-380,'search');
  return
 }
 // Often continue down the current heading for just a fraction of a body
 // length, with a little curiosity about things above or below.
 if(f.y>.23*h && Math.random()<.57){
  for(let i=0;i<4;i++){
   const a=f.yaw+rand(-.82,.82),travel=shoulder+rand(.15,.48)*L;
   const z=f.cz+travel*sin(a),q=f.unit*lens/(lens-z);
   const x=.5*w+(f.cx-travel*cos(a))*q;
   const y=.5*h+(f.cy+travel*rand(-.24,.24))*q;
   if(x>.115*w&&x<.885*w&&y>.29*h&&y<.685*h&&z>-1370&&z<315){
    plan(x,y,'glide',z);return;
   }
  }
 }
 // Choose a point in a volume, without a compulsory left-right alternation.
 let x,y,z;
 for(let i=0;i<8;i++){
  x=rand(.15,.85);y=f.y<h*.24?rand(.34,.55):rand(.32,.66);
  z=rand(-1220,250);
  if(hypot((x*w-f.x)/lengthPx,(y*h-f.y)/lengthPx,(z-f.cz)/L)>.49 &&
     abs(x*w-f.x)>.17*lengthPx)break;
 }
 plan(x*w,y*h,'cruise',z);
}
function arrive(){
 const f=fish,a=action,intent=target.intent;
 let rest=false;
 if(a==='breathe'||a==='feed'){
   f.gulp=1;
   if(a==='feed'){
    twin.meal={time:t,x:f.x/w,y:f.y/h};twin.pellets++;twin.full=clamp(twin.full+.28);
    twin.reason=foods.length===1?'Resting after a meal':'Swallowing a pellet';
    foods.shift();pop(580,.07);
    for(let j=0;j<3;j++)bubble(f.x+rand(-5,5),f.y,rand(1,2.3),rand(23,55));
   }else{
    fluid.lift=.058;ring(f.x,f.y,.69);twin.air=0;twin.lastAir=t;twin.gulps++;
    twin.reason='Taking air at the surface';
    bubble(f.x+7,f.y+7,3,13);
   }
   wait=foods.length?rand(.27,.48):rand(1.1,2.5);
   if(a==='feed'&&!foods.length){rest=true;wait=rand(8,13);swimsSinceRest=0}
 }else if(intent==='shelter'){
   rest=true;swimsSinceRest=0;wait=rand(15,25);
   twin.reason=target.age>20?'Resting after the swim':'Resting near the plants';
 }else if(intent==='memory'||intent==='search'){
   wait=rand(3,6);twin.reason='Checking for food';
 }else if(a==='look'){
   twin.reason='Watching the ripple';
   wait=rand(3.2,5.8);
 }else{
   swimsSinceRest++;
   rest=swimsSinceRest>=3||Math.random()<(swimsSinceRest===1?.24:.46);
   if(rest)swimsSinceRest=0;
   twin.reason=rest?'Recovering between swims':'Surveying the surroundings';
   wait=rest?rand(9,18):Math.random()<.23?rand(.85,2.05):rand(2.8,6.2);
 }
 // Preserve the arrival attitude. Let a steep climb or dive ease out over
 // several seconds rather than forcing every turn to end at the same angle.
 f.restPitch=f.y<h*.215?clamp(f.pitch,.28,1.1):
   (.17*Math.tanh(f.pitch*3.1)+rand(-.026,.043));
 f.restFan=rand(.58,.88);
 beginHold();f.coast=f.yaw;target=null;action=rest?'rest':'hover';
}
function update(dt){
 const f=fish;
 for(let p of foods){
  p.age+=dt;
  if(p.y<h*.09){p.y+=dt*h*.38;if(p.y>=h*.09)ring(p.x,p.y,.42)}
  else p.y+=dt*(p.age>6?h*.011:h*.004);
  current(p.x/w,p.y/h,-.06,t,waterSample);
  p.x+=dt*(.45*lengthPx*waterSample[0]+3*cos(p.seed+p.age*2));p.y+=dt*lengthPx*.39*disturbance[1];p.x=clamp(p.x,w*.09,w*.91);p.y=min(p.y,h*.64);
 }
 metabolism(dt);
 wait-=dt;f.gulp=max(0,f.gulp-dt*3.3);
 if(fluid.enabled&&twin.air>=1&&target&&action!=='feed'&&action!=='breathe')wander();
 if(fluid.enabled&&!target&&(wait<=0||twin.air>=1)){
  if(foods.length&&twin.air<1)plan(foods[0].x,foods[0].y,'feed',-85);
  else wander()
 }
 if(target&&fluid.enabled){
  target.age+=dt;
  if(action==='feed'&&foods.length){target.x=foods[0].x;target.y=foods[0].y}
 }
 swim(f,fluid,target,dt);
 projectMouth(f);
 if(target&&fluid.enabled){
  const mouthError=hypot(target.x-f.x,target.y-f.y);
  const contact=action==='feed'||action==='breathe';
  const noseZ=f.cz+shoulder*sin(f.yaw)*cos(f.pitch);
  if((mouthError<(contact?max(4,.017*lengthPx):.05*lengthPx)&&abs(noseZ-target.z)<(contact?.064:.12)*L&&abs(f.turn)<.72)||
     (!contact&&target.age>20))arrive()
 }
 for(let i=0;i<3;i++){
  waterTint[i]+=(moods[mode][0][i]-waterTint[i])*ease(2.35,dt);
  let light=clamp(.98+.085*(.5-f.y/h)+.06*sin(f.x/w*8+t*.61)-.49*(1-f.depth),.61,1.10);
  fishTint[i]+=(moods[mode][1][i]*light-fishTint[i])*ease(2.4,dt);
 }
}
function drawWater(dt){
 ctx.clearRect(0,0,w,h);
 ctx.fillStyle='#cdfbf8';
 for(let p of motes){
  current(p[0],p[1],p[2]-.96,t,waterSample);
  const wakeDepth=disturbance[2];
  p[2]=clamp(p[2]+dt*wakeDepth,.23,1.45);
  const magnify=1/(1-(p[2]-.96)*L/lens);
  p[0]+=dt*(lengthPx/w*magnify*(.61*waterSample[0]+.39*disturbance[0])+(p[0]-.5)*wakeDepth*L/lens*magnify);
  p[1]+=dt*(lengthPx/h*magnify*(.61*waterSample[1]+.39*disturbance[1])+(p[1]-.5)*wakeDepth*L/lens*magnify-.0031*p[2]);
  if(p[0]<0)p[0]++;if(p[0]>1)p[0]--;
  if(p[1]<0)p[1]++;if(p[1]>1)p[1]--;
  let x=p[0]*w+4*sin(t*.27+p[4])+3*cos(t*.61+p[1]*8),y=p[1]*h;
  ctx.globalAlpha=p[3]*(.61+.37*sin(t*.78+p[4]+y*.01))*waterTint[1];
  ctx.beginPath();ctx.arc(x,y,p[2]*min(1,w/650+.4),0,2*PI);ctx.fill()
 }
 ctx.globalAlpha=1;
 if(dt>0&&Math.random()<dt*.87)bubble(w*(Math.random()<.6?rand(.1,.225):rand(.78,.88)),h*rand(.68,.91),rand(1.1,3.7),rand(22,49));
 for(let i=bubbles.length-1;i>=0;i--){
  let p=bubbles[i];current(p.x/w,p.y/h,-.14,t,waterSample);
  p.y-=dt*(p.speed-.46*lengthPx*waterSample[1]);
  p.x+=(sin(t*2.4+p.a)*7+waterSample[0]*lengthPx*.54)*dt;
  if(p.y<h*.034){bubbles.splice(i,1);continue}
  let {x,y,r}=p;
  ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.lineWidth=.73;ctx.strokeStyle='#c5fafb6b';ctx.stroke();
  ctx.beginPath();ctx.arc(x,y,r*.74,3.65,5);ctx.lineWidth=r*.33;ctx.strokeStyle='#f5ffffd0';ctx.stroke();
  ctx.beginPath();ctx.arc(x,y,r*.83,.65,1.9);ctx.strokeStyle='#dbffff72';ctx.stroke()
 }
 for(let i=rings.length-1;i>=0;i--){
  let p=rings[i];p.age+=dt;
  if(p.age>1.12){rings.splice(i,1);continue}
  for(let j=0;j<2;j++){
   let a=p.age-j*.16;if(a<0||a>1)continue;
   let r=(6+62*(1-(1-a)**2))*p.size;
   ctx.strokeStyle='rgba(195,252,255,'+(.54*(1-a)**2)+')';ctx.lineWidth=1.3;
   ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*(p.flat?.16:1),0,0,2*PI);ctx.stroke()
  }
 }
 for(let p of foods){
  let x=p.x,y=p.y,r=clamp(lengthPx*.009,3.3,6);
  let gradient=ctx.createRadialGradient(x-r*.37,y-r*.48,.3,x,y,r);
  gradient.addColorStop(0,'#ffe5a3');gradient.addColorStop(.48,'#d58b41');gradient.addColorStop(1,'#753619');
  ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.fill();
 }
}
let last=0,scanning=false,frozen=false,stepsPending=0,renderFrame=0;
const scan=makeScan();
function frame(time){
 const elapsed=last?(time-last)*.001:1/60;last=time;
 const dt=frozen&&!stepsPending?0:lab.timestep(elapsed,frozen);
 if(dt>0){
 if(frozen)stepsPending--;
 renderFrame++;
 if(scanning)scan.before();
 let steps=Math.ceil(dt*(detail?240:120))||1;for(let i=0;i<steps;i++){t+=dt/steps;update(dt/steps)}
 model.pose(fish,t,dt);
 lab.advance(dt);
 if(scanning)scan.record(dt,detail?max(.0001,(time-(frame.prev||time-16.67))*.001):elapsed);frame.prev=time;
 }else if(scan.resized)model.pose(fish,t,0);
 if(!dt&&!scan.dirty&&!scan.resized){lab.record(time,false);requestAnimationFrame(frame);return}
 renderer(w,h,t,waterTint,fishTint);drawWater(dt);
 if(scanning)scan.draw();else scan.resized=scan.dirty=false;
 lab.record(time,true);
 requestAnimationFrame(frame);
}
function loadImage(src){
 return new Promise((resolve,reject)=>{let i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src})
}
Promise.all(['habitat.png','atlas.png','portrait.png'].map(loadImage)).then(([bg,a,portrait])=>{
 scan.prepare(a);renderer=createRenderer(scene,bg,a,model,portrait);requestAnimationFrame(frame);
});
scene.addEventListener('webglcontextlost',e=>e.preventDefault());
scene.addEventListener('webglcontextrestored',()=>location.reload());
let timer;
function notice(s,ms=1850){
 clearTimeout(timer);$('tip').textContent=s;$('tip').style.opacity=1;
 timer=setTimeout(()=>$('tip').style.opacity=0,ms)
}
function sizePanel(show){
 $('sizer').hidden=!show;$('size').setAttribute('aria-expanded',show)
}
function displaySize(){
 $('sizeRange').value=sizePercent;
 $('sizeValue').textContent=sizePercent+'%';
 $('sizeRange').setAttribute('aria-valuetext',sizePercent+'%')
}
function adjustSize(n){
 sizeFish(n);displaySize();
 scan.resized=scan.dirty=true;
 try{localStorage.setItem('prism.size',n)}catch{}
}
displaySize();
$('sizeRange').oninput=e=>adjustSize(Number(e.target.value));
$('resetSize').onclick=()=>adjustSize(100);
$('size').onclick=()=>{
 const open=$('sizer').hidden;lights(false);sizePanel(open);
 if(open)$('sizeRange').focus({preventScroll:true})
};
function lights(show){
 sizePanel(false);
 $('light').setAttribute('aria-expanded',String(show));$('lights').hidden=!show
}
$('light').onclick=()=>lights($('lights').hidden);
document.querySelectorAll('[data-time]').forEach(btn=>btn.onclick=()=>{
 mode=+btn.dataset.time;
 document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
 $('light').querySelector('use').setAttribute('href',btn.querySelector('use').getAttribute('href'));
 lights(false);$('light').focus({preventScroll:true})
});
$('feed').onclick=()=>{
 lights(false);
 if(foods.length){notice('Still eating',1150);return}
 if(scanning)scan.interact();
 let sign=fish.x<w*.5?1:-1;
 let x=w*(sign===1?.59:.41);
 for(let i=0;i<3;i++){
  foods.push({x:x+i*sign*min(lengthPx*.095,w*.066),y:h*(.032-i*.026),age:0,seed:rand(0,7)})
 }
 pop(480,.06);target=null;fish.coast=fish.yaw;fish.restPitch=fish.pitch;action='hover';wait=.18;
};
function zen(state){
 lights(false);document.body.classList.toggle('zen',state);$('hud').inert=state;
 if(state)notice('Tap anywhere to show controls',2100);
 else $('tip').style.opacity=0
}
$('hideUI').onclick=()=>zen(true);
$('tank').addEventListener('pointerdown',e=>{
 if($('hud').inert){zen(false);return}
 if(!$('lights').hidden||!$('sizer').hidden){lights(false);return}
 let x=e.clientX,y=e.clientY;
 if(scanning&&scan.tap(x,y))return;
 lab.cancelForInteraction();
 ring(x,y,.79,false);pop(380,.045);
 if(!foods.length&&action!=='breathe')plan(clamp(x,w*.055,w*.945),clamp(y,h*.15,h*.78),'look',360);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){lights(false);if($('hud').inert)zen(false)}
 if((e.key===' '||e.key==='Enter')&&$('hud').inert){e.preventDefault();zen(false)}
});
const full=$('full');
function syncFull(){
 const active=!!(document.fullscreenElement||document.webkitFullscreenElement);
 full.querySelector('use').setAttribute('href',active?'#contract':'#expand');
 full.title=active?'Exit full screen':'Full screen';full.setAttribute('aria-label',full.title)
}
if(!(document.fullscreenEnabled||document.webkitFullscreenEnabled))full.hidden=true;
full.onclick=async()=>{
 lights(false);
 try{
  if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else await (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement);
 }catch{zen(true)}
}
for(let type of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(type,syncFull);
let ac,master,on=false;
function pop(pitch,volume){
 if(!on)return;
 let osc=ac.createOscillator(),v=ac.createGain(),time=ac.currentTime;
 osc.frequency.setValueAtTime(pitch,time);osc.frequency.exponentialRampToValueAtTime(pitch*1.82,time+.066);
 v.gain.setValueAtTime(.0001,time);v.gain.exponentialRampToValueAtTime(volume,time+.008);v.gain.exponentialRampToValueAtTime(.0001,time+.13);
 osc.connect(v).connect(master);osc.start();osc.stop(time+.17)
}
function ambient(){
 ac=new (window.AudioContext||window.webkitAudioContext)();
 master=ac.createGain();master.gain.value=0;master.connect(ac.destination);
 let noise=ac.createBuffer(2,ac.sampleRate*7,ac.sampleRate);
 for(let channel=0;channel<2;channel++){
  let data=noise.getChannelData(channel),brown=0;
  for(let i=0;i<data.length;i++){brown=(brown+rand(-.032,.032))*.982;data[i]=brown}
 }
 let source=ac.createBufferSource();source.buffer=noise;source.loop=true;
 let low=ac.createBiquadFilter();low.type='lowpass';low.frequency.value=560;
 let high=ac.createBiquadFilter();high.type='highpass';high.frequency.value=75;
 source.connect(low).connect(high).connect(master);source.start();
 function trickle(){
  if(on&&document.visibilityState==='visible')pop(rand(245,610),rand(.009,.026));
  setTimeout(trickle,rand(130,1350));
 }trickle()
}
$('sound').onclick=async()=>{
 lights(false);try{
 if(!ac)ambient();await ac.resume();on=!on;
 master.gain.setTargetAtTime(on?.62:0,ac.currentTime,.17);
 $('sound').setAttribute('aria-pressed',String(on));$('sound').setAttribute('aria-label',on?'Mute aquarium sounds':'Turn on aquarium sounds');
 $('sound').querySelector('use').setAttribute('href',on?'#audio':'#muted');
 if(on)pop(420,.06);
 }catch{notice('Audio unavailable in this browser')}
};
document.addEventListener('visibilitychange',()=>{
 last=0;if(ac&&on){if(document.hidden)ac.suspend();else ac.resume()}
});

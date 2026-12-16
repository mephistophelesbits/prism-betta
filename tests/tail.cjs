const fs=require('node:fs'),assert=require('node:assert/strict');
const engine=['model','swim','wake','aquarium'].map(file=>fs.readFileSync(__dirname+'/../dist/'+file+'.js','utf8')).join('\n').split('function drawWater')[0];
const window={addEventListener(){}},document={getElementById:()=>({getContext:()=>({setTransform(){}})})},devicePixelRatio=1;
let innerWidth=1300,innerHeight=820;
let seed=991;
Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
function pop(){}
function run(){
 // Apply a localised pulse above the trunk and then let both fins recover.
 const upper=makeMedian(2),lower=makeMedian(3),m0=makeSwimmer();
 const f0={...fish,cx:0,cy:0,cz:0,yaw:0,pitch:0,bank:0,drive:0};
 const step=()=>{for(const fin of [upper,lower])
  solveMedian(f0,m0,fin,1/120,[-1,0,0],[0,0,1],[0,-1,0])};
 fluid.currentScale=0;
 step();assert.equal(upper.peak+lower.peak,0);
 for(let i=0;i<90;i++){
  if(i%5===0)wake.advance(1/24,push=>push(.23,-.20,0,0,0,1.4));
  step()
 }
 const high=upper.peak,low=lower.peak;
 console.log('Dorsal and anal bend in BL during upper current:',high,low);
 assert(high>low*2&&high>.002);
 assert(upper.panels[8].offset>upper.panels[6].offset);
 assert.equal(medianBend(upper,750,300,0),0);
 wake=makeWake(32,24);
 for(let i=0;i<480;i++)step();
 assert(upper.peak+lower.peak<high*.005);
 const compare=[];fluid.currentScale=0;
 for(const stiffness of [.5,1,2]){
  const m=makeSwimmer(),f={...fish,cx:0,cy:0,cz:0,yaw:0,pitch:0,bank:0};
  m.currentScale=0;m.enabled=false;m.fan.stiffness=stiffness;
  const F=[-1,0,0],R=[0,0,1],U=[0,-1,0];
  wake=makeWake(32,24);
  for(let i=0;i<40;i++)solveFan(f,m,1/120,F,R,U);
  assert.equal(m.fan.peak,0);
  // A sustained cross-current above the spine, with no motor activity.
  for(let i=0;i<120;i++){
   if(i%5===0)wake.advance(1/24,push=>push(.62,-.14,0,0,0,1.4));
   solveFan(f,m,1/120,F,R,U)
  }
  const upper=m.fan.panels[15],lower=m.fan.panels[19];
  assert(upper.water[2]>lower.water[2]&&upper.offset>lower.offset);
  const reaction=m.fan.panels.reduce((v,p)=>v+p.fz,0);
  assert(abs(reaction-m.forces.tail[2])<1e-9);
  compare.push(m.fan.peak);
  const original=m.fan.peak;
  wake=makeWake(32,24);
  for(let i=0;i<480;i++)solveFan(f,m,1/120,F,R,U);
  assert(m.fan.peak<.02*original)
 }
 console.log('Matched cross-current | peak deformation (% BL) at 0.5, 1, 2x:',compare.map(x=>(x*100).toFixed(3)));
 assert(compare[0]>compare[1]&&compare[1]>compare[2]);
 fluid.currentScale=0;
 fish.cx=.78*L;fish.cy=0;plan(w*.16,h*.5,'cruise',0);target.speed=.39;target.arc=0;
 let minPeak=Infinity,maxPeak=0;
 for(let i=0;i<24*14;i++){
  for(let j=0;j<5;j++){t+=1/120;update(1/120)}
  wake.advance(1/24,injectStroke);
  maxPeak=max(maxPeak,fluid.fan.peak);
  assert(Number.isFinite(fluid.thrust)&&fluid.fan.peak<.15);
  if(!target){minPeak=t;break}
 }
 console.log('Straight swim, arrival time and max bend in BL:',minPeak,maxPeak);
 assert(minPeak<14&&maxPeak>.001);
 const expected=fluid.forces.tail.map((x,k)=>-2.1*(x+fluid.forces.median[k]));
 const net=[0,0,0];let count=0;
 injectStroke((x,y,z,...v)=>{if(count++<65)v.forEach((e,k)=>net[k]+=e)});
 assert(count===67);
 assert(net.every((e,k)=>abs(e-expected[k])<1e-8))
}
eval(engine+'\n('+run.toString()+')()');

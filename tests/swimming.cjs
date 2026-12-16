// Deterministic headless checks on the real physics with only DOM/audio stubbed.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=['model','swim','wake','aquarium'].map(name=>fs.readFileSync(__dirname+'/../dist/'+name+'.js','utf8')).join('\n').split('function drawWater')[0];
function simulation(width,height,seed,run){
 const env={assert,innerWidth:width,innerHeight:height,seed,devicePixelRatio:1,
  window:{addEventListener(){}},document:{getElementById(){return {getContext(){return {setTransform(){}}}}}},pop(){}};
 return vm.runInNewContext('Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);\n'+source+`
 function advance(seconds,dt=1/120){
  for(let i=0;i<Math.round(seconds/dt);i++){
   const pos=[fish.cx,fish.cy,fish.cz],vel=[fluid.vx,fluid.vy,fluid.vz];
   t+=dt;update(dt);
   const v=[fluid.vx,fluid.vy,fluid.vz],xyz=[fish.cx,fish.cy,fish.cz];
   for(let k=0;k<3;k++){
    assert(abs(v[k]-vel[k]-dt*fluid.forces.net[k])<1e-9);
    assert(abs(xyz[k]-pos[k]-dt*L*v[k])<1e-8)
   }
   assert(Number.isFinite(fish.yaw+fish.pitch+fish.bank));
   assert(fish.speed/L<1.5)
  }
 }
 (${run.toString()})()
 `,env);
}
for(const [width,height] of [[390,844],[1400,900],[844,390]]){
 for(let i=1;i<=6;i++){
  simulation(width,height,i,()=>{
   plan(.81*w,.4*h,'look',360);advance(11);
   assert(!target||target.type!=='look');
   const sign=fish.x<w*.5?1:-1;
   for(let j=0;j<3;j++)foods.push({x:w*(sign===1?.59:.41)+j*sign*min(lengthPx*.095,w*.066),y:h*(.032-j*.026),age:0,seed:rand(0,7)});
   target=null;wait=.18;action='hover';fish.coast=fish.yaw;fish.restPitch=fish.pitch;
   advance(18);assert.equal(foods.length,0);
   model.pose(fish,t,1/60);
   assert(model.positions.every(Number.isFinite))
  })
 }
}
console.log('Passed 18 turn, feeding and mesh runs.');
const drift=simulation(1400,900,1,()=>{
 fluid.enabled=false;fluid.currentScale=0;fluid.vx=-.35;
 const start=fish.cx;
 plan(.95*w,.4*h,'look',360);advance(1);
 const glide=fluid.vx;
 assert(glide<0&&glide>-.35&&fish.cx<start);
 advance(4);
 assert(hypot(...fluid.forces.fins)===0&&abs(fluid.vx)<.003);
 assert(fluid.vy>.003&&fluid.vy<.007);
 assert(fluid.joints.every(j=>j.left===0&&j.right===0));
 return {glideAfterOneSec:glide,sinkAfterFiveSec:fluid.vy}
});
console.log('Passive test (BL/s)',drift);
simulation(1400,900,1,()=>{
 fluid.currentScale=0;wait=60;
 const y=fish.cy;advance(5);
 assert(fish.cy>y&&fish.cy-y<L*.014);
 let maxLift=0,vy=1;
 for(let i=0;i<120;i++){advance(.05);maxLift=max(maxLift,fluid.support);vy=min(vy,fluid.vy)}
 assert(maxLift>.6&&vy<0)
});
console.log('Passed slow sinking and corrective fin strokes.');
for(const [width,height] of [[360,740],[390,844],[430,932]]){
 simulation(width,height,2,()=>{
  assert(abs(lengthPx/w-.46)<.001);
  plan(.81*w,.4*h,'look',360);
  let lag=0;
  for(let frame=0;frame<=20;frame++){
   if(frame)advance(.2);
   const j=fluid.joints;
   lag=max(lag,abs(j[0].follow-j.at(-1).follow));
   model.pose(fish,t,1/60);
   const vertices=model.positions;
   let left=w,right=0;
   for(let i=0;i<vertices.length;i+=7){
    left=min(left,vertices[i]);right=max(right,vertices[i])
   }
   assert(left>=0&&right<=w,'The turn should keep the entire fish in frame');
   if(!frame)assert((right-left)/w<.52)
  }
  assert(lag>.1,'Steering should reach the shoulders before the tail')
 })
}
console.log('Passed portrait sizing, turn clearance and steering delay at three phone sizes.');
for(const [width,height,percent] of [[390,844,60],[844,390,135],[1440,900,100]]){
 simulation(width,height,percent,()=>{
  const old=fish.unit*fish.cx,waterGrid=wake,original=lengthPx;
  const pct=innerWidth===390?60:innerWidth===844?135:100;
  sizeFish(pct);
  assert(Math.abs(fish.unit*fish.cx-old)<1e-6);
  assert.equal(wake,waterGrid);
  assert(Math.abs(lengthPx/original-pct/100)<1e-6);
  twin.air=.999;wait=46;advance(.2);
  assert.equal(action,'breathe');assert.equal(twin.gulps,0);
  advance(17);
  assert.equal(twin.gulps,1);assert(twin.air<.6);
  twin.fatigue=.9;twin.air=0;target=null;
  const nearPlants=(fish.x/w<.22||fish.x/w>.76)&&fish.y/h>.48;
  wander();
  if(nearPlants){assert.equal(target,null);assert.equal(action,'rest')}
  else assert.equal(target.intent,'shelter');
  const end=target;
  for(let i=0;i<90&&end&&target===end;i++)advance(.25);
  assert.equal(action,'rest');
  const before=twin.fatigue;advance(6);assert(twin.fatigue<before);
  sizeFish(100);assert(abs(lengthPx-original)<1e-6)
 })
}
simulation(390,844,11,()=>{
 twin.air=0;fish.drive=0;metabolism(1);
 const resting=twin.air;
 twin.air=0;fish.drive=.8;metabolism(1);assert(twin.air>resting*1.5);
 foods.push({x:w*.59,y:.07*h,age:0,seed:1});wait=0;
 advance(11);assert.equal(twin.pellets,1);assert(twin.meal);assert(twin.full>.4);
 twin.full=twin.fatigue=0;Math.random=()=>.2;wander();
 assert.equal(target.intent,'memory');assert.equal(target.x,twin.meal.x*w);
 wander();assert.notEqual(target.intent,'memory')
});
console.log('Passed scaling, surfacing, shelter, recovery, exertion and food memory.');

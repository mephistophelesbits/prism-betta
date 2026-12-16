const fs=require('node:fs'),assert=require('node:assert/strict');
const engine=['model','swim','wake','aquarium'].map(file=>fs.readFileSync(__dirname+'/../dist/'+file+'.js','utf8')).join('\n').split('function drawWater')[0];
const window={addEventListener(){}},document={getElementById:()=>({getContext:()=>({setTransform(){}})})},devicePixelRatio=1;
let innerWidth=1300,innerHeight=820;
let seed=991;
Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
function pop(){}
function run(){
 for(const [nx,ny] of [[32,24],[23,34]]){
  const g=makeWake(nx,ny);
  g.advance(1/24,()=>{});
  assert.equal(g.stats.energy,0);
  for(let tick=0;tick<16;tick++)g.advance(1/24,put=>put(0,0,0,1,0,.4));
  const old={...g.stats};
  assert(old.divAfter<.2*old.divBefore);
  assert(Math.max(...g.spin)>.05&&Math.min(...g.spin)<-.05);
  assert(g.sample(0,0,0,[])[0]>.01);
  assert(g.paths.length>0);
  g.advance(0,()=>assert.fail());
  assert.equal(old.energy,g.stats.energy);
  g.advance(.5,()=>{});
  assert(g.stats.energy<old.energy&&g.stats.energy>0);
  g.advance(4,()=>{});
  assert(g.stats.energy<.04*old.energy);
  console.log('Grid',g.dims,'RMS divergence before / after',old.divBefore,old.divAfter,'remaining energy',g.stats.energy/old.energy)
 }
 let peak=0,tracers=0;
 function tick(){
  for(let i=0;i<5;i++){t+=1/120;update(1/120)}
  model.pose(fish,t,1/24);
  wake.advance(1/24,injectStroke);
  assert(Number.isFinite(wake.stats.peak+fish.cx));
  peak=max(peak,wake.stats.peak);tracers=max(tracers,wake.paths.length)
 }
 for(const size of [[1300,820],[390,844]]){
  [innerWidth,innerHeight]=size;resize();
  fluid.currentScale=0;plan(w*.8,h*.45,'look',360);
  for(let i=0;i<24*10;i++)tick();
  assert(target?.type!=='look');
  foods.push({x:w*.41,y:0,age:0,seed:1});target=null;wait=0;
  for(let i=0;i<24*11;i++)tick();
  assert.equal(foods.length,0)
 }
 console.log('Coupled swim test',peak,'BL/s peak flow,',tracers,'max tracers');
 assert(peak>.04&&peak<3&&tracers>10)
}
eval(engine+'\n('+run.toString()+')()');

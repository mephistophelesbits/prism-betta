// Run with Node and the optional webgpu (Dawn) package on a Vulkan host.
// node tests/compute.cjs [refinement] [steps]
const {create,globals}=require('webgpu'),fs=require('node:fs');
Object.assign(globalThis,globals);
Object.defineProperty(navigator,'gpu',{value:create([]),configurable:true});
const source=['model','swim','wake','compute','aquarium'].map(f=>fs.readFileSync(__dirname+'/../dist/'+f+'.js','utf8')).join('\n').split('function drawWater')[0];
const window={addEventListener(){}},document={getElementById(){return {getContext(){return {setTransform(){}}}}}},innerWidth=1300,innerHeight=820,devicePixelRatio=1;
function pop(){}
async function check(){
 const r=Number(process.argv[2]||2),ticks=Number(process.argv[3]||12);
 detail=r;
 const backend=await gpuWake(wake,r,e=>{console.error(e);process.exit(1)});
 plan(.78*w,h*.42,'look',200);
 for(let i=0;i<ticks;i++){
  for(let j=0;j<4;j++){t+=1/240;update(1/240)}
  model.pose(fish,t,1/60);
  await backend.advance();
  const s=wake.stats;
  console.log(i,s.divBefore,s.divAfter,s.peak,backend.metrics.stepMs);
  if(!(s.peak>0&&s.peak<5&&s.divAfter<s.divBefore))throw Error('Projection failed');
 }
 if(!fluid.fan.panels.some(p=>Math.abs(p.probe[2])>1e-6))throw Error('No coupling');
 console.log(backend.metrics);
 const count=backend.metrics.completed;
 const first=backend.advance(),second=backend.advance();
 if(backend.ready())throw Error('Unbounded queue');
 await Promise.all([first,second]);
 if(!backend.ready()||backend.metrics.completed!==count+2)throw Error('Staging failed');
 console.log('Two-slot queue passed');
 backend.destroy();
}
eval(source+'\n('+check.toString()+')()').then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});

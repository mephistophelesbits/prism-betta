// Run with Node and @napi-rs/canvas. Test the production rasterizer
// using an all-black texture to catch accidental brightness keying.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const source=['model','swim','wake','aquarium'].map(f=>fs.readFileSync(__dirname+'/../dist/'+f+'.js','utf8')).join('\n').split('function drawWater')[0];
const window={addEventListener(){}},document={getElementById:()=>({getContext:()=>({setTransform(){}})}),createElement:()=>createCanvas(1,1)};
const innerWidth=1152,innerHeight=720,devicePixelRatio=1,scanning=false;
function pop(){}
function run(){
 const canvas=createCanvas(w,h),ctx=canvas.getContext('2d'),dark=createCanvas(1536,1024);
 dark.getContext('2d').fillRect(0,0,1536,1024);
 const draw=softRenderer(canvas,dark,model,dark,dark);
 const p=model.positions,segments=model.patches;
 assert(model.indices.every((v,i)=>(model.points[v].kind===0)===(i<model.skinCount)));
 fish.cx=fish.cy=fish.cz=fish.pitch=fish.drive=0;fish.calm=1;
 for(let yaw of [0,.75,PI/2,PI,PI*1.5]){
  fish.yaw=yaw;
  model.pose(fish,0,1);
  assert(p.every(Number.isFinite));
  draw(w,h,0,[1,1,1],[1,1,1]);
  const rgba=ctx.getImageData(0,0,w,h).data;
  let checked=0;
  model.points.forEach((v,i)=>{
   if(v.kind)return;
   assert.equal(p[i*7+6],1);
   if(v.a>20&&!(v.x<80&&v.x>40&&v.y>429&&v.y<455))return;
   const x=Math.round(p[7*i]),y=Math.round(p[7*i+1]);
   // Test interior pixels even near the contour.
   if([-2,2,-2*w,2*w].every(k=>rgba[4*(y*w+x+k)+3]===255)){
    assert.equal(rgba[4*(y*w+x)+3],255);checked++
   }
  });
  assert(checked>5);
  if(yaw===0)for(const {start,n,m} of segments.slice(0,3)){
   const depths=[];
   for(let i=start;i<start+(n+1)*(m+1);i++){
    const v=model.points[i];
    if(v.r>.6)depths.push(p[7*i+2])
   }
   assert(Math.max(...depths)-Math.min(...depths)>100);
  }
 }
 console.log('Opaque dark eyes and lips at five angles. All three membranes retain depth at rest.')
}
eval(source+'\n('+run.toString()+')()')

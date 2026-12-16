'use strict';
// MAC grid with velocities stored on low faces. Only fin probes, a
// coarse velocity lattice and XZ reductions leave GPU memory each step.
function fluidKernel(nx,ny,nz,r){
 return `
const size=vec3i(${nx},${ny},${nz});
const last=size-vec3i(1);
const ratio=${r};
const coarse=size/vec3i(ratio);
const nc=coarse.x*coarse.y*coarse.z;
const h=0.095/f32(ratio);
const dt=1.0/60.0;
const origin=vec3f(-0.5*f32(size.x)*h,-0.5*f32(size.y)*h,-1.61);
const X=vec3i(1,0,0);
const Y=vec3i(0,1,0);
const Z=vec3i(0,0,1);
struct Point { pos:vec4f, force:vec4f }
@group(0) @binding(0) var<storage,read_write> vel:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> adv:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> pressure:array<f32>;
@group(0) @binding(3) var<storage,read_write> rhs:array<f32>;
@group(0) @binding(4) var<storage,read> src:array<Point>;
@group(0) @binding(5) var<storage,read_write> outputData:array<vec4f>;
fn id(p:vec3i)->i32{return p.x+size.x*(p.y+size.y*p.z);}
fn v(p:vec3i)->vec3f{return vel[id(clamp(p,vec3i(0),last))].xyz;}
fn interp(p:vec3f)->vec3f{
 let x=clamp(p,vec3f(0),vec3f(last));let q=vec3i(x);let a=fract(x);
 return mix(mix(mix(v(q),v(q+X),a.x),mix(v(q+Y),v(q+Y+X),a.x),a.y),
            mix(mix(v(q+Z),v(q+X+Z),a.x),mix(v(q+Y+Z),v(q+X+Y+Z),a.x),a.y),a.z);
}
@compute @workgroup_size(8,4,4)
fn transport(@builtin(global_invocation_id) gid:vec3u){
 let i=vec3i(gid);if(any(i>=size)){return;}
 let a=v(i);let east=v(i+X);let south=v(i+Y);let front=v(i+Z);
 let center=0.5*(a+vec3f(east.x,south.y,front.z));
 // Semi-Lagrangian advection and six-neighbour viscous diffusion.
 let diff=0.00026*dt/(h*h);
 var u=interp(vec3f(i)-center*(dt/h))*(1.0-6.0*diff)
    +diff*(east+south+front+v(i-X)+v(i-Y)+v(i-Z));
 u*=exp(-0.27*dt);
 let pos=origin+(vec3f(i)+0.5)*h;
 if(all(pos>=src[0].pos.xyz)&&all(pos<=src[0].force.xyz)){
  for(var n=1;n<=67;n++){
   let delta=(pos-src[n].pos.xyz)/0.065;
   let d=dot(delta,delta);
   if(d<9.0){
    let face=vec3f(d)-delta*(h/0.065)+vec3f(0.25*h*h/(0.065*0.065));
    u+=dt*1.65*src[n].force.xyz*exp(-0.5*face);
   }
  }
  // Soft immersed body boundary with a local velocity penalty.
  var nearest=1.0;var body=vec3f(0);
  for(var n=68;n<84;n++){
   let d=pos-src[n].pos.xyz;
   let dy=dot(d,src[84].pos.xyz);
   let distance=(dot(d,d)-dy*dy)*src[n].pos.w+dy*dy*src[n].force.w;
   if(distance<nearest){nearest=distance;body=src[n].force.xyz;}
  }
  u=mix(u,body,0.48*(1.0-smoothstep(0.1,1.0,nearest)));
 }
 adv[id(i)]=vec4f(select(u,vec3f(0),i==vec3i(0)),0);
}
fn high(p:vec3i,k:i32)->f32{
 if(p[k]>=size[k]){return 0.0;}return adv[id(p)][k];
}
@compute @workgroup_size(8,4,4)
fn divergence(@builtin(global_invocation_id) gid:vec3u){
 let i=vec3i(gid);if(any(i>=size)){return;}
 let q=id(i);let a=adv[q];
 rhs[q]=high(i+X,0)-a.x+high(i+Y,1)-a.y+high(i+Z,2)-a.z;
 pressure[q]*=0.8;
}
// Red-black SOR. Each dispatch reads only opposite-colour neighbours.
fn sor(gid:vec3u,parity:i32){
 var i=vec3i(gid);i.x=2*i.x+((i.y+i.z+parity)&1);
 if(any(i>=size)){return;}
 let q=id(i);let a=size.x;let b=a*size.y;
 var total = -rhs[q];var count=0.0;
 if(i.x>0){total+=pressure[q-1];count+=1;}
 if(i.y>0){total+=pressure[q-a];count+=1;}
 if(i.z>0){total+=pressure[q-b];count+=1;}
 if(i.x<last.x){total+=pressure[q+1];count+=1;}
 if(i.y<last.y){total+=pressure[q+a];count+=1;}
 if(i.z<last.z){total+=pressure[q+b];count+=1;}
 pressure[q]+=1.68*(total/count-pressure[q]);
}
@compute @workgroup_size(8,4,4)
fn red(@builtin(global_invocation_id) gid:vec3u){sor(gid,0);}
@compute @workgroup_size(8,4,4)
fn black(@builtin(global_invocation_id) gid:vec3u){sor(gid,1);}
@compute @workgroup_size(8,4,4)
fn project(@builtin(global_invocation_id) gid:vec3u){
 let i=vec3i(gid);if(any(i>=size)){return;}
 let q=id(i);
 let grad=vec3f(pressure[q])-vec3f(pressure[id(max(i-X,vec3i(0)))],
  pressure[id(max(i-Y,vec3i(0)))],pressure[id(max(i-Z,vec3i(0)))]);
 vel[q]=vec4f(adv[q].xyz-grad,0);
}
@compute @workgroup_size(64)
fn probes(@builtin(global_invocation_id) gid:vec3u){
 let n=i32(gid.x);
 if(n<nc){
  let i=vec3i(n%coarse.x,(n/coarse.x)%coarse.y,n/(coarse.x*coarse.y));
  let p=(vec3f(i)+0.5)*f32(ratio)-0.5;
  let off=0.5*f32(ratio-1);
  outputData[n]=vec4f(interp(p-vec3f(off,0,0)).x,interp(p-vec3f(0,off,0)).y,interp(p-vec3f(0,0,off)).z,0);
 }else if(n<nc+65){
  let p=(src[n-nc+1].pos.xyz-origin)/h-0.5;
  let inside=all(p>=vec3f(-0.5))&&all(p<vec3f(size)-0.5);
  let u=vec3f(interp(p+vec3f(0.5,0,0)).x,interp(p+vec3f(0,0.5,0)).y,interp(p+vec3f(0,0,0.5)).z);
  outputData[n]=vec4f(select(vec3f(0),u,inside),0);
 }
}
@compute @workgroup_size(8,8)
fn columns(@builtin(global_invocation_id) gid:vec3u){
 let x=i32(gid.x);let z=i32(gid.y);
 if(x>=size.x||z>=size.z){return;}
 var before=0.0;var after=0.0;var spin=0.0;var speed=0.0;
 for(var y=0;y<size.y;y++){
  let i=vec3i(x,y,z);let a=v(i);
  let plus=vec3f(v(i+X).x,v(i+Y).y,v(i+Z).z);
  let div=dot(select(plus,vec3f(0),i==last)-a,vec3f(1));
  let curl=(a.x-v(i-Z).x-a.z+v(i-X).z)/h;
  if(abs(curl)>abs(spin)){spin=curl;}
  speed=max(speed,dot(a,a));
  let b=rhs[id(i)];before+=b*b;after+=div*div;
 }
 outputData[nc+65+x+z*size.x]=vec4f(spin,before,after,speed);
}`
}
// Build an isolated device for a preset. Two asynchronous staging slots
// bound input latency and prevent an unbounded submission backlog.
async function gpuWake(grid,r,failed){
 const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
 if(!adapter)throw Error('No WebGPU adapter. Try a desktop browser with hardware acceleration enabled.');
 const [nx,ny,nz]=grid.dims.map(n=>n*r),N=nx*ny*nz,nc=N/(r*r*r);
 const bytes=N*16,steps=4*r,info=adapter.info;
 if(bytes>Math.min(adapter.limits.maxStorageBufferBindingSize,adapter.limits.maxBufferSize)||N>12582912)
  throw Error('Grid exceeds the buffer budget. Try a lower profile or landscape orientation.');
 const timed=adapter.features.has('timestamp-query');
 const d=await adapter.requestDevice({requiredLimits:{maxStorageBufferBindingSize:bytes},
   requiredFeatures:timed?['timestamp-query']:[]});
 let dead=false,serial=0,received=0;
 function destroy(){dead=true;d.destroy()}
 function fail(e){if(!dead){destroy();failed(e)}}
 d.lost.then(fail);d.onuncapturederror=e=>fail(e.error);
 try{
  d.pushErrorScope('out-of-memory');d.pushErrorScope('validation');
  const mod=d.createShaderModule({code:fluidKernel(nx,ny,nz,r)});
  const names=['transport','divergence','red','black','project','probes','columns'];
  const kernels={};
  await Promise.all(names.map(async name=>{
   kernels[name]=await d.createComputePipelineAsync({layout:'auto',compute:{module:mod,entryPoint:name}})
  }));
  const U=GPUBufferUsage,buf=(size,usage)=>d.createBuffer({size,usage});
  const inputs=new Float32Array(85*8),length=16*(nc+65+nx*nz);
  const fields=[buf(bytes,U.STORAGE),buf(bytes,U.STORAGE),buf(N*4,U.STORAGE),buf(N*4,U.STORAGE),
   buf(inputs.byteLength,U.STORAGE|U.COPY_DST),buf(length,U.STORAGE|U.COPY_SRC)];
  const slots=Array.from({length:2},()=>({busy:false,buffer:buf(length+16,U.MAP_READ|U.COPY_DST)}));
  const query=timed?d.createQuerySet({type:'timestamp',count:2}):null;
  const times=timed?buf(16,U.QUERY_RESOLVE|U.COPY_SRC):null;
  const groups={};
  const bindings=[[0,1,4],[1,2,3],[2,3],[2,3],[0,1,2],[0,4,5],[0,3,5]];
  names.forEach((n,i)=>groups[n]=d.createBindGroup({layout:kernels[n].getBindGroupLayout(0),
    entries:bindings[i].map(binding=>({binding,resource:{buffer:fields[binding]}}))}));
  const validation=await d.popErrorScope(),oom=await d.popErrorScope();
  if(validation||oom||dead)throw Error(validation?.message||'Unable to allocate GPU buffers.');
  const metrics={dims:[nx,ny,nz],cells:N,iterations:steps,backend:'WebGPU',
   adapter:[info?.vendor,info?.architecture].filter(Boolean).join(' ')||'WebGPU',
   memoryMiB:Math.ceil((N*40+3*length)/1048576),stepMs:null,completed:0};
  const map=new Float32Array(nx*nz);
  const panels=[...fluid.fan.panels,...fluid.dorsal.panels,...fluid.anal.panels];
  const previous=new Float32Array(48);
  function upload(){
   inputs.fill(0);let count=0;
   for(let k=0;k<3;k++){inputs[k]=100;inputs[k+4]=-100}
   function point(x,y,z,fx,fy,fz,radius=1,height=1){
    const j=8*(++count);
    inputs.set([x,y,z,1/(radius*radius),fx,fy,fz,1/(height*height)],j);
    for(let k=0;k<3;k++){
     inputs[k]=Math.min(inputs[k],inputs[j+k]-.21);
     inputs[k+4]=Math.max(inputs[k+4],inputs[j+k]+.21)
    }
   }
   injectStroke(point);
   const {bones,origin}=model;
   for(let i=0;i<16;i++){
    const b=bones[i*6+2],pos=[],velocity=[];
    const x=i*60+44,top=profile(sections,x),bottom=profile(sections,x,2);
    for(let k=0;k<3;k++){
     pos[k]=(origin[k]+b[k]+b[3+k]*((top+bottom)*.5-433))/L;
     velocity[k]=serial?clamp((pos[k]-previous[3*i+k])*60,-2,2):0;
     previous[3*i+k]=pos[k]
    }
    point(...pos,...velocity,Math.max(.026,profile(sections,x,3)/L),Math.max(.025,(bottom-top)*.5/L))
   }
   inputs.set(bones[35].subarray(3,6),84*8);
   d.queue.writeBuffer(fields[4],0,inputs);
  }
  function consume(data){
   let q=0;
   for(let k=1;k<=grid.dims[2];k++)for(let j=1;j<=grid.dims[1];j++){
    let a=k*grid.sz+j*grid.sx+1;
    for(let i=0;i<grid.dims[0];i++,a++,q+=4){
     grid.u[a]=data[q];grid.v[a]=data[q+1];grid.w[a]=data[q+2]
    }
   }
   for(const panel of panels){
    const probe=panel.probe??=[0,0,0];
    for(let k=0;k<3;k++)probe[k]=clamp(data[q+k],-.85,.85);
    q+=4
   }
   let before=0,after=0,peak=0,spin=0;
   for(let i=0;i<map.length;i++,q+=4){
    map[i]=data[q];spin=Math.max(spin,Math.abs(data[q]));
    before+=data[q+1];after+=data[q+2];peak=Math.max(peak,data[q+3])
   }
   const cell=grid.h/r;
   if(!Number.isFinite(before+after+peak+spin)||peak>64)throw Error('Unstable flow');
   grid.accept();
   Object.assign(grid.stats,{peak:Math.sqrt(peak),spin,divBefore:Math.sqrt(before/N)/cell,divAfter:Math.sqrt(after/N)/cell});
   metrics.completed++;
  }
  async function advance(){
   const slot=slots.find(s=>!s.busy);if(dead||!slot)return;
   slot.busy=true;
   try{
    upload();const tick=++serial;
    const enc=d.createCommandEncoder(),pass=enc.beginComputePass(timed?{
     timestampWrites:{querySet:query,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1}
    }:{});
    const dispatch=(key,x=nx/8,y=ny/4,z=nz/4)=>{
     pass.setPipeline(kernels[key]);pass.setBindGroup(0,groups[key]);
     pass.dispatchWorkgroups(Math.ceil(x),Math.ceil(y),Math.ceil(z))
    };
    dispatch('transport');dispatch('divergence');
    for(let i=0;i<steps;i++){dispatch('red',nx/16);dispatch('black',nx/16)}
    dispatch('project');dispatch('probes',(nc+65)/64,1,1);dispatch('columns',nx/8,nz/8,1);
    pass.end();
    enc.copyBufferToBuffer(fields[5],0,slot.buffer,0,length);
    if(timed){enc.resolveQuerySet(query,0,2,times,0);enc.copyBufferToBuffer(times,0,slot.buffer,length,16)}
    d.queue.submit([enc.finish()]);
    await slot.buffer.mapAsync(GPUMapMode.READ);
    if(!dead&&tick>received){
     received=tick;
     const bytes=slot.buffer.getMappedRange();
     if(timed){
      const stamp=new BigUint64Array(bytes,length,2);
      metrics.stepMs=Number(stamp[1]-stamp[0])/1e6
     }
     consume(new Float32Array(bytes,0,length/4));
    }
    slot.buffer.unmap()
   }catch(error){fail(error)}finally{slot.busy=false}
  }
  return {grid,metrics,map,advance,destroy,ready:()=>!dead&&slots.some(s=>!s.busy)}
 }catch(error){destroy();throw error}
}

'use strict';
// The disturbance field lives on a staggered grid. Stored velocities are
// BL/s at the low faces of each cell. The analytic background is separate.
function makeWake(width,height){
 const nx=width,ny=height,nz=28,h=.095,dt=1/24;
 const sx=nx+2,sz=sx*(ny+2),N=sz*(nz+2);
 const alloc=()=>new Float32Array(N);
 const u=alloc(),v=alloc(),w=alloc(),a=alloc(),b=alloc(),c=alloc();
 const p=alloc(),div=alloc(),curl=alloc(),spin=alloc(),degree=alloc();
 const x0=-nx*h/2,y0=-ny*h/2,z0=-1.61;
 const dims=[nx,ny,nz];
 const stats={steps:0,peak:0,curl:0,energy:0,divBefore:0,divAfter:0};
 let debt=0;
 for(let k=1;k<=nz;k++)for(let j=1;j<=ny;j++)for(let i=1;i<=nx;i++){
  const q=k*sz+j*sx+i;
  degree[q]=1/(6-(i===1)-(i===nx)-(j===1)-(j===ny)-(k===1)-(k===nz));
 }
 function interp(field,x,y,z){
  const i=x|0,j=y|0,k=z|0,q=i+sx*j+sz*k;
  const r=x-i,s=y-j,t=z-k;
  return (1-t)*((1-s)*((1-r)*field[q]+r*field[q+1])+s*((1-r)*field[q+sx]+r*field[q+sx+1]))
   +t*((1-s)*((1-r)*field[q+sz]+r*field[q+sz+1])+s*((1-r)*field[q+sz+sx]+r*field[q+sz+sx+1]))
 }
 function sample(x,y,z,out){
  const i=(x-x0)/h,j=(y-y0)/h,k=(z-z0)/h;
  if(i<=0||j<=0||k<=0||i>=nx||j>=ny||k>=nz){out[0]=out[1]=out[2]=0;return out}
  out[0]=interp(u,i+1,j+.5,k+.5);
  out[1]=interp(v,i+.5,j+1,k+.5);
  out[2]=interp(w,i+.5,j+.5,k+1);
  return out
 }
 // Spread a patch of fin loading onto neighbouring face velocities.
 function push(x,y,z,fx,fy,fz){
  const X=(x-x0)/h+.5,Y=(y-y0)/h+.5,Z=(z-z0)/h+.5;
  for(let k=Math.max(1,Math.ceil(Z-3));k<=Math.min(nz,Z+3);k++)
  for(let j=Math.max(1,Math.ceil(Y-3));j<=Math.min(ny,Y+3);j++)
  for(let i=Math.max(1,Math.ceil(X-3));i<=Math.min(nx,X+3);i++){
   const q=k*sz+j*sx+i,r=i-X,s=j-Y,t=k-Z;
   const d=r*r+s*s+t*t;
   if(i>1)u[q]+=fx*dt*Math.exp(-.52*(d-r+.25));
   if(j>1)v[q]+=fy*dt*Math.exp(-.52*(d-s+.25));
   if(k>1)w[q]+=fz*dt*Math.exp(-.52*(d-t+.25))
  }
 }
 function transport(){
  const fade=Math.exp(-.42*dt),step=dt/h;
  // Backtrace the face fields with the local cell-centred velocity.
  // Blend a six-neighbour diffusion stencil for unresolved mixing.
  for(let k=1;k<=nz;k++)for(let j=1;j<=ny;j++)for(let i=1;i<=nx;i++){
   const q=k*sz+j*sx+i;
   const x=Math.min(nx+.99,Math.max(.01,i-.5*step*(u[q]+u[q+1])));
   const y=Math.min(ny+.99,Math.max(.01,j-.5*step*(v[q]+v[q+sx])));
   const z=Math.min(nz+.99,Math.max(.01,k-.5*step*(w[q]+w[q+sz])));
   if(i>1)a[q]=fade*(.964*interp(u,x,y,z)+.006*(u[q+1]+u[q-1]+u[q+sx]+u[q-sx]+u[q+sz]+u[q-sz]));
   if(j>1)b[q]=fade*(.964*interp(v,x,y,z)+.006*(v[q+1]+v[q-1]+v[q+sx]+v[q-sx]+v[q+sz]+v[q-sz]));
   if(k>1)c[q]=fade*(.964*interp(w,x,y,z)+.006*(w[q+1]+w[q-1]+w[q+sx]+w[q-sx]+w[q+sz]+w[q-sz]))
  }
  u.set(a);v.set(b);w.set(c)
 }
 function project(){
  let sum=0;
  for(let k=1;k<=nz;k++)for(let j=1;j<=ny;j++)for(let i=1;i<=nx;i++){
   const q=k*sz+j*sx+i;
   const d=u[q+1]-u[q]+v[q+sx]-v[q]+w[q+sz]-w[q];
   div[q]=d;sum+=d*d
  }
  stats.divBefore=Math.sqrt(sum/(nx*ny*nz))/h;
  // Neumann pressure, no normal flow through the solver box.
  p.fill(0);
  for(let pass=0;pass<10;pass++){
   for(let k=1;k<=nz;k++)for(let j=1;j<=ny;j++){
    const end=k*sz+j*sx+nx;
    for(let q=end-nx+1;q<=end;q++){
     const next=(p[q-1]+p[q+1]+p[q-sx]+p[q+sx]+p[q-sz]+p[q+sz]-div[q])*degree[q];
     p[q]+=1.48*(next-p[q])
    }
   }
  }
  for(let k=1;k<=nz;k++)for(let j=1;j<=ny;j++)for(let i=1;i<=nx;i++){
   const q=k*sz+j*sx+i;
   if(i>1)u[q]-=p[q]-p[q-1];
   if(j>1)v[q]-=p[q]-p[q-sx];
   if(k>1)w[q]-=p[q]-p[q-sz]
  }
 }
 function measure(){
  let peak=0,energy=0,omega=0,sum=0;
  for(let k=1;k<=nz;k++)for(let j=1;j<=ny;j++)for(let i=1;i<=nx;i++){
   const q=k*sz+j*sx+i;
   const d=u[q+1]-u[q]+v[q+sx]-v[q]+w[q+sz]-w[q];
   sum+=d*d;
   const speed2=u[q]*u[q]+v[q]*v[q]+w[q]*w[q];
   energy+=speed2;if(speed2>peak)peak=speed2;
   const rx=(w[q]-w[q-sx]-v[q]+v[q-sz])/h;
   const ry=(u[q]-u[q-sz]-w[q]+w[q-1])/h;
   const rz=(v[q]-v[q-1]-u[q]+u[q-sx])/h;
   spin[q]=ry;
   const magnitude=Math.sqrt(rx*rx+ry*ry+rz*rz);
   curl[q]=magnitude;if(magnitude>omega)omega=magnitude
  }
  stats.peak=Math.sqrt(peak);stats.energy=.5*energy*h**3;stats.curl=omega;
  stats.divAfter=Math.sqrt(sum/(nx*ny*nz))/h;
 }
 // Passive tracers are seeded only where the computed field is spinning.
 // A deterministic sequence leaves the fish behaviour RNG untouched.
 const paths=[],vel=[0,0,0];
 function trace(step=dt){
  for(let n=paths.length-1;n>=0;n--){
   const item=paths[n],p=item.path,i=p.length-3;
   sample(p[i],p[i+1],p[i+2],vel);
   if(p.length>132||vel[0]**2+vel[1]**2+vel[2]**2<.00006){paths.splice(n,1);continue}
   p.push(p[i]+step*vel[0],p[i+1]+step*vel[1],p[i+2]+step*vel[2])
  }
  if(stats.curl<.075)return;
  let count=0;
  for(let n=0;n<1800&&count<15;n++){
   const q=((stats.steps*3719+n*7919)%N);
   if(curl[q]<.1||Math.abs(spin[q])<.045)continue;
   const k=(q/sz)|0,j=((q%sz)/sx)|0,i=q%sx;
   const jitter=.38*Math.sin(n+stats.steps*2);
   const x=x0+h*(i-.5+jitter),y=y0+h*(j-.5-jitter),z=z0+h*(k-.5);
   paths.push({sign:Math.sign(spin[q]),path:[x,y,z]});count++
  }
 }
 function advance(elapsed,source){
  debt+=elapsed;
  while(debt+1e-10>=dt){
   debt-=dt;
   transport();source(push);project();measure();stats.steps++;trace()
  }
 }
 function snapshot(){
  return {dimensions:dims,cellBL:h,originBL:[x0,y0,z0],dt:this.fine?1/60:dt,stats,
   layout:'Low face velocities in BL/s. X varies fastest, then Y, then Z. One padding cell each side. Spin is curl Y in 1/s.',
   u:[...u],v:[...v],w:[...w],spin:[...spin]}
 }
 return {paths,sample,advance,snapshot,accept(){measure();stats.steps++;trace(1/60)},stats,dims,h,x0,y0,z0,sx,sz,u,v,w,spin,curl}
}
// Use opposite panel loads for the fluid. Gain maps the model mass to
// the effective mass of the grid kernel. The coupling is explicit in time.
function injectStroke(push){
 const f=fish,m=fluid;
 const gain=2.1;
 for(const fin of [m.fan,m.dorsal,m.anal])for(const p of fin.panels)push(p.x,p.y,p.z,-gain*p.fx,-gain*p.fy,-gain*p.fz);
 // Deposit a smaller reaction from the paired fins.
 for(let sign of [-1,1]){
  const fin=sign>0?m.finA:m.finB;
  push(f.cx/L+.11*sign*sin(f.yaw),f.cy/L+.033,f.cz/L+.11*sign*cos(f.yaw),
   -.27*fin[0],-.27*fin[1],-.27*fin[2])
 }
}

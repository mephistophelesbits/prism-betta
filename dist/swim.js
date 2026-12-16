'use strict';
// Dimensionless reduced-order swimmer. Length = tip-to-tip length, time = s,
// mass = 1. Force per mass is reported in BL/s². World Y points down.
// These are tunable coefficients for a virtual fish, not measured tissue data.
function makeSwimmer(){
 const segments=10;
 return {
  fan:makeFan(),dorsal:makeMedian(2),anal:makeMedian(3),enabled:true,currentScale:1,tailArea:1,
  vx:0,vy:0,vz:0,rollRate:0,
  roll:0,eddy:0,eddyRate:0,flex:0,flexRate:0,
  flow:[0,0,0],breath:0,vent:0,beatA:0,beatB:1.45,effort:.24,
  resting:1,fall:0,loss:0,threshold:.009,assist:0,support:0,lift:0,
  rowA:0,rowB:0,ay:0,finA:[0,0,0],finB:[0,0,0],steer:0,trim:0,
  joints:Array.from({length:segments},()=>({bend:0,rate:0,follow:0,curve:0,curveRate:0,left:0,right:0,load:0})),
  forces:{median:[0,0,0],tail:[0,0,0],fins:[0,0,0],drag:[0,0,0],weight:[0,0,0],wall:[0,0,0],net:[0,0,0]},
  torque:[0,0,0],thrust:0,tipSpeed:0
 }
}
function beginHold(){
 fluid.loss=fluid.assist=0;
 fluid.threshold=.008+rand(0,.004)
}
function headRecoil(f){
 // Small counterstroke ahead of the shoulders. Keep the skull coherent.
 return -.076*f.drive*sin(f.phase+.48)+.008*fluid.effort*(sin(fluid.beatA)-sin(fluid.beatB))
}
function spineBend(s){
 // Hermite tangents keep the trunk smooth through all ten joints.
 const j=fluid.joints,n=j.length,k=clamp(s)*n,i=min(n-1,Math.floor(k)),u=k-i;
 const a=i?j[i-1].bend:0,b=j[i].bend;
 const start=i?.5*(b-(i>1?j[i-2].bend:0)):b;
 const end=i===n-1?b-a:.5*(j[i+1].bend-a);
 return a+(b-a)*u*u*(3-2*u)+u*(1-u)*((1-u)*start-u*end)
}
// A travelling bilateral excitation drives damped, elastic section angles.
// The last sections represent compliant rays spreading out from the peduncle.
// Their previous water loads feed back into the next integration step.
function undulate(f,m,dt,along,side){
 const joints=m.joints,n=joints.length,ds=.755/n;
 let sweep=0,strokeSpeed=0,axial=0,lag=0;
 for(let i=0;i<n;i++){
  const j=joints[i],s=(i+1)/n;
  const signal=m.enabled?(.035+.965*f.drive)*sin(f.phase-6.4*s):0;
  j.left=max(0, signal);j.right=max(0,-signal);
  // Start flexion at the shoulder. The trunk carries more of the wave
  // while the distal amplitude stays bounded for the large caudal fan.
  const excitation=(j.left-j.right)*(.055+.91*s**1.4+.104*sin(PI*s)**2);
  // Each section follows its anterior neighbour. Integrating their
  // differences delays the back half and lets a turn unwind gradually.
  const delay=.035+.02*s;
  j.follow+=((i?joints[i-1].follow:f.turn)-j.follow)*ease(1/delay,dt);
  lag+=delay*j.follow;
  const curve=-1.28*Math.tanh((lag+.16*s*m.steer)/1.28)+s*m.flex*.38;
  const frequency=34-13*s;
  // Separate steering curvature from the propulsive travelling wave.
  // A steady turn cannot inject an axial impulse as the body curls.
  j.curveRate+=dt*(frequency**2*(curve-j.curve)-1.49*frequency*j.curveRate);
  j.curve+=dt*j.curveRate;
  const neighbour=((joints[i-1]?.bend||0)+(joints[i+1]?.bend??j.bend))*.5;
  j.rate+=dt*(frequency**2*(curve+excitation-j.bend+.41*(neighbour-j.bend))-1.49*frequency*j.rate+j.load);
  j.bend+=j.rate*dt;
  const c=cos(j.bend),sn=sin(j.bend);
  sweep-=ds*c*(j.rate+f.turn*cos(f.pitch));
  strokeSpeed-=ds*cos(j.bend-j.curve)*(j.rate-j.curveRate);
  axial+=ds*sn*(j.rate+f.turn*cos(f.pitch));
  // Each strip pushes against the water along its normal. Account for
  // crossflow and motion of the strip relative to the torso.
  const normal=c*(sweep+side)-sn*(along+axial);
  const area=i<5?.15/n:0;
  const reaction=-area*(.57+1.45*abs(normal))*normal;
  j.load=-reaction*46;

 }
 m.tipSpeed=sweep;m.strokeSpeed=strokeSpeed;
}
// A compliant membrane discretised into 7 spanwise rows and 5 chordwise
// stations. Each panel has one out-of-plane degree of freedom, measured in BL.
// A spring and dashpot tether it to the actuated ray; neighbouring springs
// transmit tension across the web. These coefficients are illustrative.
function makeFan(){
 const panels=[];
 for(let col=0;col<5;col++)for(let row=0;row<7;row++){
  const span=(row-3)/3;
  panels.push({col,row,span,offset:0,rate:0,accel:0,load:0,slip:0,
   x:0,y:0,z:0,fx:0,fy:0,fz:0,water:[0,0,0]})
 }
 return {panels,stiffness:1,peak:0,rms:0,peakLoad:0,waterSpeed:0}
}
// Sample the same deflection field on the dense render mesh.
function bendWeb(fan,x,y){
 const chord=clamp((x-936)/112.5,0,5);
 const span=clamp((y-414)/109+3,0,6);
 const i=min(4,Math.floor(chord)),j=min(5,Math.floor(span)),q=i*7+j;
 const p=fan.panels;
 const outer=mix(p[q].offset,p[q+1].offset,span-j);
 const inner=i?mix(p[q-7].offset,p[q-6].offset,span-j):0;
 return mix(inner,outer,chord-i)
}
function solveFan(f,m,dt,forward,right,up){
 const fan=m.fan,panels=fan.panels,ds=.0755;
 const position=[f.cx/L,f.cy/L,f.cz/L];
 const water=[0,0,0],normal=[0,0,0];
 let sum=0,peak=0,peakLoad=0,waterSpeed=0,torque=0;
 let d=0,r=0,axial=0,sweep=0;
 const force=m.forces.tail;force.fill(0);
 for(let i=0;i<10;i++){
  const joint=m.joints[i],c=cos(joint.bend),s=sin(joint.bend);
  const rate=joint.rate+f.turn*cos(f.pitch);
  d+=ds*c;r-=ds*s;
  axial+=ds*s*rate;sweep-=ds*c*rate;
  if(i<5)continue;
  let reaction=0;
  for(let j=0;j<7;j++){
   const q=(i-5)*7+j,p=panels[q];
   const height=p.span*.215*(.79+.21*f.spread);
   const inner=i===5?0:panels[q-7].offset,outer=i===9?p.offset:panels[q+7].offset;
   const top=j?panels[q-1].offset:p.offset,bottom=j<6?panels[q+1].offset:p.offset;
   const slope=(outer-inner)/((i===9?1:2)*ds);
   const tilt=(bottom-top)/.143;
   // Normal in the local forward, right and up frame.
   const nf=-s+slope*c,nr=c+slope*s,nu=tilt;
   const inv=1/hypot(nf,nr,nu);
   const lateral=r+p.offset*c+height*sin(f.bank);
   const ahead=-d-p.offset*s;
   const vert=-height*cos(f.bank);
   for(let k=0;k<3;k++){
    normal[k]=(nf*forward[k]+nr*right[k]+nu*up[k])*inv;
    position[k]=ahead*forward[k]+lateral*right[k]+vert*up[k]
   }
   p.x=f.cx/L+position[0];p.y=f.cy/L+position[1];p.z=f.cz/L+position[2];
   if(p.probe){for(let k=0;k<3;k++)p.water[k]=p.probe[k]}else wake.sample(p.x,p.y,p.z,p.water);
   ambientCurrent(.5+p.x*lengthPx/w,.5+p.y*lengthPx/h,p.z,t,water);
   let flow=0;
   for(let k=0;k<3;k++){
    flow+=normal[k]*(p.water[k]+water[k]);
    waterSpeed=max(waterSpeed,abs(p.water[k]))
   }
   const body=m.vx*normal[0]+m.vy*normal[1]+m.vz*normal[2];
   const relative=body+(nf*axial+nr*(sweep+height*m.rollRate)-nu*d*f.heave+p.rate)*inv-flow;
   const area=m.tailArea*(.69+.31*f.spread)*(1-.33*p.span**2)/35;
   p.slip=relative;
   // Bounded normal drag keeps sharp turns stable on the coarse grid.
   const stress=-4.2*Math.tanh(3.7*relative);
   p.load=stress*area;
   p.fx=p.load*normal[0];p.fy=p.load*normal[1];p.fz=p.load*normal[2];
   force[0]+=p.fx;force[1]+=p.fy;force[2]+=p.fz;
   reaction+=p.load*nr*inv;
   torque+=p.load*(ahead*nr-lateral*nf)*inv;
   const spring=(330-(i-5)*49)*fan.stiffness;
   const web=fan.stiffness*(148*(top+bottom-2*p.offset)+118*(outer+inner-2*p.offset));
   p.accel=1.85*stress*inv-spring*p.offset-1.47*sqrt(spring)*p.rate+web-26000*p.offset**3;
   peakLoad=max(peakLoad,abs(p.load))
  }
  joint.load=-reaction*7
 }
 // Commit simultaneously to avoid a preferred direction of propagation.
 for(const p of panels){
  p.rate+=p.accel*dt;
  p.offset+=p.rate*dt;
  sum+=p.offset**2;peak=max(peak,abs(p.offset))
 }
 fan.rms=sqrt(sum/35);fan.peak=peak;fan.peakLoad=peakLoad;fan.waterSpeed=waterSpeed;
 m.thrust=force[0]*forward[0]+force[1]*forward[1]+force[2]*forward[2];
 return torque
}
// Dorsal and anal membranes. Five rays per fin, three moving sections
// per ray and a fixed base. Offsets and velocities are in BL and BL/s.
function makeMedian(kind){
 const panels=[],upper=kind===2;
 for(let col=0;col<5;col++){
  const u=col/4,x=upper?574+351*u:441+409*u;
  const root=profile(sections,x,kind-1);
  const reach=upper?[92,175,220,233,199][col]:[196,295,356,402,414][col];
  for(let row=0;row<3;row++){
   const v=(row+1)/3;
   panels.push({col,row,root,reach,ax:x,ay:root+(upper?-1:1)*reach*v,
    x:0,y:0,z:0,base:[0,0,0],water:[0,0,0],offset:0,rate:0,accel:0,
    slip:0,load:0,fx:0,fy:0,fz:0})
  }
 }
 return {kind,panels,ready:false,peak:0,force:[0,0,0]}
}
// Interpolate along the rays, with zero displacement at the attachment.
function rayBend(p,i,y){
 const b=p[i],v=clamp(abs(y-b.root)/b.reach)*3;
 const row=min(2,Math.floor(v));
 return mix(row?p[i+row-1].offset:0,p[i+row].offset,v-row)
}
function medianBend(fin,x,y,r){
 if(r<=0)return 0;
 const p=fin.panels,col=clamp((x-p[0].ax)/(p[12].ax-p[0].ax))*4;
 const i=min(3,Math.floor(col));
 return mix(rayBend(p,3*i,y),rayBend(p,3*i+3,y),col-i)*smooth(r/.16)
}
function solveMedian(f,m,fin,dt,F,R,U){
 const p=fin.panels,upper=fin.kind===2,sign=upper?-1:1;
 const sb=sin(f.bank),cb=cos(f.bank),water=[0,0,0];
 fin.force.fill(0);fin.peak=0;
 // Integrate the centreline to each root, including fractional joints.
 let joint=0,d=0,lateral=0;
 const ds=.0755;
 for(let col=0;col<5;col++){
  const root=p[col*3],s=(root.ax-24-shoulder)/L/ds;
  while(joint+1<=s){
   const a=m.joints[joint++].bend;
   d+=ds*cos(a);lateral-=ds*sin(a)
  }
  const a=m.joints[joint].bend,c=cos(a),sn=sin(a);
  const back=d+(s-joint)*ds*c,side=lateral-(s-joint)*ds*sn;
  for(let row=0;row<3;row++){
   const i=3*col+row,q=p[i],v=(row+1)/3;
   const inner=row?p[i-1].offset:0,outer=row<2?p[i+1].offset:q.offset;
   const left=col?p[i-3].offset:q.offset,right=col<4?p[i+3].offset:q.offset;
   const slope=sign*(outer-inner)*3*L/((row===2?1:2)*q.reach);
   const h=(q.ay-433)/L*(.82+.18*f.spread-.05*f.drive);
   let slip=0;
   for(let k=0;k<3;k++){
    const across=c*R[k]-sn*F[k],down=sb*across-cb*U[k];
    const normal=cb*across+sb*U[k];
    const base=-back*F[k]+side*R[k]+h*down;
    const velocity=k===0?m.vx:k===1?m.vy:m.vz;
    const speed=velocity+(fin.ready?(base-q.base[k])/dt:0)+normal*q.rate;
    q.base[k]=base;
    const pos=(k===0?f.cx:k===1?f.cy:f.cz)/L+base+normal*q.offset;
    if(k===0)q.x=pos;else if(k===1)q.y=pos;else q.z=pos;
    const n=(normal-slope*down)/sqrt(1+slope*slope);
    if(k===0)q.fx=n;else if(k===1)q.fy=n;else q.fz=n;
    slip+=speed*n
   }
   if(q.probe){for(let k=0;k<3;k++)q.water[k]=q.probe[k]}else wake.sample(q.x,q.y,q.z,q.water);
   ambientCurrent(.5+q.x*lengthPx/w,.5+q.y*lengthPx/h,q.z,t,water);
   q.slip=slip-q.fx*(water[0]+q.water[0])-q.fy*(water[1]+q.water[1])-q.fz*(water[2]+q.water[2]);
   const stress=-3.4*Math.tanh(3.2*q.slip);
   q.load=stress*(q.reach/L)*.065*.29/3;
   q.fx*=q.load;q.fy*=q.load;q.fz*=q.load;
   fin.force[0]+=q.fx;fin.force[1]+=q.fy;fin.force[2]+=q.fz;
   // Longer rays yield more easily. Lateral tension couples adjacent rays.
   const spring=(upper?355:272)*(1-.73*v);
   const tension=105*(inner+outer-2*q.offset)+84*(left+right-2*q.offset);
   q.accel=stress*(.54+2.1*v*v)/sqrt(1+slope*slope)+tension
     -spring*q.offset-1.25*sqrt(spring)*q.rate-17500*q.offset**3
  }
 }
 fin.ready=true;
 for(const q of p){
  q.rate+=dt*q.accel;q.offset+=dt*q.rate;
  fin.peak=max(fin.peak,abs(q.offset))
 }
}
function swim(f,m,goal,dt){
 const resting=action==='rest'&&!goal,quiet=!goal;
 const urgent=action==='look'||action==='feed',contact=action==='feed'||action==='breathe';
 const a=f.yaw,b=f.pitch,ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
 const forward=[-ca*cb,-sb,sa*cb],right=[sa,0,ca],up=[ca*sb,-cb,-sa*sb];
 const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
 const mixAxes=(out,x,y,z)=>{for(let i=0;i<3;i++)out[i]=forward[i]*x+right[i]*y+up[i]*z};
 ambientCurrent(.5+f.cx*f.unit/w,.5+f.cy*f.unit/h,f.cz/L,t,m.flow);
 // Sample the last projected field at the torso. Keep the self-induced
 // correction bounded because the grid cannot resolve the boundary layer.
 wake.sample(f.cx/L,f.cy/L,f.cz/L,disturbance);
 for(let i=0;i<3;i++)m.flow[i]+=.32*clamp(disturbance[i],-.18,.18);

 const velocity=[m.vx,m.vy,m.vz],relative=velocity.map((x,i)=>x-m.flow[i]);
 const along=dot(forward,relative),side=dot(right,relative),rise=dot(up,relative);
 const F=m.forces;
 mixAxes(F.drag,-along*(1.25+2.25*abs(along)),-side*(3.24+4.4*abs(side)),-rise*(3.05+3.5*abs(rise)));
 m.breath+=dt*(4.84+f.drive*1.97+.53*sin(.93*t)+.31*cos(t*1.76));
 m.vent=sin(m.breath)+.14*sin(2*m.breath-.8);
 m.lift*=exp(-1.4*dt);
 F.weight[1]=.015+.0008*m.vent-.035*m.lift;
 m.resting+=((resting?1:0)-m.resting)*ease(4,dt);
 f.calm+=((m.enabled?(resting?1:quiet?.56:0):1)-f.calm)*ease(quiet?1.9:4,dt);
 f.finTime+=dt*(1-.85*f.calm);
 const nose=shoulder/L;
 let head=angleDiff(f.coast+.018*sin(t*.97),a),tilt=f.restPitch+.009*m.vent,pace=0;
 let error=[0,0,0],near=0,distance=0;
 if(goal){
  const inv=(1-goal.z/lens)/f.unit;
  const dx=((goal.x-w*.5)*inv-f.cx)/L,dy=((goal.y-h*.5)*inv-f.cy)/L,dz=(goal.z-f.cz)/L;
  const horizontal=hypot(dx,dz);
  distance=hypot(horizontal,dy);
  error=[dx-forward[0]*nose,dy-forward[1]*nose,dz-forward[2]*nose];
  near=1-smooth((distance-.29)/.36);
  let delta=angleDiff(atan2(dz,-dx)+goal.arc*(1-near)*sin(goal.age*1.25),a);
  if(abs(delta)>2.78&&goal.age<.55)delta=goal.bias*abs(delta);
  head=delta*min(1,horizontal/.13);
  const limit=contact?1.05:urgent?.78:action==='glide'?.31:.54;
  tilt=clamp(atan2(-dy,max(.1,horizontal)),-limit,limit);
  if(contact)tilt=max(tilt,.37*near);
  const align=.08+.92*smooth((cos(head)*cos(tilt-b)+.15)/1.15);
  const burst=.88+.12*sin(stroke);
  pace=min(goal.speed*burst,1.65*max(0,distance-nose))*align;
  stroke+=dt*(urgent?4.8:2.16+goal.speed);
 }
 // The motor controller only excites muscles and paired fin strokes.
 // No target coordinates enter the momentum integrator.
 const maxTurn=urgent?2.6:goal?goal.bend:1.05;
 const steer=clamp((clamp(head*3.4,-maxTurn,maxTurn)-f.turn*.39)/2.55,-1,1);
 const trim=clamp((tilt-b)*(goal?3.9:1.55)-.32*f.heave,-1,1);
 const drive=goal&&m.enabled?clamp(.12*abs(steer)+.97*sqrt(pace)+.53*(pace-dot(velocity,forward))):0;
 m.steer+=((m.enabled?steer:0)-m.steer)*ease(12,dt);
 m.trim+=((m.enabled?trim:0)-m.trim)*ease(11,dt);
 f.drive+=((m.enabled?drive:0)-f.drive)*ease(drive>f.drive?6:8,dt);
 f.phase+=dt*(1.22+10.8*f.drive+.19*sin(t*2.6));
 const fan=!m.enabled?.71:action==='look'||t<4?1:goal?.84:f.restFan;
 f.spread+=(clamp(fan+.05*(1-f.calm)*sin(f.finTime*1.39)-f.drive*.26)-f.spread)*ease(1.45,dt);
 undulate(f,m,dt,along,side);
 const moment=solveFan(f,m,dt,forward,right,up);
 solveMedian(f,m,m.dorsal,dt,forward,right,up);
 solveMedian(f,m,m.anal,dt,forward,right,up);
 for(let k=0;k<3;k++)F.median[k]=m.dorsal.force[k]+m.anal.force[k];
 if(resting&&m.enabled&&m.loss>m.threshold&&m.assist<=0){
  m.assist=1.14+.18*cos(t);m.threshold=m.loss+rand(.004,.009)
 }
 m.assist=resting?max(0,m.assist-dt):0;
 m.support+=((m.enabled?smooth(m.assist/.35):0)-m.support)*ease(6,dt);
 m.effort+=((m.enabled?clamp(.17+.48*f.drive+.36*abs(m.steer)+.35*m.support+.05*sin(t*2.55)):0)-m.effort)*ease(9,dt);
 const rate=(11.6+3*m.effort+1.35*cos(t*1.9)+.85*sin(t*3.02))*(1-.61*f.calm)+1.95*m.support;
 if(m.enabled){
  m.beatA+=dt*(rate+.72*sin(t*1.34)-.41*f.turn);
  m.beatB+=dt*(rate+.68*cos(t*1.76)+.41*f.turn)
 }
 const row=(phase)=>.48+.83*max(0,cos(phase-.36));
 m.rowA=m.enabled?row(m.beatA):0;m.rowB=m.enabled?row(m.beatB):0;
 
 const powerA=m.enabled?.345+.31*m.rowA/1.49:0;
 const powerB=m.enabled?.345+.31*m.rowB/1.49:0;
 const finGain=powerA+powerB;
 const maxFine=contact?1.62:1.1;
 // Sculling near food and station-keeping use finite fin forces, including
 // reverse strokes for braking. The fin controller senses current and slip.
 const fin=error.map((e,i)=>{
  const slip=velocity[i];
  const station=-F.drag[i]-3.3*slip;
  const approach=clamp(3*e,-.34,.34);
  const fine=(approach-slip)*6.5-F.drag[i]*.6;
  const course=i===1?clamp(-2.5*slip+3.3*clamp(e,-.28,.28),-1,1):-.48*slip;
  return clamp(quiet?station:mix(course,fine,near),-maxFine,maxFine)
 });
 if(quiet){
  fin[1]=-.97*F.drag[1]-3.15*m.vy;
 }
 const support=.0065+.026*m.support;
 const brake=goal?(1-near)*min(0,pace-dot(velocity,forward))*2.8:0;
 const paddle=(m.rowA-m.rowB)*(.008+.024*m.effort);
 // Opposing fore-aft pushes at the paired fin lever arms steer the fish.
 const couple=1.27*finGain*m.steer;
 for(let i=0;i<3;i++){
  const force=fin[i]+forward[i]*brake;
  m.finA[i]=powerA*force-forward[i]*couple+right[i]*paddle*.5-(i===1?m.rowA*support:0);
  m.finB[i]=powerB*force+forward[i]*couple+right[i]*paddle*.5-(i===1?m.rowB*support:0);
  F.fins[i]=m.finA[i]+m.finB[i]
 }
 m.ay=F.fins[1];
 // Contact with the glass, water surface and floor is a spring-damper.
 const zFront=(f.cz+shoulder*forward[2])/L;
 const iw=(1-zFront*L/lens)/lengthPx;
 const hw=w*.5*iw,hh=h*.5*iw;
 const react=(x,v,lo,hi)=>{
  const penetration=clamp(x,lo,hi)-x;
  return penetration?penetration*155-(v*penetration<0?v*19:0):0
 };
 F.wall[0]=react(f.cx/L+nose*forward[0],m.vx,-hw*.925,hw*.925);
 F.wall[1]=react(f.cy/L+nose*forward[1],m.vy,-hh*.918,hh*.77);
 F.wall[2]=react(f.cz/L,m.vz,-1.02,.385);
 const bodyScale=(1-f.cz/lens)/lengthPx;
 F.wall[0]+=react(f.cx/L,m.vx,-w*.45*bodyScale,w*.45*bodyScale);
 F.wall[1]+=react(f.cy/L,m.vy,-h*.46*bodyScale,h*.42*bodyScale);
 for(let i=0;i<3;i++)F.net[i]=F.tail[i]+F.median[i]+F.drag[i]+F.fins[i]+F.weight[i]+F.wall[i];
 // Paired fin couples, reactive tail torque and angular resistance.
 const yawInertia=.017,pitchInertia=.049,rollInertia=.012;
 const yawCouple=.104*(dot(m.finB,forward)-dot(m.finA,forward));
 m.torque[0]=yawCouple+.026*moment-.059*f.turn-.0054*f.turn*abs(f.turn);
 m.torque[1]=.41*finGain*m.trim-.23*f.heave-.029*sin(b);
 m.torque[2]=-.32*sin(f.bank)-.12*m.rollRate-.04*finGain*m.steer+.016*paddle;
 f.turn+=dt*m.torque[0]/yawInertia;f.heave+=dt*m.torque[1]/pitchInertia;m.rollRate+=dt*m.torque[2]/rollInertia;
 f.yaw+=dt*f.turn;f.pitch+=dt*f.heave;f.bank+=dt*m.rollRate;
 m.vx+=dt*F.net[0];m.vy+=dt*F.net[1];m.vz+=dt*F.net[2];
 f.cx+=L*dt*m.vx;f.cy+=L*dt*m.vy;f.cz+=L*dt*m.vz;
 f.speed=L*hypot(m.vx,m.vy,m.vz);f.depth=lens/(lens-f.cz);
 m.fall=m.vy;if(resting)m.loss+=dt*m.vy;
 m.eddyRate+=dt*(37*(clamp(-.85*side-.04*f.turn,-.29,.29)-m.eddy)-7.4*m.eddyRate);
 m.eddy+=m.eddyRate*dt;
 m.flexRate+=dt*(21*(m.eddy-m.flex)-5.9*m.flexRate);
 m.flex+=m.flexRate*dt;
}

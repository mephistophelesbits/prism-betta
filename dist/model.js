'use strict';
const {sin,cos,sqrt,abs,min,max,exp,PI,pow,hypot,atan2}=Math;
const clamp=(v,a=0,b=1)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
function smooth(x){x=clamp(x);return x*x*(3-2*x)}
function profile(rows,x,k=1){
 let i=1;while(i<rows.length-1 && x>rows[i][0])i++;
 const a=rows[i-1],b=rows[i];
 return mix(a[k],b[k],clamp((x-a[0])/(b[0]-a[0])));
}
// Cross sections along the spinal axis: dorsal and ventral contours, half breadth.
const sections=[[24,437,437,0],[30,430,451,18],[40,422,468,29],[55,410,482,40],[79,400,500,55],[105,387,513,65],[134,373,523,72],[160,361,529,78],[192,348,537,83],[227,334,544,86],[256,324,550,88],[279,317,556,86],[310,309,553,83],[343,302,549,81],[375,298,547,80],[410,296,546,79],[465,296,541,75],[524,295,537,70],[580,299,534,63],[632,307,529,56],[700,320,523,49],[754,337,515,42],[808,345,505,35],[860,345,497,30],[900,334,491,26],[930,327,487,20],[955,350,475,13],[980,388,444,6],[995,414,414,0]];
const tailBase=[[0,1010],[120,1045],[200,1000],[271,959],[308,938],[330,914],[346,880],[455,866],[496,855],[563,871],[676,940],[756,953],[835,946],[970,958]];
const dorsalEdge=[[38,1038],[75,1095],[115,1051],[140,1059],[184,1010],[227,982],[271,964],[296,923],[352,938]];
const underEdge=[[483,838],[523,870],[570,885],[613,920],[679,981],[716,984],[752,1015],[777,1001],[807,1053],[821,1019],[893,991],[930,977],[982,1024],[1014,974]];
function buildFish(){
 const points=[],tri=[],patches=[],origin=[0,0,0];
 function patch(n,m,f){
  patches.push({start:points.length,n,m,first:tri.length,count:6*n*m});
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const a=points.length;
   const p=f(i/n,j/m);points.push(p);
   if(i&&j)tri.push(a-n-2,a-n-1,a,a-n-2,a,a-1);
  }
 }
 // Fin membranes have separate roots, folds and traveling waves.
 patch(68,104,(u,v)=>{
  let y=v*964,x=mix(profile(tailBase,y),1520,u);
  let r=clamp(hypot(max(0,x-892),.92*(y-413))/620);
  // Tuck the leading edge under the last dorsal rays. The texture
  // includes space between the flared fins, so sample inside the fan.
  const inset=smooth((y-87)/123)*smooth((362-y)/62)*(1-u)**3;
  const shift=profile([[80,0],[167,14],[226,27],[260,32],[298,29],[350,0]],y);
  return {x:x-49*inset,y,z:0,u:x+shift*inset,v:y,kind:1,r,a:atan2(y-414,x-855)}
 });
 patch(72,38,(u,v)=>{
  let y=mix(345,32,v),x=mix(498,profile(dorsalEdge,y),u);
  let root=profile(sections,x),r=clamp((root-y)/278);
  y=min(root+16,y);
  const heel=smooth((x-695)/122)*smooth((955-x)/55);
  const dv=heel*smooth((y-235)/100)*45;
  return {x,y,z:0,u:x,v:y-dv,kind:2,r,a:u*3-v*1.3};
 });
 patch(72,52,(u,v)=>{
  let y=mix(486,1015,v),x=mix(375+55*smooth((y-773)/114),profile(underEdge,y),u);
  let root=profile(sections,x,2),r=clamp((y-root)/448);
  y=max(root-15,y);
  return {x,y,z:0,u:x,v:y,kind:3,r,a:u*3.7+v*.8};
 });
 for(let side of [-1,1]){
  const limits=side<0?[[540,250,278],[624,243,290],[696,239,307],[765,250,300],[842,270,311],[906,325,340]]:[[540,263,305],[622,284,366],[694,307,369],[747,324,357],[812,340,372],[903,360,390],[968,400,418]];
  patch(9,37,(u,v)=>{
   let y=mix(546,side>0?968:906,v),x=mix(profile(limits,y),profile(limits,y,2),u);
   return {x,y,z:side*30,u:x,v:y,kind:4,r:v,a:side,ribbonX:x-.5*(profile(limits,y)+profile(limits,y,2))};
  })
 }
 // A volumetric body, including the rounded gill plates, lips and corneas.
 patch(110,56,(f,h)=>{
  let x=24+971*(.52*f+.48*(1-cos(f*PI))/2),ang=h===1?0:h*PI*2;
  let y=mix(profile(sections,x),profile(sections,x,2),.5+.5*sin(ang));
  let z=cos(ang)*profile(sections,x,3)*(1+.22*smooth((515-x)/340));
  let eye=hypot(x-131,y-430),gill=exp(-((x-251)**2/1700+(y-457)**2/7400));
  z+=Math.sign(z)*(20*sqrt(clamp(1-(eye/36)**2))+gill*7);
  // Tuck the base of the paired fins under the gill plate.
  let u=x,v=y;
  if(x>303&&x<431&&y>380&&y<560){
    let weight=smooth((x-303)/14)*smooth((431-x)/12)*smooth((y-380)/30);
    u+=weight*(131-(x-303)*.21);
    v-=weight*21;
  }
  // Keep the cheek UVs inside the pigment at the underside of the gill,
  // where the side-view photograph has a notch behind the gill plate.
  v-=smooth((x-171)/39)*smooth((284-x)/40)*smooth((y-476)/68)*26;
  if(x<60)v=max(v,profile([[24,436],[31,432],[38,433],[44,415],[56,411],[60,406]],x));
  return {x,y,z,u,v,kind:0,r:gill,a:eye};
 });
 for(let side of [-1,1]){
  patch(24,25,(u,v)=>{
   let angle=mix(-.97,1.08,v),len=profile([[0,112],[.15,128],[.45,124],[.68,122],[.88,112],[1,96]],v);
   let x=297+u*len*cos(angle),y=482+u*len*sin(angle);
   return {x,y,z:side*(68+33*smooth(u/.35)),u:x,v:y,kind:5,r:u,a:side};
  })
 }
 // Store the ray coordinates in material space. Corrugations radiate
 // from the tail base and follow the sweep of the dorsal and anal rays.
 // Their wavelength increases naturally as the fin opens.
 for(const p of points){
  const {kind,x,y,r}=p;
  if(kind<1||kind>3)continue;
  const tail=kind===1,top=kind===2;
  const angle=tail?atan2(y-414,x-842):0;
  const ray=tail?angle:(x-(top?530:390)-(top?108:56)*r*r)/535;
  const u=tail?ray*17.6:ray*(top?33:38);
  p.fold=u+.54*sin(1.39*u+.75*r)+.19*sin(.51*u+kind)+.68*sin(4.3*r+ray*2);
  p.ray=ray;p.rx=cos(angle);p.ry=sin(angle);
  p.rim=smooth((r-.58)/.42);
  p.free=smooth((r-.045)/.9);
 }
 const positions=new Float32Array(points.length*7),indices=new Uint16Array(tri);
 const bones=Array.from({length:161},()=>new Float32Array(9));
 // Keep the angular history of the trunk so a change in direction travels
 // along the spine. Sample in seconds rather than in frames.
 const world=new Float32Array(points.length*3);
 const track=[], jointYaw=new Float64Array(bones.length);
 const jointPitch=new Float64Array(bones.length),slopeRate=new Float64Array(bones.length);
 function pose(f,t,dt){
  let px=0,py=0,pz=0;
  let drive=f.drive,phase=f.phase;
  const motion=1-.96*f.calm,fin=.13+.87*motion,ft=f.finTime;
  // The fin membranes continue to respond to water when propulsion stops.
  // This separate clock leaves the swimming and spinal motion unchanged.
  const drift=smooth((f.calm-.43)/.57);
  const tide=1.84*t+.45*sin(.86*t)+2.1*fluid.flex;
  const ripple=3.17*t+.42*cos(.77*t)+1.8*fluid.eddy;
  const swell=drift*(.84+.13*sin(1.09*t)+.12*fluid.effort);
  let beat=fluid.vent,recoil=headRecoil(f);
  track.push([t,f.yaw,f.pitch,f.bank]);
  while(track.length>2&&track[1][0]<t-1.55)track.shift();
  let cursor=track.length-1;
  const anchor=shoulder/10;
  for(let i=0;i<bones.length;i++){
   let b=bones[i],s=clamp((i-22)/83),l=smooth((i-79)/75);
   let ahead=smooth((anchor-i)/21);
   const rear=max(0,i-anchor),when=t-rear*.00955;
   while(cursor>0&&track[cursor][0]>when)cursor--;
   let q=track[cursor],r=track[min(track.length-1,cursor+1)];
   let u=clamp((when-q[0])/max(r[0]-q[0],.0001));

   let yaw=f.yaw+ahead*(.17*f.turn+recoil)+spineBend(rear/112);
   // The trunk follows a change of pitch with distributed drag. A yaw
   // reversal alone never sets the vertical position of the tail.
   let pitch=f.pitch+ahead*.12*f.heave;
   if(i>anchor){
    let section=clamp(rear/112);
    const rate=25-15*section;
    // Follow the previous pitch on a shorter lag than bank. Keep the
    // tail neutral after turning, without a fixed vertical return angle.
    const oldPitch=mix(q[2],r[2],u);
    const goal=mix(f.pitch,oldPitch,.40*smooth(section))+.013*section*fluid.flex;
    if(track.length===1)jointPitch[i]=goal;
    const steps=max(1,Math.ceil(dt*72)),step=dt/steps;
    for(let j=0;j<steps;j++){
     slopeRate[i]+=step*(rate*rate*(goal-jointPitch[i])-2*rate*slopeRate[i]);
     jointPitch[i]+=step*slopeRate[i];
    }
    pitch=jointPitch[i];
   }
   // Slight dorsoventral response to the travelling bend and cross-flow.
   const undulation=phase-.057*(i-anchor);
   pitch+=drive*(.054*s*sin(undulation-.87)+.019*ahead*sin(phase+.56))
          +motion*(.019*s*sin(ft*1.7-i*.027)+.013*l*sin(phase-i*.048)-.28*fluid.vy*s);
   // Steer the long fins around the surface and the side panes, using
   // the projected cross-section clearance at this depth.
   const x=f.cx+px-shoulder*cos(f.yaw)*cos(f.pitch);
   const y=f.cy+py+shoulder*sin(f.pitch);
   const z=f.cz+pz+shoulder*sin(f.yaw)*cos(f.pitch);
   const inv=(1-z/lens)/f.unit;
   let clearance=w*.5*inv-abs(x);
   if(clearance<520&&i>anchor){
    let right=x>0?1:-1, outward=right*cos(yaw);
    let k=smooth((520-clearance)/449)*smooth((i-anchor)/23)*smooth(outward/.35);
    // A tiny ripple at rest shouldn't switch the trailing edge from
    // curving toward the glass to curving away from it.
    const held=drift>.15 && track.length>1 && abs(sin(yaw))<.085;
    let sign=sin(held?jointYaw[i]:yaw)>=0?1:-1;
    let tangent=sign*PI*.5;
    yaw+=angleDiff(tangent,yaw)*k;
   }
   // Only make a small correction if the spine itself is about to
   // touch a boundary. The flexible fins handle their own clearance.
   if(i>anchor){
    const space=h*.5*inv-abs(y);
    const gate=smooth((285-space)/270)*smooth((i-anchor)/32);
    pitch+=gate*(.34*(y>0?-1:1)-pitch);
   }
   // Water drag limits the angular speed of a trailing segment even
   // when the closest side of a curved fin changes at the wall.
   if(i>anchor && track.length>1){
    const rate=(7.1-2.25*s+2.6*drive)*dt;
    const diff=angleDiff(yaw,jointYaw[i]);
    yaw=jointYaw[i]+clamp(diff*(1-exp(-dt*(31-14*s))),-rate,rate);
   }
   jointYaw[i]=yaw;
   let a=cos(yaw),d=sin(yaw),e=cos(pitch),g=sin(pitch);
   let roll=mix(q[3],r[3],u)+motion*.028*sin(ft*1.6-i*.013)
            +drive*(.092*s+.018)*sin(undulation+.83);
   let cr=cos(roll),sr=sin(roll);
   b[0]=px;b[1]=py;b[2]=pz;
   b[3]=-a*g*cr+d*sr;b[4]=e*cr;b[5]=d*g*cr+a*sr;
   b[6]=d*cr+a*g*sr;b[7]=-e*sr;b[8]=a*cr-d*g*sr;
   px+=10*a*e;py+=10*g;pz-=10*d*e;
  }
  // Translate the whole skeleton to the swimming torso. The mouth is a
  // result of the pose, never the rotation origin.
  const root=bones[anchor];
  const ox=f.cx-root[0],oy=f.cy-root[1],oz=f.cz-root[2];
  origin[0]=ox;origin[1]=oy;origin[2]=oz;
  f.mx=w*.5+ox*f.unit*lens/(lens-oz);f.my=h*.5+oy*f.unit*lens/(lens-oz);
  // Deeper pleats on a partly folded fan. Water load twists the free
  // edges while the small breathing motion persists during rest.
  const pleatGain=1+.34*(1-f.spread)+.11*drive;
  const turnLoad=Math.tanh(f.turn*.68);
  let at=0;
  for(let i=0;i<points.length;i++){
   let p=points[i],{x,y,z,r,a,kind}=p,bright=1,op=1;
   if(kind===0){
    z*=1+.084*r*beat;
    x+=r*(4.6*beat+2.1*sin(fluid.breath-.58));
    y+=r*2.4*sin(fluid.breath-.72);
    y+=smooth((111-x)/85)*smooth((y-431)/26)*(3.9*sin(fluid.breath+.87)+f.gulp*16);
    let shine=cos(x*.013+.016*y+phase*.61+f.yaw*3);
    bright=.99+.036*shine+.018*cos(x*.031-t*1.3)+r*.032*beat;
    if(a<32)bright=1.06;
   }else if(kind===5){
    const limb=a>0?fluid.beatA:fluid.beatB;
    const power=(fluid.enabled?1:0)*clamp(.58+.44*fluid.effort+.18*fluid.steer*a,.47,1.13)*(.19+.81*motion+drift*(.09+.035*sin(tide+a)+.21*fluid.support));
    const stroke=sin(limb-r*.95+.18*sin(limb-r*.95));
    const finForce=a>0?fluid.finA:fluid.finB;
    const sweep=finForce[0]*cos(f.yaw)-finForce[2]*sin(f.yaw);
    let theta=.61+.63*power*stroke+.12*clamp(sweep,-1,1);
    z+=a*((x-297)*sin(theta)+10*r+6*beat);
    x=297+(x-297)*cos(theta);
    y+=r*power*(stroke*(18+7*fluid.support)-7+11*cos(limb-r*1.15)+30*finForce[1]*(1-fluid.resting));
    const ray=atan2(p.y-482,p.x-297);
    const camber=19*sin(PI*r)*(1-.46*ray*ray)+r*(6*sin(6*ray+.5*stroke)+8*ray*stroke);
    z+=a*camber*cos(theta);x-=camber*sin(theta);
    bright=.98+stroke*.12;op=.90;
   }else if(kind===4){
    let ribbon=fin*sin(ft*2.5-r*4.8+.67*a+2*fluid.flex);
    z+=a*r*(59+30*ribbon)+fin*(r*36*cos(phase-r*4)+105*r*r*fluid.flex);
    x+=r*(51+drive*92+31*ribbon);y-=r*(18+drive*54+20*ribbon);
    const trail=swell*r*r;
    x+=trail*(15*sin(tide-3.7*r+.9*a)+5*cos(ripple-6*r+a));
    y+=trail*5*cos(tide-4*r+.9*a);
    z+=trail*23*sin(ripple-4.8*r+.74*a);
    // Twist the narrow pelvic streamers about their long axes.
    z+=p.ribbonX*(.75*sin(tide-3*r+a)+.55*a);
    bright=.97+.13*ribbon;
   }else{
    let tail=kind===1,k=tail?1:kind===2?-1:1;
    let flutter=fin*sin(3.25*ft+a*4.7-8.9*r+kind*2),fold=fin*sin(1.92*ft-5.6*r+a*8.2);
    let billow=fin*cos(phase*.6-5*r+a*1.65+kind+2.3*fluid.flex);
    let spread=f.spread-.09*drive;
    let finY=tail?414:kind===2?313:519;
    let swing=(.82+spread*.18)+.034*billow-.038*drive-.009*abs(f.turn)*r;
    // Stream the free edges aft under load, keeping the roots attached.
    // The membrane stores elastic strain, so it opens after the stroke.
    const offset=tail?bendWeb(fluid.fan,p.x,p.y):medianBend(kind===2?fluid.dorsal:fluid.anal,p.x,p.y,r);
    const tuck=smooth(abs(offset)/(tail?.042:.052))*r;
    if(tail){
     swing-=.095*tuck;
     y=finY+(y-finY)*(swing+.036*flutter*r)+14*r*billow;
     x+=r*(16*flutter+7*fold+10*billow);
     z+=L*offset+r*(14*billow+11*flutter+7*fold);
    }else{
     x+=r*(38*(1-spread)+18*drive+12*billow+11*flutter)+32*tuck;
     y=finY+(y-finY)*(swing+.03*fold*r-.1*tuck)+r*10*flutter;
     z+=L*offset+r*(22*billow+13*fold+17*flutter)+k*4;
    }
    // A soft wave travels out along the rays and across the free edge.
    // Adjacent folds catch the light at slightly different times.
    let glimmer=0;
    if(swell>0 && r>.08){
     const edge=swell*smooth((r-.08)/.92)*r;
     const crest=(tail?tide:kind===2?.92*tide:1.14*tide)-3.9*r
                 +a*(tail?3.15:1.9)+kind*1.6;
     const tip=ripple-6.2*r-a*(tail?5.15:3.55)+kind;
     const sweep=sin(crest),curl=sin(tip);
     x+=edge*((tail?13:10)*sweep+4.7*curl);
     y+=edge*((tail?9:12)*cos(crest+.4)+4*cos(tip)*k);
     z+=edge*(30*sin(crest-.6)+14*curl);
     glimmer=edge*(.064*cos(crest)+.047*curl);
    }
    const ray=p.ray,free=p.free,rim=p.rim;
    const twist=.28*sin(tide-3.6*r+ray*2.3)+.42*turnLoad*r+.22*Math.tanh(offset*35);
    const phi=p.fold+twist;
    const ridge=sin(phi),secondary=sin(2.23*phi+.85*r+kind);
    const flute=ridge+.245*secondary+.13*cos(phi*3.34-r*2);
    const cup=sin(4.9*ray+kind+.67*sin(tide*.47-2*r)+.48*turnLoad);
    const edgeWave=sin(ripple*.82-5*r+ray*6.3+kind);
    const camber=free*((tail?45:kind===2?32:38)*flute*pleatGain+
      (tail?67:42)*cup+(tail?37:23)*turnLoad*(1-2*r));
    z+=camber+rim*(tail?23:16)*edgeWave;
    // Give up some projected area as the material folds towards the
    // viewer. Twin tips curl in opposite directions across a ridge.
    const shorten=free*(.12*abs(camber)+8*ridge*ridge)+rim*(9-9*secondary);
    const gather=free*(tail?11:8)*cos(phi)+rim*5*edgeWave;
    if(tail){
     x-=p.rx*shorten+p.ry*gather;y+=p.rx*gather-p.ry*shorten;
    }else{
     x+=gather+.38*shorten;y-=k*shorten;
    }
    bright=(1+r*(.09*flutter+.045*fold+.08*billow)+glimmer)*(1-.06*free*(1-ridge*ridge));
    op=.994-.175*rim-.074*rim*(1-ridge*ridge);
   }
   let ix=(x-24)*.1,j=max(0,Math.floor(ix)),v=ix-j,b=bones[j],c=bones[j+1];
   y-=433;
   let X=mix(b[0]+b[3]*y+b[6]*z,c[0]+c[3]*y+c[6]*z,v);
   let Y=mix(b[1]+b[4]*y+b[7]*z,c[1]+c[4]*y+c[7]*z,v);
   let Z=mix(b[2]+b[5]*y+b[8]*z,c[2]+c[5]*y+c[8]*z,v);
   let wz=Z+oz,zoom=f.unit*lens/(lens-wz);
   const finEdge=kind===2||kind===3?smooth((r-.34)/.52):0;
   if(x>785||finEdge>0){
    const pane=w*.5/zoom, margin=pane-abs(X+ox);
    if(margin<195){
     const arc=85*Math.log1p(exp((38-margin)/85))*max(finEdge,smooth((x-785)/145))*smooth((195-margin)/100);
     X-=Math.sign(X+ox)*arc;
     Z-=arc*.64;wz=Z+oz;zoom=f.unit*lens/(lens-wz);
    }
   }
   if(kind===1 || kind===2 || kind===3){
    // Fold the free edge of the fan as it brushes the top or floor.
    const halfHeight=h*.5/zoom;
    const room=(Y+oy<0?1:-1);
    const margin=halfHeight-abs(Y+oy);
    if(margin<156){
     const fold=smooth(r*3.5)*smooth((156-margin)/85);
     Y+=room*fold*43*Math.log1p(exp((24-margin)/43));
    }
   }
   world[i*3]=X;world[i*3+1]=Y;world[i*3+2]=Z;
   positions[at++]=w*.5+(ox+X)*zoom;
   positions[at++]=h*.5+(oy+Y)*zoom;
   positions[at++]=Z;
   positions[at++]=p.u;
   positions[at++]=p.v;
   const mist=clamp((150-wz)/2350);
   const shaft=(X+ox-.18*(Y+oy)+.21*wz)*.0063;
   const lightBand=.5+.5*cos(shaft+sin(shaft*.6+t*.73)+.6*t);
   bright*=.94+.114*lightBand*lightBand+.054*pow(.5+.5*sin(shaft*3.61+.84*t+2*lightBand),6);
   if(kind===0){
    // Camera-space view of the curved side wall of the fish.
    const side=Math.sign(z);
    const view=clamp(abs(b[8]-(X+ox)/(lens-wz)*b[6]));
    let edge=1-view;
    bright*=.93+.11*view+.046*side*b[7]+.13*edge*cos(.012*x+t*.84);
    if(a<33)bright*=1+.19*edge;
   }
   positions[at++]=bright*clamp(1+Z*.00012,.72,1.19);
   positions[at++]=kind===0?1:op*(1-.025*mist*mist);
  }
  // Reconstruct each moving membrane normal from its neighbouring world
  // positions. Two-sided light for fins, soft overhead reflection on scales.
  for(const {start,n,m} of patches){
   const stride=n+1,body=points[start].kind===0;
   for(let row=0;row<=m;row++)for(let col=0;col<=n;col++){
    const i=start+row*stride+col,j=i*3;
    let a=col?j-3:j,b=col<n?j+3:j,c=row?j-3*stride:j,d=row<m?j+3*stride:j;
    if(body&&(row===0||row===m)){c=(start+(m-1)*stride+col)*3;d=(start+stride+col)*3}
    const ax=world[b]-world[a],ay=world[b+1]-world[a+1],az=world[b+2]-world[a+2];
    const bx=world[d]-world[c],by=world[d+1]-world[c+1],bz=world[d+2]-world[c+2];
    let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    let inv=1/sqrt(nx*nx+ny*ny+nz*nz+.00001);
    nx*=inv;ny*=inv;nz*=inv;
    const viewZ=lens-oz-world[j+2],vx=-(world[j]+ox)/viewZ,vy=-(world[j+1]+oy)/viewZ;
    const facing=clamp(abs(nz+vx*nx+vy*ny)/sqrt(1+vx*vx+vy*vy));
    const light=-.29*nx-.87*ny+.395*nz;
    const half=clamp(abs(light+nz+vx*nx+vy*ny)/sqrt((vx-.29)**2+(vy-.87)**2+1.395**2));
    if(detail){
     // Refract overhead light through a moving surface. Project the
     // caustic pattern in tank space so it slides across a turning fish.
     const u=(world[j]+ox)*.008+.002*(world[j+1]+oy);
     const v=(world[j+2]+oz)*.009+.0015*(world[j+1]+oy);
     const crest=sin(u+.85*cos(v+.52*t)+.86*t)+.57*cos(1.76*v-.67*t+.65*sin(1.3*u+t*.47));
     const focus=1/(1+48*crest*crest);
     const ceiling=body?max(0,-ny):abs(ny);
     positions[7*i+5]*=1+(.046+.12*ceiling)*(focus-.22)+.115*half**42;
    }
    if(body){
     const sheen=half**16;
     const eye=points[i].a;
     if(eye<36){
      const cornea=smooth((36-eye)/10);
      positions[7*i+5]*=1+cornea*(.15*(1-facing)+.28*half**28);
     }
     positions[7*i+5]*=.775+.135*facing+.147*max(0,light)+.185*sheen;
    }else{
     // Warm transmitted light on the far side, bright grazing edges
     // and a moving specular lobe on the near side of each curved fold.
     const front=(nz+vx*nx+vy*ny)<0?-1:1;
     const diffuse=front*light;
     const rim=1-facing;
     const sheen=half**14;
     positions[7*i+5]*=.706+.49*max(0,diffuse)+.20*max(0,-diffuse)
       +.31*sheen+.105*rim*rim+.045*facing;
     positions[7*i+6]+=rim*(1-positions[7*i+6])*.76;
    }
   }
  }
 }
 // Draw the closed skin first. Fins may transmit the body underneath.
 const skin=patches.find(p=>points[p.start].kind===0);
 const order=new Uint16Array(indices.length);
 order.set(indices.subarray(skin.first,skin.first+skin.count));
 order.set(indices.subarray(0,skin.first),skin.count);
 order.set(indices.subarray(skin.first+skin.count),skin.first+skin.count);
 return {positions,indices:order,skinCount:skin.count,pose,bones,points,patches,origin}
}
function createRenderer(canvas,habitat,atlas,model,portrait){
 const gl=canvas.getContext("webgl",{alpha:false,antialias:true,preserveDrawingBuffer:false});
 if(!gl)return softRenderer(canvas,atlas,model,portrait,habitat);
 const vertex=`attribute vec3 pos;
 attribute vec2 uv, light;
 uniform vec2 viewport;
 varying vec2 tex,shine,screen; varying float localZ;
 void main(){
 gl_Position=vec4(pos.xy/viewport*vec2(2.,-2.)+vec2(-1.,1.),-pos.z*.0005,1.);
 tex=uv/vec2(1536.,1024.);shine=light;screen=pos.xy/viewport;localZ=pos.z;}`;
 const waterVertex=`attribute vec2 pos;varying vec2 tex;
 void main(){gl_Position=vec4(pos,0.,1.);tex=vec2(.5)+pos*vec2(.5,-.5);}`;
 const common=`precision highp float;uniform sampler2D img; uniform float scan; uniform vec3 tint; varying vec2 tex;`;
 const scales=common+`varying vec2 shine,screen;varying float localZ;
 uniform sampler2D plants;
 uniform float depth,t,aspect,solid;
 vec2 plantUV(vec2 st){
   vec2 q=st;
   float k=aspect<1.?0.:clamp((1.77-aspect)*.51,0.,.69);
   q.x+=k*sin(st.x*6.283185)*.095;
   q.y*=min(1.,2.05/aspect);
   float x=q.x,y=q.y;
   float leaf=smoothstep(.18,.48,abs(x-.5))*(1.-y)*.004;
   q.x+=leaf*(sin(t*.82+x*27.+y*9.)+.55*sin(t*1.17+y*33.));
   q.y+=leaf*.69*sin(x*29.-.79*t+y*16.);
   return q;
 }
 void main(){
 vec3 c=texture2D(img,tex).rgb;
 float v=max(max(c.r,c.g),c.b);
 if(solid<.5 && v<.041)discard;
 float alpha=solid>.5?1.:smoothstep(.041,.096,v)*shine.y;
 if(solid>.5)c=max(c,vec3(.013,.016,.035));
 vec3 color=c*shine.x;
 color+=vec3(.0,.065,.10)*c.b*max(0.,shine.x-.95)*3.;
 float z=depth+localZ;
 float haze=smoothstep(-450.,1800.,-z);
 // Light scatters through more water on a pass towards the rear.
 color.r*=.975-.185*haze;
 color=mix(color,vec3(.019,.19,.205),.045+.33*haze);
 vec2 q=plantUV(screen);
 float edge=smoothstep(.255,.372,abs(q.x-.5))*smoothstep(.26,.51,q.y);
 if(edge>.01 && z< -365.){
   vec3 leaf=texture2D(plants,q).rgb;
   float plant=smoothstep(.02,.062,leaf.g-leaf.b*.8)*smoothstep(.041,.10,leaf.g);
   // Only actual foreground foliage can occlude the closed skin.
   float cover=edge*plant*smoothstep(365.,805.,-z);
   alpha*=1.-(solid>.5?step(.62,cover):cover);
   if(alpha<.02)discard;
 }
 float energy=dot(c,vec3(.30,.44,.26))*shine.x;
 vec3 film=vec3(.005,.045,.09)+vec3(.11,.70,1.)*energy;
 gl_FragColor=vec4(mix(color*tint,film,scan),alpha);}`;
 const water=common+`uniform float t;uniform float aspect;
 void main(){
 vec2 q=tex;
 float k=aspect<1.?0.:clamp((1.77-aspect)*.51,0.,.69);
 q.x+=k*sin(tex.x*6.283185)*.095;
 q.y*=min(1.,2.05/aspect);
 float x=q.x,y=q.y;
 float edge=smoothstep(.18,.48,abs(x-.5));
 float leaf=edge*(1.-y)*.004;
 float surface=1.-smoothstep(0.,.105,y);
 float ripple=sin(77.*x+67.*y+1.4*t)+.58*sin(92.*x-183.*y-1.53*t)+.4*cos(160.*x+90.*y+.75*t);
 q.x+=leaf*(sin(t*.82+x*27.+y*9.)+.55*sin(t*1.17+y*33.))+.0028*surface*ripple;
 q.y+=leaf*.69*sin(x*29.-.79*t+y*16.)+.0038*surface*ripple;
 vec3 c=texture2D(img,q).rgb;
 float r=x-y*.19;
 float ray=sin(31.*r+.85*sin(t*.45+11.*r))*.5+.5;
 float fine=sin(92.*r+.5*sin(30.*r+t*.87)+t*.35)*.5+.5;
 float shaft=(.68*ray*ray+.32*fine*fine)*exp(-3.6*y-14.*(r-.43)*(r-.43));
 float glint=.035*sin(x*25.-t*.9+y*11.)+.023*cos(44.*x+25.*y+.81*t);
 c*=1.+glint+surface*ripple*.09;
 c+=vec3(.27,.7,.79)*shaft*.175;
 c*=1.-.31*smoothstep(.37,.75,length(tex-.5));
 gl_FragColor=vec4(mix(c*tint,vec3(.012,.048,.087)+dot(c,vec3(.22,.55,.23))*vec3(.04,.23,.35),scan),1.);
 }`;
 function program(v,f){
  const p=gl.createProgram();
  for(let [src,type] of [[v,gl.VERTEX_SHADER],[f,gl.FRAGMENT_SHADER]]){
   let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s)
  }
  gl.bindAttribLocation(p,0,'pos');gl.bindAttribLocation(p,1,'uv');gl.bindAttribLocation(p,2,'light');
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  let r={p};for(let n of ['viewport','t','tint','aspect','depth','plants','scan','solid'])r[n]=gl.getUniformLocation(p,n);return r;
 }
 function texture(image){
  let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  if(image===atlas){
   const pot=document.createElement('canvas');pot.width=2048;pot.height=1024;
   pot.getContext('2d').drawImage(image,0,0,2048,1024);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pot);
   gl.generateMipmap(gl.TEXTURE_2D);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  return t
 }
 let bg=program(waterVertex,water),animal=program(vertex,scales);
 let bgTex=texture(habitat),tall=texture(portrait),skin=texture(atlas);
 let quad=gl.createBuffer(),mesh=gl.createBuffer(),faces=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
 gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 gl.enableVertexAttribArray(0);
 return (w,h,t,waterTint,fishTint)=>{
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(bg.p);gl.bindTexture(gl.TEXTURE_2D,w<h?tall:bgTex);
  gl.uniform1f(bg.scan,scanning?1:0);gl.uniform1f(bg.t,t);gl.uniform1f(bg.aspect,w/h);gl.uniform3fv(bg.tint,waterTint);
  gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.useProgram(animal.p);gl.bindTexture(gl.TEXTURE_2D,skin);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,w<h?tall:bgTex);
  gl.uniform1i(animal.plants,1);gl.activeTexture(gl.TEXTURE0);
  gl.uniform1f(animal.scan,scanning?1:0);gl.uniform1f(animal.depth,model.origin[2]);gl.uniform1f(animal.aspect,w/h);gl.uniform1f(animal.t,t);
  gl.uniform3fv(animal.tint,fishTint);gl.uniform2f(animal.viewport,w,h);
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,model.positions,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(1,2,gl.FLOAT,false,28,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,28,20);
  gl.uniform1f(animal.solid,1);
  gl.drawElements(gl.TRIANGLES,model.skinCount,gl.UNSIGNED_SHORT,0);
  gl.uniform1f(animal.solid,0);
  gl.drawElements(gl.TRIANGLES,model.indices.length-model.skinCount,gl.UNSIGNED_SHORT,model.skinCount*2);
  gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);
 }
}
// When GPU rendering is unavailable, rasterize the same articulated model with a depth buffer.
function softRenderer(canvas,atlas,model,portrait,habitat){
 function plantDepth(image){
  const c=document.createElement('canvas'),d=c.getContext('2d');
  c.width=800;c.height=800;d.drawImage(image,0,0,800,800);
  let rgba=d.getImageData(0,0,800,800).data,out=new Uint8Array(640000);
  for(let j=0;j<800;j++)for(let i=0;i<800;i++){
   let a=i+j*800,g=rgba[4*a+1],b=rgba[4*a+2];
   out[a]=255*smooth((abs(i/800-.5)-.255)/.117)*smooth((j/800-.26)/.25)*smooth((g-b*.8-5)/11)*smooth((g-10)/15);
  }
  return out;
 }
 const wide=plantDepth(habitat),tall=plantDepth(portrait);
 const ctx=canvas.getContext('2d'),tmp=document.createElement('canvas'),g=tmp.getContext('2d');
 tmp.width=1536;tmp.height=1024;g.drawImage(atlas,0,0);
 let map=g.getImageData(0,0,1536,1024).data,buf,zbuf;
 const p=model.positions,ids=model.indices;
 return (w,h,t,tint,light)=>{
  const s=min(canvas.width/w,1.5,1000/w*2);
  let x0=w,y0=h,x1=0,y1=0;
  for(let i=0;i<p.length;i+=7){x0=min(x0,p[i]);y0=min(y0,p[i+1]);x1=max(x1,p[i]);y1=max(y1,p[i+1])}
  x0=Math.floor(x0)-1;y0=Math.floor(y0)-1;
  let W=Math.ceil((x1-x0)*s)+3,H=Math.ceil((y1-y0)*s)+3;
  if(!buf||buf.width<W||buf.height<H){
   tmp.width=W+120;tmp.height=H+120;
   buf=g.createImageData(tmp.width,tmp.height);zbuf=new Float32Array(tmp.width*tmp.height)
  }
  let pix=buf.data;pix.fill(0);zbuf.fill(-2000);
  const mask=w<h?tall:wide,scaleX=800/(s*w),scaleY=800/(s*h),offsetX=800*x0/w,offsetY=800*y0/h;
  for(let k=0;k<ids.length;k+=3){
   const solid=k<model.skinCount;
   let a=ids[k]*7,b=ids[k+1]*7,c=ids[k+2]*7;
   let x=(p[a]-x0)*s,y=(p[a+1]-y0)*s,dx=(p[b]-p[a])*s,dy=(p[b+1]-p[a+1])*s,ex=(p[c]-p[a])*s,ey=(p[c+1]-p[a+1])*s;
   const det=dx*ey-ex*dy;if(abs(det)<.00001)continue;
   let left=Math.ceil(x+min(0,dx,ex)),right=Math.floor(x+max(0,dx,ex)),bottom=Math.floor(y+max(0,dy,ey));
   for(let j=Math.ceil(y+min(0,dy,ey));j<=bottom;j++){
    for(let i=left;i<=right;i++){
     const m=((i-x)*ey-(j-y)*ex)/det,n=((j-y)*dx-(i-x)*dy)/det,l=1-m-n;
     if(m< -1e-6||n< -1e-6||l< -1e-6)continue;
     let z=l*p[a+2]+m*p[b+2]+n*p[c+2],q=j*tmp.width+i;
     if(z<zbuf[q])continue;
     const u=l*p[a+3]+m*p[b+3]+n*p[c+3]-.5,v=max(0,l*p[a+4]+m*p[b+4]+n*p[c+4]-.5);
     const o=((v|0)*1536+(u|0))*4,du=u-(u|0),dv=v-(v|0);
     const wa=(1-du)*(1-dv),wb=du*(1-dv),wc=(1-du)*dv,wd=du*dv;
     const red=map[o]*wa+map[o+4]*wb+map[o+6144]*wc+map[o+6148]*wd;
     const green=map[o+1]*wa+map[o+5]*wb+map[o+6145]*wc+map[o+6149]*wd;
     const blue=map[o+2]*wa+map[o+6]*wb+map[o+6146]*wc+map[o+6150]*wd;
     const value=max(red,green,blue);
     if(!solid&&value<10.5)continue;
     const br=l*p[a+5]+m*p[b+5]+n*p[c+5],opacity=solid?1:smooth((value-10.5)/14)*(l*p[a+6]+m*p[b+6]+n*p[c+6]);
     zbuf[q]=z;q*=4;
     const range=-model.origin[2]-z,haze=smooth((range+450)/2250),fog=.045+.33*haze;
     let fade=1;
     if(range>365){
      let col=(i*scaleX+offsetX)|0,row=(j*scaleY+offsetY)|0;
      if(col>=0&&col<800&&row>=0&&row<800)fade-=mask[row*800+col]*smooth((range-365)/440)/255
     }
     if(solid)fade=fade<.38?0:1;
     if(scanning){
      const energy=(.30*map[o]+.44*map[o+1]+.26*map[o+2])*br;
      pix[q]=1+.11*energy;pix[q+1]=11+.7*energy;pix[q+2]=23+energy;pix[q+3]=255*opacity*fade;
      continue;
     }
     const alpha=opacity*fade,behind=solid?0:pix[q+3]/255*(1-alpha);
     const finalAlpha=alpha+behind,weight=alpha/max(finalAlpha,.000001);
     pix[q]=mix(pix[q],mix(max(solid?3:0,red)*br*(.975-.185*haze),5,fog)*light[0],weight);
     pix[q+1]=mix(pix[q+1],mix(max(solid?4:0,green)*br,48,fog)*light[1],weight);
     pix[q+2]=mix(pix[q+2],mix(max(solid?9:0,blue)*br,52,fog)*light[2],weight);
     pix[q+3]=255*finalAlpha
    }
   }
  }
  g.putImageData(buf,0,0);ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h);
  if(scanning){ctx.fillStyle='rgba(2,13,27,.86)';ctx.fillRect(0,0,w,h)}else{
  ctx.fillStyle='rgba(0,0,0,'+clamp(1-tint[1])+')';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='rgba(255,95,9,'+max(0,tint[0]-1)*.48+')';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='rgba(0,49,125,'+max(0,tint[2]-tint[1])*.55+')';ctx.fillRect(0,0,w,h);
  }
  ctx.drawImage(tmp,x0,y0,tmp.width/s,tmp.height/s);
 }
}

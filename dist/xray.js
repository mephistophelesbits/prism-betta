'use strict';
function makeScan(){
 const {positions:p,bones,origin,points,patches,indices}=model;
 const names=['Body','Caudal','Dorsal','Anal','Pelvic','Pectoral'];
 const layers={Rig:true,Mesh:true,Load:true,Forces:true,Wake:true,Current:true,Trail:true,Target:true};
 let pin=-1,history=[],prev,speed=0,hz=0,breathing=0,fps=0,refresh=-1,atlas,mask,edges=[];
 const panel=$('wakePanel'),map=$('wakeMap').getContext('2d');
 const heat=document.createElement('canvas'),plot=heat.getContext('2d');
 let expanded=false,lastStep=-1,bitmap;
 function expand(on){
  expanded=on;panel.setAttribute('aria-expanded',on);
  panel.classList.toggle('large',on);dirty()
 }
 panel.onclick=()=>expand(!expanded);
 const samples=[],regions=[];
 for(const [patch,fin,name] of [[0,fluid.fan,'Tail'],[1,fluid.dorsal,'Dorsal'],[2,fluid.anal,'Anal']]){
  fin.panels.forEach((panel,i)=>regions.push({patch,panel,name:name+' section '+(i+1)}))
 }
 let selected=-1;
 const presetButtons=[...document.querySelectorAll('[data-k]')];
 for(const button of presetButtons)button.onclick=()=>{
  fluid.fan.stiffness=Number(button.dataset.k);
  for(const b of presetButtons)b.setAttribute('aria-pressed',String(button===b));
  dirty()
 };
 const api={prepare(a){atlas=a},before(){prev=[fish.cx,fish.cy,fish.cz,fluid.beatA,fluid.beatB,fluid.breath]},
 record(dt,elapsed){
  speed=hypot(fish.cx-prev[0],fish.cy-prev[1],fish.cz-prev[2])/L/dt;
  hz=(fluid.beatA-prev[3]+fluid.beatB-prev[4])/(4*PI*dt);
  breathing=(fluid.breath-prev[5])/(2*PI*dt);
  if(!frozen)fps+=((1/elapsed)-fps)*(fps?.1:1);
  if(!history.length||t-history.at(-1)[0]>=.025)
   history.push([t,fish.cx,fish.cy,fish.cz,fluid.enabled?sin(fluid.beatA):0,fluid.enabled?sin(fluid.beatB):0,fluid.vent]);
  while(history.length&&history[0][0]<t-6)history.shift();
 },draw,tap,interact(){selected=pin=-1;pause(false)}};
 function build(){
  let c=document.createElement('canvas');c.width=atlas.width;c.height=atlas.height;
  let g=c.getContext('2d');g.drawImage(atlas,0,0);
  let rgba=g.getImageData(0,0,c.width,c.height).data;
  mask=points.map(({u,v,kind})=>{if(kind===0)return true;let i=4*(Math.floor(v)*c.width+Math.floor(u));return max(rgba[i],rgba[i+1],rgba[i+2])>19});
  // Keep each marker on a visible vertex of its own fin.
  const used=new Set();
  for(const {patch,panel} of regions){
   const x=panel.ax??(936+(panel.col+1)*112.5),y=panel.ay??(414+109*(panel.row-3));
   let id=-1,best=Infinity;
   for(let i=patches[patch].start;i<patches[patch+1].start;i++){
    if(!mask[i]||used.has(i))continue;
    const dist=(points[i].x-x)**2+(points[i].y-y)**2;
    if(dist<best){best=dist;id=i}
   }
   used.add(id);samples.push(id)
  }
  for(let {start,n,m} of patches){
   for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const k=start+j*(n+1)+i;
    if(!mask[k])continue;
    if(i&&j%3===0&&mask[k-1])edges.push(k*7,(k-1)*7);
    if(j&&i%3===0&&mask[k-n-1])edges.push(k*7,(k-n-1)*7);
   }
  }
 }
 const dirty=()=>{api.dirty=true;refresh=-1};
 window.addEventListener('resize',()=>{api.resized=true;dirty()});
 function details(show){if(show)expand(false);$('details').hidden=!show;$('dataBtn').setAttribute('aria-expanded',show);dirty()}
 function pause(on){
  frozen=on;stepsPending=0;last=0;
  $('freeze').querySelector('use').setAttribute('href',on?'#playIcon':'#pauseIcon');
  $('freeze').querySelector('span').textContent=on?'Resume':'Pause';
  $('nextFrame').hidden=!on;dirty()
 }
 function power(on){
  fluid.enabled=on;
  $('muscles').setAttribute('aria-pressed',on);$('muscles').querySelector('b').textContent=on?'On':'Off';
  if(on&&action==='rest')beginHold();
  dirty()
 }
 $('muscles').onclick=()=>power(!fluid.enabled);
 $('still').onchange=()=>{fluid.currentScale=$('still').checked?0:1;dirty()};
 let twinning=false,organ=0,zoom=false,lensLeft;
 function view(name){
  expand(false);lights(false);details(false);
  const wasScanning=scanning;
  zoom=false;twinning=name==='twin';scanning=name!=='tank';
  document.body.classList.toggle('scanning',scanning);
  document.body.classList.toggle('twinning',twinning);
  $('xray').setAttribute('aria-pressed',name==='scan');
  $('twinBtn').setAttribute('aria-pressed',twinning);
  $('readout').hidden=!scanning;
  if(name!=='scan'){if(!fluid.enabled)power(true);fluid.currentScale=1;$('still').checked=false}
  selected=pin=-1;
  if(!scanning||!wasScanning){history=[];pause(false)}
  dirty()
 }
 $('xray').onclick=()=>view(!scanning||twinning?'scan':'tank');
 $('twinBtn').onclick=()=>view(twinning?'tank':'twin');
 const keys=[...document.querySelectorAll('[data-organ]')];
 keys.forEach((button,i)=>button.onclick=()=>{
  zoom=!zoom||i!==organ;lensLeft=undefined;organ=i;keys.forEach((b,k)=>b.setAttribute('aria-pressed',i===k));lights(false);dirty()
 });
 function twinInfo(){
  $('reason').textContent=twin.reason;
  $('counts').textContent=twin.gulps+' air gulps · '+twin.pellets+' pellets eaten';
  for(const [key,value] of [['air',twin.air],['hunger',1-twin.full],['fatigue',twin.fatigue]]){
   $(key+'Meter').value=value;$(key+'Text').textContent=Math.round(100*value)+'%'
  }
  const when=twin.lastAir===null?'Awaiting first gulp':'Last gulp '+Math.floor(t-twin.lastAir)+' s ago';
  $('organInfo').textContent=[
   'Absorbs oxygen from swallowed air · '+when,
   'Exchange gases with water · '+fmt(breathing,2)+' cycles/s',
   'Simulated pulse follows swimming effort · '+Math.round(100*twin.effort)+'% effort',
   'Helps regulate buoyancy · '+(fluid.vy>.001?'Sinking':fluid.vy<-.001?'Rising':'Holding depth'),
   'Expands after a meal · '+Math.round(100*twin.full)+'% full'
  ][organ]
 }
 // Illustrative cutaway in the swimmer's moving local frame. Sample each
 // outline across both axes of the rib cage so it keeps volume head-on.
 function anatomy(magnified=false){
  const u=fish.unit*fish.depth,thin=max(magnified?.24:.65,u*2.6);
  const colors=['#71ffde','#ff9893','#ff5488','#a1cfff','#ffca70'];
  function path(points,color,width){
   ctx.beginPath();for(let pt of points)ctx.lineTo(...pt);
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  const spine=[];
  for(let i=14;i<=91;i++){
   const y=-14-37*sin(PI*(i-14)/77);
   spine.push(joint(i,y));
   if(i%3===0){
    const x=24+i*10;
    const rib=(profile(sections,x,2)-433)*.84;
    for(let side of [-1,1]){
     ctx.beginPath();ctx.moveTo(...joint(i,y));
     ctx.quadraticCurveTo(...joint(i+1,0,side*profile(sections,x,3)),...joint(i+3,rib,side*10));
     ctx.lineWidth=thin;ctx.strokeStyle='#b6efff66';ctx.stroke()
    }
    path([joint(i-1,(profile(sections,x)-433)*.84),joint(i,y)],'#b6efff80',thin)
   }
  }
  path(spine,'#bbf7ffbf',2*thin);
  for(let i=1;i<spine.length;i+=3){
   ctx.fillStyle='#e1fcff';ctx.beginPath();ctx.arc(...spine[i],thin*1.72,0,2*PI);ctx.fill()
  }
  // Convex silhouette of an ellipsoid on the local spine.
  function sac(k,i,y,z,rx,ry,rz,angle=0){
   const center=joint(i,y,z),verts=[];
   for(let j=0;j<32;j++){
    const a=PI*j/16,dx=rx*cos(a),dy=ry*sin(a);
    for(const b of [-.94,0,.94]){
     const ax=dx*cos(b),ay=dy*cos(b);
     const station=i+(ax*cos(angle)-ay*sin(angle))/10,base=Math.floor(station);
     const v=y+ax*sin(angle)+ay*cos(angle),d=z+rz*sin(b);
     const a0=joint(base,v,d),a1=joint(base+1,v,d);
     verts.push([mix(a0[0],a1[0],station-base),mix(a0[1],a1[1],station-base)])
    }
   }
   verts.push(joint(i,y,z-rz),joint(i,y,z+rz));
   verts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
   function hull(){
    const side=[];
    for(const p of verts){
     while(side.length>=2){
      const a=side[side.length-2],b=side[side.length-1];
      if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
      side.pop()
     }
     side.push(p)
    }
    return side
   }
   const outline=hull();verts.reverse();outline.push(...hull());
   ctx.beginPath();for(const p of outline)ctx.lineTo(...p);ctx.closePath();
   const col=colors[k],r=max(1,u*max(rx,ry));
   const g=ctx.createRadialGradient(center[0],center[1]-r*.17,0,...center,r);
   g.addColorStop(0,col);g.addColorStop(1,col+'4a');
   ctx.fillStyle=g;ctx.strokeStyle=col;ctx.lineWidth=thin;
   ctx.shadowColor=col;ctx.shadowBlur=k===organ?(magnified?6:10):0;
   ctx.fill();ctx.stroke();ctx.shadowBlur=0
  }
  sac(3,47,-14,0,152,24,32,-.05);
  sac(4,36,49,0,55+38*twin.full,21+16*twin.full,32,.19);
  const beat=1+.21*exp(-120*(twin.pulse-.2)**2);
  const fill=1+.19*exp(-115*(twin.pulse-.91)**2);
  path([joint(26,59),joint(24,74),joint(22,75),joint(20,52)],'#ff86a9',max(thin,u*7));
  sac(2,26,63,0,16*fill,13*fill,14*fill,-.56);
  sac(2,24,76,0,21*beat,16*beat,18*beat,-.36);
  sac(2,22,71,0,8,13,9,-.7);
  const fresh=twin.lastAir===null?0:exp(-(t-twin.lastAir)*1.5);
  for(const side of [-1,1]){
   for(let k=0;k<4;k++){
    const v=fluid.vent;
    const arc=-.38+.14*k+.085*v,span=31+3*k+3*v;
    sac(1,17+2*k,20,side*(33+5*v),10,span,9,arc);
    if(magnified&&side===1){
     const c=joint(17+2*k,20,side*(33+5*v));
     ctx.save();ctx.clip();
     for(let q=-span;q<span;q+=5){
      path([[c[0]-20*u,c[1]+u*(q-6)],[c[0]+20*u,c[1]+u*(q+6)]],'#70143577',u*1.2)
     }
     ctx.restore()
    }
   }
   for(let k=0;k<3;k++)sac(0,18+2*k,-34-7*sin(k*1.6),side*30,13,17+6*fresh,12,.35*k-.42)
  }
  if(magnified)return;
  const [j,y]=[[20,-42],[20,24],[24,74],[47,-14],[36,49]][organ];
  const c=joint(j,y),r=max(8,u*[48,57,34,52,50][organ]);
  ctx.strokeStyle=colors[organ];ctx.lineWidth=1.2;ctx.beginPath();
  ctx.arc(...c,r,0,2*PI);ctx.stroke();
  if(!zoom)return;
  // Draw the same 3D cutaway again at higher resolution. Keep it clear
  // of the selected point, even when the animal is close to the glass.
  const radius=clamp(min(h*.115,w*.18),38,96);
  if(lensLeft===undefined||abs(c[0]/w-.5)>.14)lensLeft=c[0]>w/2;
  const cy=w<h&&h>620?(c[1]>h*.54?h*.37:h*.61):h*.46,cx=lensLeft?radius+23:w-radius-23;
  const factor=max(1.3,radius/(u*[100,117,91,183,146][organ]));
  const ink=colors[organ],dist=hypot(cx-c[0],cy-c[1]),dx=(cx-c[0])/dist,dy=(cy-c[1])/dist;
  ctx.save();
  if(dist>r+radius)path([[c[0]+r*dx,c[1]+r*dy],[cx-radius*dx,cy-radius*dy]],ink+'a0',1);
  ctx.beginPath();ctx.arc(cx,cy,radius,0,2*PI);ctx.fillStyle='#031529ee';ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=1.25;ctx.stroke();
  ctx.clip();ctx.translate(cx,cy);ctx.scale(factor,factor);ctx.translate(-c[0],-c[1]);
  anatomy(true);
  ctx.restore()
 }
 $('freeze').onclick=()=>pause(!frozen);
 $('nextFrame').onclick=()=>{if(frozen){stepsPending++;dirty()}};
 $('dataBtn').onclick=()=>details($('details').hidden);
 $('closeDetails').onclick=()=>details(false);
 document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||$('hud').inert||e.repeat)return;
  if(e.key.toLowerCase()==='x')$('xray').click();
  else if(scanning){
   if(e.key==='Escape'&&$('sizer').hidden)twinning?view('tank'):expanded?expand(false):$('details').hidden?$('xray').click():details(false);
   if(e.key==='ArrowRight'&&frozen&&e.target!==$('sizeRange'))$('nextFrame').click();
   if(e.key===' '&&e.target===document.body){e.preventDefault();pause(!frozen)}
  }
 });
 for(let key of Object.keys(layers)){
  let b=document.createElement('button');b.textContent=key;b.setAttribute('aria-pressed',true);
  b.onclick=()=>{layers[key]=!layers[key];b.setAttribute('aria-pressed',layers[key]);$('forceKey').hidden=!layers.Forces;panel.hidden=!layers.Wake;$('loadKey').hidden=!layers.Load;
   if(!layers.Load&&selected>=0)selected=pin=-1;$('wakeHelp').hidden=!layers.Wake;dirty()};
  $('layers').append(b)
 }
 function tap(x,y){
  if(twinning){pause(false);return false}
  if(expanded){expand(false);return true}
  if(!$('details').hidden){details(false);return true}
  selected=-1;
  if(layers.Load){
   let closest=clamp(lengthPx*.025,10,18);
   samples.forEach((id,n)=>{
    const d=hypot(p[7*id]-x,p[7*id+1]-y);
    if(d<closest){closest=d;selected=n}
   });
   if(selected>=0){pin=samples[selected];dirty();return true}
  }
  let best=Infinity,id=-1;
  for(let i=0;i<points.length;i++){
   if(!mask?.[i])continue;
   let k=7*i,d=(p[k]-x)**2+(p[k+1]-y)**2;
   if(d>clamp(lengthPx*.026,10,22)**2)continue;
   let cost=d-.11*p[k+2];
   if(cost<best){best=cost;id=i}
  }
  pin=id;dirty();if(id<0)pause(false);return id>=0
 }
 function project(x,y,z){const s=fish.unit*lens/(lens-z);return [w*.5+x*s,h*.5+y*s]}
 function joint(i,y=0,z=0){
  let b=bones[i];return project(...origin.map((o,k)=>o+b[k]+b[k+3]*y+b[k+6]*z))
 }
 function xyz(i){
  const k=i*7,z=p[k+2]+origin[2],s=(1-z/lens)/fish.unit;
  return [(p[k]-w*.5)*s,(p[k+1]-h*.5)*s,z]
 }
 const fmt=(v,n=2)=>v.toFixed(n),vec=(a,s=L)=>a.map(x=>fmt(x/s,3)).join('  ');
 const label=()=>selected>=0?regions[selected].name:names[points[pin].kind]+'  #'+pin;
 const gold='#ffd585',ice='#adfff6';
 // Top view looks down the Y axis. Positive curl Y is counterclockwise
 // with X right and Z down. Choose the strongest sample in each column.
 function drawWake(){
  const {dims:[nx,ny,nz],sx,sz,spin,stats}=wake;
  const mx=wake.fine?.dims[0]||nx,mz=wake.fine?.dims[2]||nz;
  if(!bitmap||heat.width!==mx||heat.height!==mz){
   heat.width=mx;heat.height=mz;bitmap=plot.createImageData(nx,nz);lastStep=-1
  }
  const W=512,H=352,dx=W/nx,dz=H/nz;
  if(lastStep!==stats.steps){
   lastStep=stats.steps;
   for(let k=1;k<=mz;k++)for(let i=1;i<=mx;i++){
    let peak=wake.fine?.map[(k-1)*mx+i-1]||0;
    if(!wake.fine)for(let j=1;j<=ny;j++){
     const s=spin[i+sx*j+sz*k];
     if(abs(s)>abs(peak))peak=s
    }
    const n=((k-1)*mx+i-1)*4,level=1-exp(-1.28*abs(peak));
    const color=peak<0?[255,149,70]:[85,177,255];
    for(let e=0;e<3;e++)bitmap.data[n+e]=color[e];
    bitmap.data[n+3]=235*level
   }
   plot.putImageData(bitmap,0,0)
  }
  map.clearRect(0,0,W,H);map.drawImage(heat,0,0,W,H);
  map.lineWidth=1;map.strokeStyle='#b9eeff20';map.beginPath();
  for(let i=1;i<8;i++){map.moveTo(i*64,0);map.lineTo(i*64,H)}
  for(let j=1;j<6;j++){map.moveTo(0,j*H/6);map.lineTo(W,j*H/6)}
  map.stroke();
  map.beginPath();
  // Project velocity vectors at the strongest horizontal flow in each column.
  for(let k=1;k<=nz;k+=2)for(let i=1;i<=nx;i+=2){
   let q=0,best=0;
   for(let j=1;j<=ny;j++){
    const n=k*sz+j*sx+i,speed=wake.u[n]**2+wake.w[n]**2;
    if(speed>best){q=n;best=speed}
   }
   if(best<.00002)continue;
   const x=(i-.5)*dx,y=(k-.5)*dz,scale=1/(.005+sqrt(best)*.71);
   const a=wake.u[q]*scale*dx,b=wake.w[q]*scale*dz;
   map.moveTo(x,y);map.lineTo(x+a,y+b);map.lineTo(x+.62*a-.23*b,y+.62*b+.23*a);
   map.moveTo(x+a,y+b);map.lineTo(x+.62*a+.23*b,y+.62*b-.23*a)
  }
  map.strokeStyle='#e2ffff99';map.lineWidth=1.75;map.stroke();
  const px=i=>((origin[0]+bones[i][0])/L-wake.x0)/wake.h*dx;
  const pz=i=>((origin[2]+bones[i][2])/L-wake.z0)/wake.h*dz;
  map.beginPath();for(let i=0;i<149;i+=2)map.lineTo(px(i),pz(i));
  map.lineWidth=5;map.strokeStyle='#b4fff5';map.stroke();
  map.beginPath();map.arc(px(0),pz(0),8,0,2*PI);map.fillStyle='white';map.fill();
  // Draw advected particle histories through the same camera as the rig.
  for(const side of [-1,1]){
   ctx.beginPath();
   for(const trail of wake.paths){
    if(trail.sign!==side)continue;
    let first=true;
    for(let n=max(0,trail.path.length-36);n<trail.path.length;n+=3){
     const v=trail.path,z=v[n+2]*L,scale=lengthPx*lens/(lens-z);
     const x=w*.5+v[n]*scale,y=h*.5+v[n+1]*scale;
     if(first)ctx.moveTo(x,y);else ctx.lineTo(x,y);first=false
    }
   }
   ctx.strokeStyle=side<0?'#ffb36a99':'#81caffab';ctx.lineWidth=1.4;ctx.stroke()
  }
 }

 function draw(){
  if(!mask)build();
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  function stroke(color,width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  function dot(x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fillStyle=color;ctx.fill()}
  if(twinning)anatomy();else{
  if(layers.Wake)drawWake();
  if(layers.Current){
   let v=[],step=clamp(w/16,52,96);
   ctx.beginPath();
   for(let x=step*.5;x<w;x+=step)for(let y=step*.5;y<h;y+=step){
    current(x/w,y/h,fish.cz/L,t,v);
    let gain=step*5/(1+7*hypot(v[0],v[1])),dx=gain*v[0],dy=gain*v[1];
    ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);
    ctx.lineTo(x+.67*dx+.23*dy,y+.67*dy-.23*dx);
    ctx.moveTo(x+dx,y+dy);ctx.lineTo(x+.67*dx-.23*dy,y+.67*dy+.23*dx)
   }
   stroke('#7beafa59',1)
  }
  if(layers.Trail){
   for(let [ts,x,y,z] of history)dot(...project(x,y,z),1.6,'rgba(255,210,120,'+(.7*(1-(t-ts)/6))+')')
  }
  if(layers.Mesh){
   ctx.beginPath();
   for(let i=0;i<edges.length;i+=2){
    let a=edges[i],b=edges[i+1];ctx.moveTo(p[a],p[a+1]);ctx.lineTo(p[b],p[b+1])
   }
   stroke('#71edff78',.67);
  }
  if(layers.Rig){
   ctx.beginPath();
   for(let i=20;i<=84;i+=4){
    const x=24+10*i;
    ctx.moveTo(...joint(i+2,(profile(sections,x)-433)*.75));
    ctx.quadraticCurveTo(...joint(i-2),...joint(i+3,(profile(sections,x,2)-433)*.79))
   }
   stroke('#c5ffffb3',1.25);
   ctx.beginPath();for(let i=0;i<=90;i++)ctx.lineTo(...joint(i));
   ctx.shadowColor='#26ffee';ctx.shadowBlur=9;stroke(ice,2);
   for(let i=0;i<=90;i+=5)dot(...joint(i),i===35?5:2.5,i===35?gold:'#efffff');
   ctx.shadowBlur=0;
  }
  if(layers.Load){
   samples.forEach((id,n)=>{
    const value=abs(regions[n].panel.load);
    const a=1-exp(-value*46),r=clamp(lengthPx*.006,1.5,4.2)+a*clamp(lengthPx*.003,.7,2);
    const color='rgb('+Math.round(96+159*a)+','+Math.round(231-110*a)+','+Math.round(255-184*a)+')';
    dot(p[id*7],p[id*7+1],r+1.25,'#001b2bda');
    dot(p[id*7],p[id*7+1],r,color)
   })
  }
  if(layers.Forces){
   const colors=['#ffb46d','#78ffe1','#ff85b1','#c1a8ff'];
   const center=project(fish.cx,fish.cy,fish.cz);
   for(const [i,key] of ['tail','fins','drag','weight'].entries()){
    const d=key==='fins'?fluid.forces.fins.map((v,k)=>v+fluid.forces.median[k]):fluid.forces[key],end=project(fish.cx+100*d[0],fish.cy+100*d[1],fish.cz+100*d[2]);
    const dx=end[0]-center[0],dy=end[1]-center[1],norm=hypot(dx,dy);
    if(norm<.001)continue;
    const size=min(115,lengthPx*.21)*Math.tanh(1.48*sqrt(norm/(100*fish.unit)));
    if(size<3)continue;
    const start=i===0?joint(88):i===1?joint(27):center;
    ctx.save();ctx.translate(...start);ctx.rotate(atan2(dy,dx));
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(size,0);
    ctx.lineTo(size-5,-3);ctx.moveTo(size,0);ctx.lineTo(size-5,3);
    stroke('#05172dac',4);stroke(colors[i],2);ctx.restore()
   }
  }
  if(layers.Target&&target&&fluid.enabled){
   let {x,y}=target;
   ctx.beginPath();ctx.moveTo(fish.mx,fish.my);ctx.lineTo(x,y);
   ctx.setLineDash([4,6]);stroke(gold,1);ctx.setLineDash([]);
   ctx.beginPath();ctx.arc(x,y,12,0,PI*2);stroke(gold,1.4);dot(x,y,3,gold)
  }
  if(pin>=0){
   let x=p[pin*7],y=p[pin*7+1],u=clamp(x+(x>w/2?-239:40),8,w-210),v=clamp(y+(y>h*.48?-114:65),70,h-127);
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u+96,v+24);stroke(gold,1);
   dot(x,y,5,gold);dot(x,y,2,'#082333');
   ctx.fillStyle='#031421ed';ctx.fillRect(u,v,202,50);
   ctx.font='bold 12px monospace';ctx.fillStyle=gold;ctx.fillText(label(),u+10,v+19);
   ctx.font='11px monospace';ctx.fillStyle=ice;const local=regions[selected]?.panel;
   ctx.fillText(local?fmt(abs(local.load),4)+' BL/s²   '+fmt(local.offset*100,2)+'% bend':vec(xyz(pin))+' BL',u+10,v+37)
  }
  }
  ctx.restore();
  if(refresh<0||t-refresh>.10||frozen){updateUI();refresh=t}
  api.resized=api.dirty=false;
 }
 function updateUI(){
  const put=(id,x)=>$(id).textContent=x;
  put('signal',frozen?'Paused':'Live');put('frameNo','#'+renderFrame);
  put('behavior',!fluid.enabled?'Drifting':({rest:'Resting',look:'Investigating',feed:'Feeding',hover:'Hovering',glide:'Gliding',cruise:'Swimming',breathe:'Surfacing'})[action]||action);
  if(twinning){
   put('velocity',fmt(speed,3)+' BL/s');put('depthVal',fmt(fish.cz/L,3)+' BL');
   if(target?.intent)put('behavior',target.intent==='shelter'?'Seeking cover':'Foraging');
   twinInfo();return
  }
  put('deflection',fmt(100*fluid.fan.peak,2)+'% bend');
  put('thrust',fmt(fluid.thrust,3)+' BL/s²');
  const gauge=$('muscleTrace').getContext('2d');
  gauge.clearRect(0,0,400,62);
  fluid.joints.forEach((j,i)=>{
   for(let r=0;r<2;r++){
    gauge.fillStyle='#a5cde327';gauge.fillRect(i*40,3+r*31,34,25);
    const n=fluid.enabled?(r?j.right:j.left):0;
    gauge.fillStyle=r?'#62c6ff':ice;gauge.fillRect(i*40,3+r*31,34*n,25)
   }
  });
  put('velocity',fmt(speed,3)+' BL/s');put('depthVal',fmt(fish.cz/L,3)+' BL');
  put('finRate',fmt(hz)+' Hz');put('breathRate',fmt(breathing)+' Hz');
  put('geometry',points.length.toLocaleString('en-US')+' vertices · '+bones.length+' joints');
  put('perf',fmt(t,2)+' s'+(frozen?'':' · '+Math.round(fps)+' fps'));
  put('gesture',!fluid.enabled?'Muscles off · Switch on to swim again':pin>=0?'Tracking '+label()+' · Tap water to release':w<520?'Tap fish to inspect · Tap water to guide':'Tap the fish to inspect a point · Tap water to set a target');
  put('peakSpin',fmt(wake.fine?wake.stats.spin||0:wake.stats.curl,2)+' s⁻¹');
  const g=$('traces').getContext('2d');g.clearRect(0,0,480,120);
  for(let i=4;i<=6;i++){
   g.beginPath();for(let a of history)g.lineTo(480-80*(t-a[0]),(i===6?89:30)-22*a[i]);
   g.strokeStyle=[ice,'#4eaefa',gold][i-4];g.lineWidth=2.7;g.stroke()
  }
  if($('details').hidden)return;
  const deg=x=>fmt(x*180/PI,1)+'°';
  let rows=[
   ['Motion',fluid.enabled?action:'Passive drift'],
   ['Wake grid',(wake.fine?.dims||wake.dims).join(' × ')+(wake.fine?' · 60 Hz':' · 24 Hz')],
   ['RMS divergence in',fmt(wake.stats.divBefore,5)+' s⁻¹'],
   ['After projection',fmt(wake.stats.divAfter,5)+' s⁻¹'],
   ['Peak wake speed',fmt(wake.stats.peak,4)+' BL/s'],
   [wake.fine?'Peak vertical spin':'Peak vorticity',fmt(wake.fine?wake.stats.spin||0:wake.stats.curl,3)+' s⁻¹'],
   ['Tail stiffness',fluid.fan.stiffness+'×'],
   ['Dorsal bend',fmt(100*fluid.dorsal.peak,3)+'% BL'],
   ['Anal fin bend',fmt(100*fluid.anal.peak,3)+'% BL'],
   ['Tail bend',fmt(100*fluid.fan.peak,2)+'% BL'],
   ['Peak tail load',fmt(fluid.fan.peakLoad,4)+' BL/s²'],
   ['Thrust',fmt(fluid.thrust,4)+' BL/s²'],
   ['Tail sweep',fmt(fluid.tipSpeed,3)+' BL/s'],
   ['Forces / mass','XYZ · BL/s²'],
   ...Object.entries(fluid.forces).map(([k,v])=>[({tail:'Tail',median:'Dorsal + anal',drag:'Drag',fins:'Pectorals',weight:'Weight − buoyancy',wall:'Glass',net:'Net'})[k],vec(v,1)]),
   ['Acceleration · yaw',fmt(fluid.torque[0]/.017,2)+' rad/s²'],['XYZ · BL',vec([fish.cx,fish.cy,fish.cz])],['Yaw / pitch / roll',[fish.yaw,fish.pitch,fish.bank].map(deg).join(' ')],
   ['Speed',fmt(speed,3)+' BL/s'],['Drive',fmt(fish.drive*100,1)+'%'],['Fin spread',fmt(fish.spread*100,1)+'%'],
   ['Target',target?target.type+' · '+Math.round(target.x)+', '+Math.round(target.y)+' px':'None'],
   ['Current · BL/s',vec(fluid.flow,1)],['Vertical (+ down)',fmt(fluid.fall,5)+' BL/s'],['Extra fin lift',fmt(fluid.support*100,1)+'%'],['Gills',fmt(breathing)+' Hz'],['Pectorals',fmt(hz)+' Hz'],
   ['Geometry',indices.length/3+' triangles'],['Suspended particles',motes.length],['Bubbles / ripples',bubbles.length+' / '+rings.length],['Food',foods.length],['Viewport',w+' × '+h+' px']
  ];
  if(pin>=0)rows.unshift([label(),vec(xyz(pin))+' BL']);
  if(selected>=0){
   const local=regions[selected]?.panel;
   rows.unshift([regions[selected].name+' · load',fmt(abs(local.load),4)+' BL/s²'],['Signed bend',fmt(100*local.offset,3)+'% BL'],['Normal slip',fmt(local.slip,4)+' BL/s'],['Wake · BL/s',vec(local.water,1)])
  }
  $('tables').innerHTML=rows.map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')
 }
 $('snapshot').onclick=()=>{
  let data={units:{forces:'BL/s²',velocity:'BL/s',angles:'rad',torque:'BL²/s² per mass'},frame:renderFrame,seconds:t,wake:wake.snapshot(),gpu:lab.metrics(),action,wait,twin,sizePercent,fish,fluid,speedBLperSec:speed,averageFinHz:hz,breathingHz:breathing,target,foods,bubbles,rings,motes,mode,fishTint,waterTint,
   camera:{w,h,lens,unitsPerBL:L,axis:'X right Y down Z toward viewer',origin},pin,
   mesh:{bones:bones.map(b=>[...b]),vertices:points.map((_,i)=>xyz(i)),attributes:'screen X,Y (px), Z relative to origin, atlas U,V (px), brightness, opacity',positions:[...p],points,patches,indices:[...indices],names}};
  let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  a.download='prism-'+renderFrame+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 return api
}

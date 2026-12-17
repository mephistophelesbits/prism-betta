'use strict';
const lab=(()=>{
 const names={0:'Standard',4:'High',6:'Ultra',8:'Max'};
 const panel=$('lab'),status=$('device'),button=$('quality'),bench=$('bench'),text=$('testCopy');
 const profiles=[...document.querySelectorAll('[data-level]')];
 const instructions='Run a 30-second swim with five targets. Keep the tab visible and leave the controls untouched.';
 let level=0,gpu=null,token=0,pending=false,start=0,frames=[],stepBase=0,history=[],test=null,report=null,credit=0;
 function show(on){
  if(on){lights(false);if(!$('details').hidden)$('closeDetails').click()}
  panel.hidden=!on;button.setAttribute('aria-expanded',String(on));if(on)display()
 }
 button.onclick=()=>show(panel.hidden);$('closeLab').onclick=()=>show(false);
 for(const id of ['xray','dataBtn','light','size','twinBtn','hideUI'])$(id).addEventListener('click',()=>show(false));
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(test)stop('Test cancelled.');show(false)};
  if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='g'&&!$('hud').inert)show(panel.hidden)
 });
 function count(){return gpu?gpu.metrics.completed:wake.stats.steps}
 function reset(){start=0;frames=[];history=[];stepBase=count();credit=0}
 function display(){
  const m=gpu?.metrics,dims=m?.dims||wake.dims;
  const cells=dims.reduce((a,b)=>a*b,1);
  $('dims').textContent=dims.join(' × ')+' · '+(cells<1e6?cells.toLocaleString('en-US'):(cells/1e6).toFixed(2)+'M');
  $('passes').textContent=(m?.iterations||10)+' sweeps · '+(m?60:24)+' Hz target';
  $('pixels').textContent=scene.width+' × '+scene.height;
  $('gpuTime').textContent=m?.stepMs!=null?m.stepMs.toFixed(2)+' ms':m?'Timing unavailable':'CPU solver';
  button.classList.toggle('active',!!m);
  $('profileName').textContent=test?(test.remaining?test.remaining+' s left':'Testing…'):m?names[level]+' · GPU':'Performance';
  for(const b of profiles){
   b.setAttribute('aria-pressed',String(+b.dataset.level===level));
   b.disabled=pending&&+b.dataset.level!==0
  }
  bench.disabled=pending;
 }
 function stop(message){
  if(!test)return;
  test=null;text.textContent=message;bench.textContent='Run again';display()
 }
 function clear(){
  gpu?.destroy();gpu=null;
  for(const f of [fluid.fan,fluid.dorsal,fluid.anal])for(const p of f.panels)delete p.probe;
  wake.fine=null;detail=level=0;pending=false;reset();
  resize();scan.dirty=scan.resized=true;
 }
 async function select(n){
  const ticket=++token;
  $('report').hidden=true;report=null;
  text.textContent=instructions;
  bench.textContent='Run 30 s test';
  stop('Test cancelled after a profile change.');clear();
  status.classList.remove('error');status.textContent='Standard · CPU water';display();
  if(!n)return;
  pending=true;display();status.textContent='Preparing '+names[n]+' · WebGPU…';
  const fallback=e=>{
   if(token!==ticket)return;
   ++token;stop('Test stopped. GPU unavailable.');clear();
   status.classList.add('error');status.textContent='Standard active. '+(e?.message||'WebGPU unavailable. Try a lower preset.');
   show(true)
  };
  try{
   const g=await gpuWake(wake,n,fallback);
   if(ticket!==token){g.destroy();return}
   if(g.grid!==wake){g.destroy();return select(n)}
   gpu=g;detail=level=n;pending=false;
   wake.fine={...g.metrics,map:g.map};
   status.textContent='WebGPU · '+g.metrics.adapter+' · '+g.metrics.memoryMiB+' MiB buffers';
   reset();resize();scan.dirty=scan.resized=true;display()
  }catch(e){fallback(e)}
 }
 for(let b of profiles)b.onclick=()=>select(+b.dataset.level);
 window.addEventListener('resize',()=>{
  if(test&&(test.width!==scene.width||test.height!==scene.height))stop('Test cancelled because the viewport changed.');
  if(gpu&&gpu.grid!==wake)select(level);else display()
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stop('Test cancelled while the tab was hidden.');
  reset()
 });
 function timestep(elapsed,paused){
  if(!gpu)return paused?1/60:Math.min(.075,elapsed);
  if(!paused)credit=Math.min(2/60,credit+elapsed);
  if(!gpu.ready()||(!paused&&credit<1/60-1e-6))return 0;
  if(!paused)credit=Math.max(0,credit-1/60);
  return 1/60
 }
 function advance(dt){
  if(gpu)gpu.advance().then(()=>{if(frozen)scan.dirty=true});
  else wake.advance(dt,injectStroke)
 }
 function p95(a){return [...a].sort((a,b)=>a-b)[Math.max(0,Math.ceil(a.length*.95)-1)]||0}
 function plot(){
  const c=$('chart').getContext('2d');c.clearRect(0,0,620,96);
  c.strokeStyle='#8beacd33';c.beginPath();c.moveTo(0,63);c.lineTo(620,63);c.stroke();
  for(let i=0;i<history.length;i++){
   const y=Math.min(96,2*history[i]);
   c.fillStyle=y>67?'#ffb777':'#77e2ce';c.fillRect(615-(history.length-1-i)*5,96-y,3,y)
  }
 }
 function run(now,updated){
  const a=test;if(!a)return;
  if(frozen||!fluid.enabled)return stop('Test stopped while swimming was paused.');
  if(foods.length||sizePercent!==a.fishSize||scanning!==a.xray||
      mode!==a.lighting||fluid.currentScale!==a.currentScale)
   return stop('Settings or feeding changed. Run the test again to compare results.');
  if(!a.zero){
   if(now-a.begin<2000)return;
   a.zero=now;a.base=count();a.last=now;a.lastStep=count();a.time=t;
  }
  const seconds=(now-a.zero)/1000;
  if(updated&&now>a.last){
   a.intervals.push(now-a.last);a.last=now;
   if(gpu?.metrics.stepMs!=null&&count()>a.lastStep)a.compute.push(gpu.metrics.stepMs);
   a.lastStep=count()
  }
  if(seconds>=30){
   const simulatedSeconds=t-a.time,waterTargetHz=gpu?60:24;
   const metrics=prismBenchmark.summarize({seconds,simulatedSeconds,frameIntervalsMs:a.intervals,
    waterSteps:count()-a.base,gpuFluidSamplesMs:a.compute,waterTargetHz});
   report={schemaVersion:2,profile:names[level],adapter:gpu?.metrics.adapter||'CPU fluid',
    solver:gpu?'WebGPU':'CPU',dimensions:gpu?.metrics.dims||wake.dims,
    iterations:gpu?.metrics.iterations||10,render:[scene.width,scene.height],
    viewport:[w,h],devicePixelRatio:window.devicePixelRatio||1,
    fishSizePercent:a.fishSize,lighting:a.lighting,currentScale:a.currentScale,xray:a.xray,
    seconds,simulatedSeconds,...metrics,frameIntervalsMs:a.intervals,
    gpuFluidSamplesMs:a.compute,waterStats:{...wake.stats}};
   const p95=metrics.frameP95ms==null?'—':metrics.frameP95ms.toFixed(1)+' ms';
   stop(names[level]+' · '+metrics.fps.toFixed(1)+' FPS · '+p95+' frame p95 · '+
    metrics.simulationRealtimeRatio.toFixed(2)+'× real-time · '+
    metrics.waterStepsPerSecond.toFixed(1)+'/'+waterTargetHz+' water steps/s');
   $('report').hidden=false;show(true);return
  }
  if(seconds>=6*a.turn){
   const [x,y,z]=[[.8,.4,280],[.2,.58,-680],[.68,.34,150],[.26,.46,300],[.73,.59,-300]][a.turn++];
   plan(x*w,y*h,'look',z);target.arc=0
  }
  const remaining=Math.ceil(30-seconds);
  if(a.remaining!==remaining){
   a.remaining=remaining;text.textContent='Testing '+names[level]+' · '+remaining+' s remaining';
   $('profileName').textContent=remaining+' s left'
  }
 }
 bench.onclick=()=>{
  if(test)return stop('Test cancelled.');
  if(frozen||!fluid.enabled||foods.length){text.textContent='Resume swimming, enable muscles and finish feeding first.';return}
  test={width:scene.width,height:scene.height,fishSize:sizePercent,xray:scanning,lighting:mode,
    currentScale:fluid.currentScale,begin:performance.now(),zero:0,turn:0,intervals:[],compute:[]};
  $('report').hidden=true;bench.textContent='Stop test';text.textContent='Warming up for 2 s…';display();show(false)
 };
 $('report').onclick=()=>{
  if(!report)return;
  let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}));
  a.download='prism-'+report.profile.toLowerCase()+'-benchmark.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 let rendered=0;
 function record(now,updated){
  if(updated)rendered++;
  run(now,updated);
  if(!start){record.prev=now;start=now;stepBase=count();rendered=0;return}
  if(updated){frames.push(now-(record.prev||now));record.prev=now;history.push(frames.at(-1));if(history.length>124)history.shift()}
  if(now-start>=750){
   if(!panel.hidden){
    $('fpsNow').textContent=(rendered*1000/(now-start)).toFixed(1);
    $('stepsNow').textContent=(Math.max(0,count()-stepBase)*1000/(now-start)).toFixed(1);
    $('msNow').textContent=frames.length?p95(frames).toFixed(1)+' ms':'—';
    display();plot()
   }
   stepBase=count();start=now;frames=[];rendered=0
  }
 }
 const preset=new URLSearchParams(location.search).get('quality');
 const id=Object.keys(names).find(i=>names[i].toLowerCase()===preset);
 if(id){show(true);select(+id)}
 return {record,advance,timestep,cancelForInteraction:()=>stop('Tank interaction interrupted the test. Run it again.'),metrics:()=>gpu?.metrics||null}
})();

if(new URLSearchParams(location.search).get('twin')==='1')$('twinBtn').click();

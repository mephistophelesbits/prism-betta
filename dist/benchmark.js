'use strict';
const prismBenchmark=(()=>{
 function percentile(values,q) {
  const sorted=values.filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
  return sorted.length?sorted[Math.max(0,Math.ceil(sorted.length*q)-1)]:null;
 }
 function summarize({seconds,simulatedSeconds,frameIntervalsMs,waterSteps,gpuFluidSamplesMs,waterTargetHz}) {
  if(!(seconds>0))throw new RangeError('Benchmark elapsed time must be positive');
  const frames=frameIntervalsMs.filter(v=>Number.isFinite(v)&&v>0);
  const frameP99ms=percentile(frames,.99);
  const waterStepsPerSecond=Math.max(0,waterSteps)/seconds;
  return {fps:frames.length/seconds,frameP95ms:percentile(frames,.95),frameP99ms,
   framesOver33ms:frames.filter(v=>v>1000/30).length,
   framesOver33msFraction:frames.length?frames.filter(v=>v>1000/30).length/frames.length:null,
   simulationRealtimeRatio:simulatedSeconds/seconds,
   waterStepsPerSecond,waterTargetHz,waterTargetRatio:waterStepsPerSecond/waterTargetHz,
   gpuFluidP95ms:percentile(gpuFluidSamplesMs,.95)};
 }
 return {summarize};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=prismBenchmark;

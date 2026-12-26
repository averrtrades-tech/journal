/* Shared video export (Dec 2026): paints a canvas animation frame by frame and returns a silent H.264 MP4, all in the browser.
   Not real time, so nothing is dropped on a slow device. Needs lib/mp4-muxer.js loaded too.
   VX.make({canvas, draw, dur, fps, onProgress, isCancelled}) -> Promise<{blob, ext}>, or null when cancelled
     canvas       any even size (up to 1920x1080 or 1600x1200 at 60 fps); do not paint on it elsewhere while exporting
     draw(t)      paints second t
     fps          default 60; falls back to 30 if the browser can't encode that size at 60
     onProgress   optional, called with 0..1;  isCancelled optional, return true to stop */
window.VX=(function(){"use strict";
async function pick(w,h,fps){
  if(!window.VideoEncoder||!window.VideoFrame)return null;
  for(const f of fps>30?[fps,30]:[fps])for(const codec of ["avc1.64002a","avc1.4d002a","avc1.42002a"]){
    const c={codec,width:w,height:h,bitrate:Math.round(w*h*f*.1),framerate:f,avc:{format:"avc"}};
    try{if((await VideoEncoder.isConfigSupported(c)).supported)return c}catch(e){}}
  return null}
async function make(o){
  const cv=o.canvas,w=cv.width,h=cv.height,prog=o.onProgress||(()=>{}),stop=o.isCancelled||(()=>false),cfg=await pick(w,h,o.fps||60);
  if(!cfg)throw new Error("This browser can't make MP4 videos. Open the journal in Chrome, Edge or Safari and try again.");
  const fps=cfg.framerate,n=Math.round(o.dur*fps),us=1e6/fps;
  const mux=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:"avc",width:w,height:h,frameRate:fps},fastStart:"in-memory"});
  let err=null;const enc=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:e=>{err=e}});
  /* a message, unlike a timer, is not slowed down when the window is in the background */
  const mc=new MessageChannel(),tick=()=>new Promise(r=>{mc.port1.onmessage=r;mc.port2.postMessage(0)});
  try{enc.configure(cfg);
    for(let i=0;i<n;i++){
      while(enc.encodeQueueSize>4&&!err&&!stop())await tick();
      if(err)throw err;if(stop())return null;
      o.draw(i/fps);const f=new VideoFrame(cv,{timestamp:Math.round(i*us),duration:Math.round(us)});
      enc.encode(f,{keyFrame:i%(fps*2)===0});f.close();
      if(i%6===0){prog(i/n);await tick()}}
    await enc.flush();if(err)throw err;if(stop())return null;mux.finalize();prog(1);
    return {blob:new Blob([mux.target.buffer],{type:"video/mp4"}),ext:"mp4"}}
  finally{mc.port1.close();if(enc.state!=="closed")enc.close()}}
return {make}})();

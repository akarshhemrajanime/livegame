// Measure decoded timestamps. MediaRecorder/WebM often omits a frame count.
import {execFileSync} from 'node:child_process'
const file=process.argv[2]
if(!file)throw Error('node tools/check-race-recording.mjs <video.webm>')
const {streams,frames}=JSON.parse(execFileSync('ffprobe',[
  '-v','error','-show_entries','stream=index,codec_type,width,height:frame=stream_index,best_effort_timestamp_time,pkt_duration_time',
  '-of','json','-i',file
],{encoding:'utf8',maxBuffer:32*1024*1024}))
function timeline(type){
  const stream=streams.find(s=>s.codec_type===type)
  if(!stream)throw Error('Missing '+type)
  const samples=frames.filter(f=>f.stream_index===stream.index&&Number.isFinite(+f.best_effort_timestamp_time))
  if(samples.length<2)throw Error('Missing timestamps for '+type)
  const start=+samples[0].best_effort_timestamp_time,last=samples.at(-1)
  const span=+last.best_effort_timestamp_time-start
  const period=span/(samples.length-1)
  const end=start+span+(+last.pkt_duration_time||period)
  let gap=0
  for(let i=1;i<samples.length;i++)gap=Math.max(gap,samples[i].best_effort_timestamp_time-samples[i-1].best_effort_timestamp_time)
  return {start,end,duration:end-start,frames:samples.length,fps:1/period,longestMs:gap*1000}
}
const video=timeline('video'),audio=timeline('audio')
const {width,height}=streams.find(s=>s.codec_type==='video')
const startOffsetMs=(audio.start-video.start)*1000,endOffsetMs=(audio.end-video.end)*1000
console.log(JSON.stringify({width,height,video,startOffsetMs,endOffsetMs,audioSeconds:audio.duration},null,2))
if(Math.max(width,height)!==1920||Math.min(width,height)!==1080||
  Math.abs(video.duration-60)>1||video.fps<29.95||video.longestMs>67||
  Math.max(Math.abs(startOffsetMs),Math.abs(endOffsetMs))>100)process.exitCode=1

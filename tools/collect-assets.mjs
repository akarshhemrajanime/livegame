import fs from 'node:fs'
import {createHash} from 'node:crypto'
const root='asset-library'
import {tasks,priority} from './asset-queries.mjs'
const todo=Object.entries(tasks).flatMap(([group,list])=>list.split('|').map((q,i)=>({group,q,i})))
  .filter(({q})=>!process.argv.includes('--priority')||priority.has(q))
  .sort((a,b)=>Number(priority.has(b.q))-Number(priority.has(a.q))||a.i-b.i)
const token=process.env.SKETCHFAB_TOKEN
const api='https://api.sketchfab.com/v3/'
const manifest=root+'/catalog.json'
const assets=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest)):{}
const seen=new Set(Object.values(assets).map(a=>a.uid))
let stop=false
async function json(path,auth=false){
  const result=await fetch(api+path,{headers:auth?{Authorization:'Token '+token}:{},redirect:'error',signal:AbortSignal.timeout(16000)})
  if([401,403,429].includes(result.status))stop=true
  if(!result.ok)throw Error('Sketchfab HTTP '+result.status)
  return result.json()
}
async function download(url,size){
  if(!url.startsWith('https://')||size>12500000)throw Error()
  const data=Buffer.alloc(size)
  let offset=0
  await Promise.all(Array.from({length:3},async()=>{
    while(offset<size){
      if(stop)throw Error('API paused')
      const start=offset,end=Math.min(size,start+680000)-1
      offset=end+1
      const r=await fetch(url,{headers:{Range:'bytes='+start+'-'+end},signal:AbortSignal.timeout(32000)})
      if([401,429].includes(r.status))stop=true
      if(r.status!==206 && !(r.status===200 && start===0 && size===end+1))throw Error('GLB download HTTP '+r.status)
      const part=Buffer.from(await r.arrayBuffer())
      if(part.length!==end-start+1)throw Error()
      part.copy(data,start)
    }
  }))
  if(data.toString('ascii',0,4)!=='glTF'||data.readUInt32LE(8)!==size)throw Error()
  const gltf=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))
  if(!gltf.meshes?.length || [...gltf.buffers,...(gltf.images||[])].some(v=>v.uri))throw Error()
  return {data,gltf}
}
async function run({group,q}){
  const key=group+'/'+q.toLowerCase().replaceAll(' ','-')
  if(assets[key] || stop)return
  const {results}=await json('search?type=models&downloadable=true&count=36&q='+encodeURIComponent(q))
  const candidates=results.filter(m=>m.archives?.glb?.size>0 && m.archives.glb.size<8000000 && m.faceCount>=350 && m.faceCount<130000 && !m.isAgeRestricted &&
    ['CC Attribution','CC0 Public Domain Dedication'].includes(m.license?.label) &&
    !(q==='sail'&&/\b(?:sail ?boat|sailing ship)\b/i.test(m.name)) &&
    !/mario kart|hospital bed|burnout 3|marble madness|tow truck hat|mater\s*\(|fantasy city|parking garage entrance|rockmine keep|house cat|hcr2|gorilla tag|free fire|gun skin|low[ -]?poly|stylized|voxel|jojo|ripped|extracted|minecraft|roblox|gta [iv]|cartoon|fortnite|downloaded from|ported from|anime|chibi|nsfw|nude|disney|weapon|warcraft|pokemon|pixar|hot wheels/i.test(m.name+' '+m.description))
  function score(m){
    const name=m.name.toLowerCase()
    return 6*Number(name.includes(q.toLowerCase()))+q.toLowerCase().split(' ').filter(w=>name.includes(w)).length*3+Math.min(m.faceCount/15000,1)+Number(m.archives.glb.textureCount>0)+Number(m.animationCount>0)-m.archives.glb.size/4000000
  }
  const m=candidates.sort((a,b)=>score(b)-score(a)).find(a=>!seen.has(a.uid)&&score(a)>=3 && q.split(' ').every(w=>a.name.toLowerCase().includes(w.toLowerCase())))
  if(!m||!token||stop)return
  seen.add(m.uid)
  const {glb}=await json('models/'+m.uid+'/download',true)
  if(stop)return
  const {data,gltf}=await download(glb.url,glb.size)
  fs.mkdirSync(root+'/'+group,{recursive:true})
  fs.writeFileSync(root+'/'+key+'.glb',data)
  assets[key]={query:q,uid:m.uid,title:m.name,author:m.user.displayName,url:m.viewerUrl,license:m.license.label,
    file:key+'.glb',bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),triangles:m.faceCount,
    images:gltf.images?.length||0,animations:gltf.animations?.length||0,status:'review'}
  fs.writeFileSync(manifest,JSON.stringify(assets,null,2))
  console.log(key,m.name)
}
if(!token)throw Error('Set SKETCHFAB_TOKEN')
await Promise.all(Array.from({length:3},async()=>{
  while(todo.length&&!stop){
    const t=todo.shift()
    try{await run(t)}catch(error){console.log('Skipped',t.q,error.message)}
  }
}))
if(stop){
  console.error('API paused')
  process.exitCode=1
}
console.log('Total',Object.keys(assets).length)

import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {tasks} from './asset-queries.mjs'
import {libraryCatalog} from '../public/video-maker/car-racing/library-catalog.js'

const root='asset-library/'
const items=JSON.parse(fs.readFileSync(root+'catalog.json','utf8'))
for(const [kind,{source,uid,author}] of Object.entries(libraryCatalog)){
  const item=items[source]
  if(!item||item.uid!==uid||item.author!==author||item.gameFile!==kind+'.glb'||item.status!=='integrated'){
    throw Error('Dekorasi belum tercatat dalam katalog: '+kind)
  }
}
function libraryFiles(directory=''){
  return fs.readdirSync(root+directory,{withFileTypes:true}).flatMap(entry=>{
    const path=directory+entry.name
    if(entry.isDirectory())return libraryFiles(path+'/')
    return entry.isFile()&&/\.glb$/i.test(entry.name)?[path]:[]
  })
}
const catalogFiles=new Set(Object.values(items).map(item=>item.file))
for(const path of libraryFiles()){
  if(!catalogFiles.has(path))throw Error('GLB belum tercatat dalam katalog: '+path)
}
const clean=v=>String(v).replace(/[<>|\[\]\r\n]/g,' ')
const labels={sport:'Keluarga sport',vehicles:'Kendaraan',animals:'Hewan',nature:'Alam',track:'Lintasan dan efek',city:'Kota',interior:'Interior',accessories:'Aksesori dan karakter'}
let integrated=0,count=0,rejected=0,total=0
const lines=[],audit={}
for(const [group,queries] of Object.entries(tasks)){
  lines.push('## '+labels[group],'','|Target|Model dan sumber|Kreator|Lisensi|MiB|Gambar / animasi|Status|','|---|---|---|---|---:|---|---|')
  for(const query of queries.split('|')){
    total++
    const key=group+'/'+query.toLowerCase().replaceAll(' ','-')
    const a=items[key]
    if(!a){
      lines.push('|'+query+'|—|—|—|—|—|Belum ada|')
      continue
    }
    const bytes=fs.readFileSync(root+a.file)
    if(createHash('sha256').update(bytes).digest('hex')!==a.sha256)throw Error('Checksum '+key)
    const reject=a.status==='replace'||/mario kart|hospital bed|burnout 3|hcr2|gorilla tag|free fire|gun skin|low[ -]?poly|stylized|marble madness|tow truck hat|house cat|fantasy city|parking garage entrance|rockmine keep/i.test(a.title)
    const gameFile=a.gameFile??(a.uid==='94cf468d966d46f2aeae5264caa107b2'?'road-barrier.glb':null)
    const active=!!gameFile
    if(active&&!bytes.equals(fs.readFileSync('public/video-maker/car-racing/assets/'+gameFile)))throw Error('Game copy '+key)
    const length=bytes.readUInt32LE(12)
    if(bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('GLB '+key)
    const data=JSON.parse(bytes.toString('utf8',20,20+length))
    const parts=data.meshes.flatMap(m=>m.primitives)
    const triangles=parts.reduce((sum,part)=>{
      const vertices=data.accessors[part.indices??part.attributes.POSITION].count
      switch(part.mode??4){
        case 4: return sum+Math.floor(vertices/3)
        case 5:
        case 6: return sum+Math.max(0,vertices-2)
        default: return sum
      }
    },0)
    const images=(data.images??[]).map(img=>{
      const view=data.bufferViews[img.bufferView]
      if(!view||28+length+(view.byteOffset??0)+view.byteLength>bytes.length)throw Error('Image '+key)
      return {type:img.mimeType,bytes:view.byteLength}
    })
    audit[key]={uid:a.uid,license:a.license,status:active?'integrated':reject?'replace':'review',...(active?{gameFile}:{}),images,
      triangles,requiredExtensions:data.extensionsRequired??[],
      primitives:parts.length,uv:parts.filter(p=>p.attributes.TEXCOORD_0!=null).length,
      normals:parts.filter(p=>p.attributes.NORMAL!=null).length,
      joints:data.skins?.map(s=>s.joints.length)??[],animations:data.animations?.map(x=>x.name??'unnamed')??[],
      materials:(data.materials??[]).map(m=>{
        const p=m.pbrMetallicRoughness??{},spec=m.extensions?.KHR_materials_pbrSpecularGlossiness
        return {name:m.name,alpha:m.alphaMode??'OPAQUE',color:!!(p.baseColorTexture||spec?.diffuseTexture),
          normal:!!m.normalTexture,metalRough:!!p.metallicRoughnessTexture,ao:!!m.occlusionTexture,
          specGloss:!!spec?.specularGlossinessTexture}
      })}
    if(active)integrated++
    else if(reject)rejected++
    else count++
    const status=active?'Terintegrasi':reject?'Cari pengganti':'[Periksa GLB](./'+a.file+')'
    lines.push('|'+query+'|['+clean(a.title)+'](https://sketchfab.com/models/'+a.uid+')|'+clean(a.author)+'|'+clean(a.license)+'|'+(a.bytes/1048576).toFixed(2)+'|'+a.images+' / '+a.animations+'|'+status+(a.reviewNote?' · '+clean(a.reviewNote):'')+'|')
  }
  lines.push('')
}
if(Object.keys(items).some(k=>!audit[k]))throw Error('Katalog memuat target yang tidak diperiksa')
fs.writeFileSync(root+'audit.json',JSON.stringify(audit,null,2))
const counts=total+' target, '+(count+rejected+integrated)+' GLB tersimpan, '+integrated+' terintegrasi, '+count+' kandidat untuk diperiksa, '+rejected+' perlu pengganti, '+(total-count-rejected-integrated)+' belum ada.'
fs.writeFileSync(root+'README.md',['# Inventaris Sketchfab Car Racing','',counts,'','[Audit GLB](./audit.json) mencatat jumlah segitiga geometri sumber, ekstensi wajib, UV, material, gambar, rig dan animasi per UID. Jumlah segitiga dihitung sebelum instancing atau LOD. Berkas sumber disimpan terpisah dari salinan game. Penyaringan awal berdasarkan judul. Cari pengganti bila objek, gaya atau asal model meragukan. Verifikasi tampilan, hak penggunaan, kredit dan rig sebelum integrasi. Jumlah gambar mencakup seluruh tekstur tertanam, bukan jumlah skin.','',...lines].join('\n'))
console.log(counts)

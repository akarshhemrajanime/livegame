// Run in a separate Node process. These stand-ins exercise module startup and
// selection handlers without a browser. They do not compile shaders or draw pixels.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import '../public/video-maker/konser-band/lib/three.min.js'
const labels=new Set()
const ctx=new Proxy({fillText:text=>labels.add(text),getImageData:()=>({data:[]})},{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))})
class Element{
 constructor(tag=''){this.tagName=tag.toUpperCase();this.style={};this.children=[];this.dataset={};this.selectedIndex=-1}
 append(...args){this.children.push(...args)}
 add(o){this.append(o);o.remove=()=>{this.children=this.children.filter(child=>child!==o)};if(this.selectedIndex<0)this.selectedIndex=0}
 replaceChildren(...args){this.children=args;this.selectedIndex=args.length?0:-1}
 get options(){return this.children.filter(o=>o instanceof Option)}
 get value(){return this.options[this.selectedIndex]?.value??this.val??''}
 set value(v){this.val=String(v);this.selectedIndex=this.options.findIndex(o=>o.value===this.val)}
 get firstElementChild(){return this.children[0]}
 setAttribute(){}
 click(){this.onclick?.()}
 getContext(){return ctx}
}
globalThis.Option=class{constructor(text,value){this.value=String(value);this.textContent=text}}
const dir='public/video-maker/car-racing/'
const html=fs.readFileSync(dir+'index.html','utf8')
const ui={}
for(const [,tag,key] of html.matchAll(/<(\w+) [^>]*?id="(\w+)"/g))ui[key]=new Element(tag)
for(const angle of [0,1]){const b=new Element();b.append(new Element());b.dataset.angle=angle;ui.thumbs.append(b)}
ui.style.value='real';ui.mode.selectedIndex=0;ui.orbit.value=0;ui.skin.value='stock'
globalThis.window={addEventListener(){}}
globalThis.document={createElement:t=>new Element(t),getElementById:key=>ui[key]}
globalThis.location={search:''}
globalThis.mountVideoSettings=()=>({read:()=>({w:1920,h:1080,fps:30})})
let frame,draws=0,lastScene
const stored=new Map()
globalThis.localStorage={getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)}
globalThis.confirm=()=>true
globalThis.requestAnimationFrame=fn=>frame=fn
globalThis.fetch=async p=>new Response(fs.readFileSync(dir+p))
THREE.TextureLoader.prototype.loadAsync=async()=>new THREE.Texture()
THREE.WebGLRenderer=class{constructor(){return {setSize(){},shadowMap:{},render(scene){lastScene=scene;draws++}}}}
await import('../public/video-maker/car-racing/app.js')
async function check(){
 for(let i=0;i<50&&ui.setup.disabled;i++)await new Promise(r=>setTimeout(r,20))
 assert.equal(ui.warning.hidden,true,ui.warning.textContent)
 frame(performance.now())
}
await check()
assert.equal(ui.car.value,'7')
for(const [tab,panel] of [['garageTab','garagePanel'],['editorTab','customMaps'],['videoTab','videoPanel'],['raceTab','racePanel']]){
 ui[tab].click()
 assert.deepEqual(['racePanel','garagePanel','customMaps','videoPanel'].filter(id=>!ui[id].hidden),[panel])
}
assert.ok(!ui.car.options.some(o=>o.value==='28'))
assert.ok(ui.driver.options.some(o=>o.textContent==='Arachnid')&&ui.driver.options.some(o=>o.textContent==='Goliath'))
for(const n of [6,7,8,9]){
 ui.map.value=n
 ui.setup.onchange({target:ui.map})
 await check()
 ui.style.value='legacy'
 ui.setup.onchange({target:ui.style})
 await check()
 assert.equal(ui.map.selectedIndex,n)
 ui.style.value='real'
 ui.setup.onchange({target:ui.style})
 await check()
 assert.equal(ui.map.selectedIndex,n)
}
ui.garageTab.click()
ui.rivals.value='0'
for(const id of [23,24,26,27,29,30,31,32,33,34]){
 ui.car.value=String(id)
 ui.driver.selectedIndex=4
 ui.setup.onchange({target:ui.car})
 await check()
 if(id===26)assert.ok(lastScene.getObjectByName('driver'))
 assert.equal(ui.eclipseSkin.hidden,id!==32)
 if(id===32){
   assert.equal(ui.skin.value,'eclipse')
   const moon=lastScene.getObjectByName('moon-eclipse')
   assert.ok(moon)
   const tyres=[]
   lastScene.traverse(o=>{if(o.name==='eclipse-tread')tyres.push(o.parent)})
   assert.equal(tyres.length,4)
   for(const tyre of tyres){
     assert.equal(tyre.getObjectByName('eclipse-tread').count,96)
     assert.equal(tyre.userData.radius,tyre.parent.position.y)
   }
   const front=tyres.filter(w=>w.parent.position.z<0)
   assert.equal(front.length,2)
   const lens=12/(12+front[0].parent.position.z)
   const headSize=new THREE.Box3().setFromBufferAttribute(moon.geometry.attributes.position).getSize(new THREE.Vector3())
   const spacing=Math.abs(front[0].parent.position.x-front[1].parent.position.x)
   assert.ok(Math.abs(spacing*lens/headSize.x-119/167)<.025)
   assert.ok(Math.abs(2*front[0].userData.radius*lens/headSize.y-72/159)<.025)
   const shader={...THREE.ShaderLib.standard}
   moon.material.onBeforeCompile(shader)
   assert.match(shader.fragmentShader,/totalEmissiveRadiance \+= portrait/)
   const coords=moon.geometry.attributes.moonCoords
   for(const eye of [56/206,130/206]){
     let closest=1
     for(let i=0;i<coords.count;i++)if(coords.getZ(i)>.105){
       closest=Math.min(closest,Math.hypot(coords.getX(i)-eye,coords.getY(i)-(1-65/252)))
     }
     assert.ok(closest<.02)
   }
   ui.grid.value='match'
   ui.rivals.value='5'
   ui.setup.onchange({target:ui.grid})
   await check()
   const heads=[],matchedTyres=[]
   lastScene.traverse(o=>{
     if(o.name==='moon-eclipse')heads.push(o)
     if(o.name==='eclipse-tread')matchedTyres.push(o)
   })
   assert.equal(matchedTyres.length,24)
   assert.deepEqual(heads.map(o=>o.material.color.getHexString()),
     ['ffffff','ef2538','21cd54','ffce17','a040ff','258aff'])
   for(const head of heads){
     if(heads.indexOf(head)<4)assert.ok(head.geometry===moon.geometry,'head '+heads.indexOf(head))
     assert.equal(head.material.emissiveMap,moon.material.emissiveMap)
     assert.equal(head.material.map,moon.material.map)
   }
   ui.grid.value='mixed'
   ui.rivals.value='1'
   ui.setup.onchange({target:ui.grid})
   await check()
   const mixed=[]
   lastScene.traverse(o=>{if(o.name==='moon-eclipse')mixed.push(o)})
   assert.equal(mixed.length,1)
   assert.equal(mixed[0].material.color.getHexString(),'ffffff')
   ui.rivals.value='0'
   ui.skin.value='stock'
   ui.setup.onchange({target:ui.skin})
   await check()
   assert.ok(!lastScene.getObjectByName('moon-eclipse'))
 }
 assert.ok(ui.selection.textContent&&!ui.selection.textContent.includes('undefined'))
}
assert.ok(labels.has('Ambulance')&&labels.has('POLICE'))
ui.search.value='LCT'
ui.search.onchange()
await check()
assert.equal(ui.car.value,'19')
ui.variant.value='trailer'
ui.setup.onchange({target:ui.variant})
await check()
ui.favorite.onclick()
ui.preview.onclick()
frame(performance.now())
ui.preview.onclick()
ui.mapName.value='Lintasan Uji'
ui.mapBase.value='7'
ui.mapInherit.checked=false
ui.mapKind.value='dinosaur'
ui.mapDistance.value='30'
ui.mapOffset.value='0'
ui.mapYaw.value='0'
ui.mapScale.value='1'
ui.mapColor.value='#71a53c'
ui.mapPutItem.onclick()
ui.mapKind.value='library-cones'
ui.mapDistance.value='40'
ui.mapOffset.value='11'
ui.mapElevation.value='1'
ui.mapPutItem.onclick()
ui.mapSave.onclick()
await check()
const custom=ui.map.value
assert.match(custom,/^custom-/)
assert.ok(lastScene.getObjectByName('hazard-dinosaur'))
assert.ok(lastScene.getObjectByName('library-cones'))
ui.style.value='legacy'
ui.setup.onchange({target:ui.style})
await check()
assert.equal(ui.map.value,custom)
assert.ok(lastScene.getObjectByName('hazard-dinosaur'))
ui.mapName.value='Lintasan Uji Revisi'
ui.mapUpdate.onclick()
await check()
assert.equal(ui.map.options[ui.map.selectedIndex].textContent,'Lintasan Uji Revisi · Kustom')
const makeUrl=URL.createObjectURL
let exported
URL.createObjectURL=blob=>{exported=blob;return makeUrl(blob)}
ui.mapExport.onclick()
URL.createObjectURL=makeUrl
const file=await exported.text()
assert.equal(JSON.parse(file).items.length,2)
assert.equal(JSON.parse(file).items[1].elevation,1)
ui.mapImport.files=[{size:file.length,text:async()=>file}]
await ui.mapImport.onchange()
await check()
assert.notEqual(ui.map.value,custom)
ui.mapDelete.onclick()
await check()
assert.equal(ui.map.value,'7')
assert.equal(ui.map.options.length,11)
assert.ok(ui.mapDelete.disabled)
console.log('UI startup, thumbnails, 4 round trips and custom map round trip OK',draws)

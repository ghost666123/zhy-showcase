import * as T from './assets/three.js'
import {createCloud} from './particles.js'

const $=id=>document.getElementById(id)
const saved=typeof readPortfolio==='function' ? await readPortfolio(content).catch(()=>null) : null
const {profile,projects,notes}=saved || content
const safeLink=value=>/^https?:\/\//i.test(value)
const total=projects.length
const mod=n=>total?(n%total+total)%total:0
const number=n=>String(n).padStart(2,'0')
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const mix=T.MathUtils.lerp
const clamp=n=>Math.max(0,Math.min(1,n))
let page='works', target=0, selected=0, hover=-1, gallery
let photos=[], photoIndex=0
const demoViewer=$('demo-viewer')
const demoFrame=demoViewer.querySelector('iframe')
let demoTrigger
$('demo-back').onclick=()=>demoViewer.close()
demoViewer.addEventListener('close',()=>{
  demoFrame.removeAttribute('src')
  demoFrame.removeAttribute('srcdoc')
  demoTrigger?.focus({preventScroll:true})
})
addEventListener('message',event=>{
  if(!demoViewer.open || event.source!==demoFrame.contentWindow ||
     event.data!=='zhy:contact-author' || projects[selected]?.id!=='shared-tasks') return
  demoTrigger=null
  demoViewer.close()
  show('contact')
})
let light=false
try{light=localStorage.vortexTheme==='light'}catch{}
function theme(){
  document.documentElement.classList.toggle('light',light)
  $('theme').setAttribute('aria-pressed',String(light))
}
theme()
$('theme').onclick=()=>{
  light=!light
  theme()
  try{localStorage.vortexTheme=light?'light':'dark'}catch{}
}
document.title=profile.name+' · 作品集'
$('brand').querySelector('strong').textContent=profile.name
$('empty').querySelector('h1').textContent=profile.name
$('personal-intro').querySelector('strong').textContent=[profile.name,profile.tagline].filter(Boolean).join(' · ')
$('personal-intro').querySelector('p').textContent=profile.bio
$('personal-intro').querySelector('small').textContent=[profile.tags,profile.demo?'概念作品集 / 演示项目':''].filter(Boolean).join(' · ')
const contactLinks=[
  [profile.email?.endsWith('@qq.com')?'QQ 邮箱':'邮箱', profile.email],
  ['Gmail', profile.gmail],
  ['GitHub', profile.github],
  [profile.socialName || '个人主页', profile.socialUrl]
]
for(const [name,value] of contactLinks){
  if(!value) continue
  const button=element('button','')
  button.type='button'
  const action=element('span','Copy')
  action.className='copy-action'
  action.setAttribute('aria-live','polite')
  button.append(element('span',name),element('strong',value.replace(/^https?:\/\//i,'')),action)
  let reset
  button.onclick=async ()=>{
    clearTimeout(reset)
    try{
      await copyContact(value)
      action.textContent='已复制'
    }catch{
      action.textContent='复制失败'
    }
    reset=setTimeout(()=>{action.textContent='Copy'},2200)
  }
  $('links').append(button)
}
async function copyContact(value){
  try{
    await navigator.clipboard.writeText(value)
  }catch{
    const previous=document.activeElement
    const field=document.createElement('textarea')
    field.value=value
    field.readOnly=true
    field.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none'
    document.body.append(field)
    try{
      field.select()
      if(!document.execCommand('copy')) throw new Error('Clipboard unavailable')
    }finally{
      field.remove()
      previous?.focus({preventScroll:true})
    }
  }
}
if(!$('links').children.length) $('links').textContent='联系方式暂未公开'
if(!notes.length) $('entries').textContent='还没有发布随笔。'
for(const note of notes){
  const entry=element('details','')
  const heading=element('summary','')
  heading.append(element('small',note.date),element('strong',note.name))
  entry.append(heading,element('p',note.body))
  $('entries').append(entry)
}
if(!total) $('list').textContent='作品整理中。'
$('meter').style.setProperty('--count',Math.max(1,total))

function element(tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  return el
}
projects.forEach((p,i)=>{
  const tick=element('button','')
  tick.setAttribute('aria-label',p.name)
  tick.onclick=()=>go(i)
  $('meter').append(tick)
  const row=element('button','')
  row.className='row'
  const thumb=new Image()
  thumb.src=p.image
  thumb.alt=''
  const titles=element('div','')
  titles.className='row-titles'
  titles.append(element('strong',p.coverTitle || p.name))
  if(p.coverTitle) titles.append(element('small',p.name))
  row.append(element('span',number(i+1)),thumb,titles,element('span',p.role),element('span',p.year))
  row.onclick=()=>openProject(i)
  $('list').append(row)
})
function fit(){
  const title=$('title')
  title.style.fontSize=''
  const max=innerWidth*(innerWidth<=760?.89:.75)
  if(title.offsetWidth>max) title.style.fontSize=parseFloat(getComputedStyle(title).fontSize)*max/title.offsetWidth+'px'
}
function caption(){
  if(!total) return
  const p=projects[mod(target)]
  $('counter').textContent=number(mod(target)+1)+' / '+number(total)
  $('role').textContent=p.coverTitle?p.name:p.role
  $('year').textContent=p.year
  $('title').textContent=p.coverTitle || p.name
  $('fallback').firstElementChild.src=p.image
  Array.from($('meter').children).forEach((b,i)=>b.setAttribute('aria-current',String(i===mod(target))))
  fit()
  if(!reduced) $('caption').animate([{opacity:0,transform:'translateY(20px)'},{opacity:1,transform:'none'}],{duration:380,easing:'ease-out'})
}
function go(i){
  target=total>1?i:0
  caption()
  setHover(-1)
}
function setHover(i){
  hover=i
  $('tip').hidden=i<0
  $('scene').style.cursor=i<0?'':'pointer'
}
function show(next,focus=true){
  page=next
  setHover(-1)
  const home=page==='works'
  $('panel').hidden=home
  $('panel').scrollTop=0
  for(const id of ['detail','about','contact','index']) $(id).hidden=id!==page
  $('caption').hidden=!home || !total
  $('empty').hidden=!home || !!total
  for(const id of ['meter','hint']) $(id).hidden=!home || total<2
  $('fallback').hidden=!!gallery || !home || !total
  for(const b of document.querySelectorAll('nav button')) b.setAttribute('aria-current',String(b.dataset.page===page))
  if(home) fit()
  if(focus) $(home?'title':'close').focus({preventScroll:true})
}
function openProject(i){
  if(!total) return
  selected=mod(i)
  const p=projects[selected]
  const meta=element('dl','')
  for(const [key,value] of [['展示渠道',p.channels],['年份',p.year],['工具',p.tools]]){
    if(value) meta.append(element('dt',key),element('dd',value))
  }
  const label=element('small',[p.role,profile.demo?'概念项目':''].filter(Boolean).join(' · '))
  $('copy').replaceChildren(label,element('h3',p.name),element('strong',p.title),element('p',p.description))
  if(meta.children.length) $('copy').append(meta)
  if(p.demoFile && /^(?:data:text\/html;base64,[A-Za-z0-9+/=]+$|assets\/[\w-]+\.html$)/.test(p.demoFile)){
    const launch=element('button',p.demoLabel || '直接体验')
    launch.type='button'
    launch.className='demo-launch'
    launch.onclick=()=>{
      demoTrigger=launch
      $('demo-title').textContent=p.name
      demoFrame.title=p.name
      demoViewer.showModal()
      if(p.demoFile.startsWith('data:')){
        const bytes=Uint8Array.from(atob(p.demoFile.split(',')[1]), char=>char.charCodeAt(0))
        demoFrame.srcdoc=new TextDecoder().decode(bytes)
      }else{
        demoFrame.src=p.demoFile
      }
      $('demo-back').focus()
    }
    $('copy').append(launch)
  }
  if(p.credit) $('copy').append(element('small',p.credit))
  $('prev').parentElement.hidden=total<2
  if(safeLink(p.url)){
    const link=element('a','访问项目')
    link.href=p.url
    $('copy').append(link)
  }
  photos=[{image:p.image,caption:p.imageCaption},...(p.images || [])]
  $('media').classList.toggle('in-transition',!!gallery)
  $('photo-controls').hidden=photos.length<2
  showPhoto(0)
  show('detail')
}
function showPhoto(index){
  photoIndex=Math.max(0,Math.min(index,photos.length-1))
  const photo=photos[photoIndex]
  const img=$('media').firstElementChild
  img.src=photo.image
  img.alt=projects[selected].name+' · 图片 '+(photoIndex+1)
  $('photo-count').textContent=(photoIndex+1)+' / '+photos.length
  $('photo-caption').textContent=photo.caption || ''
  $('photo-caption').hidden=!photo.caption
  $('photo-prev').disabled=photoIndex===0
  $('photo-next').disabled=photoIndex===photos.length-1
  if(photoIndex>0) $('media').classList.remove('in-transition')
}
$('photo-prev').onclick=()=>showPhoto(photoIndex-1)
$('photo-next').onclick=()=>showPhoto(photoIndex+1)
let swipe
$('media').onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0 || photos.length<2) return
  swipe={id:e.pointerId,x:e.clientX,y:e.clientY}
  $('media').setPointerCapture(e.pointerId)
}
$('media').onpointercancel=() => { swipe=null }
$('media').onpointerup=e=>{
  if(swipe?.id!==e.pointerId) return
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y
  swipe=null
  if(Math.abs(dx)>32 && Math.abs(dx)>Math.abs(dy)*1.2) showPhoto(photoIndex-Math.sign(dx))
}
$('prev').onclick=()=>openProject(selected-1)
$('next').onclick=()=>openProject(selected+1)
$('title').onclick=$('fallback').onclick=()=>openProject(target)
$('brand').onclick=()=>{go(0);show('works')}
$('talk').onclick=()=>show('contact')
$('close').onclick=()=>show('works')
for(const b of document.querySelectorAll('nav button')) b.onclick=()=>show(b.dataset.page)
addEventListener('keydown',e=>{
  if(demoViewer.open) return
  if(e.key==='Escape') show('works')
  const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key]
  if(!step || !['works','detail'].includes(page)) return
  if(page==='detail' && ['ArrowDown','ArrowUp'].includes(e.key)) return
  e.preventDefault()
  if(page==='detail') showPhoto(photoIndex+step)
  else go(target+step)
})
let wheel=0,lastWheel=0,lastInput=0
addEventListener('wheel',e=>{
  if(page!=='works'||e.ctrlKey)return
  const now=performance.now()
  if(now-lastInput>160 || wheel*e.deltaY<0) wheel=0
  lastInput=now
  wheel+=e.deltaY*(e.deltaMode?32:1)
  if(Math.abs(wheel)>=38 && now-lastWheel>95){
    go(target+Math.sign(wheel))
    lastWheel=now
    wheel=0
  }
},{passive:true})
let down
const pointer=new T.Vector2()
addEventListener('pointermove',e=>{
  pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  if(!reduced) gallery?.move?.(e.clientX/innerWidth,1-e.clientY/innerHeight)
  if(page!=='works'||e.target!==$('scene')||e.pointerType==='touch') return setHover(-1)
  setHover(gallery?.pick()??-1)
  $('tip').style.left=Math.min(innerWidth-105,e.clientX+16)+'px'
  $('tip').style.top=Math.min(innerHeight-50,e.clientY+16)+'px'
})
$('stage').onpointerdown=e=>{
  if(page==='works' && !e.target.closest('#meter,#title')) down=[e.clientX,e.clientY]
}
addEventListener('pointercancel',()=>down=null)
addEventListener('pointerup',e=>{
  if(!down)return
  const dx=down[0]-e.clientX,dy=down[1]-e.clientY
  down=null
  const distance=Math.abs(dx)>Math.abs(dy)?dx:dy
  if(Math.abs(distance)>35) go(target+Math.sign(distance))
  else if(e.target===$('scene')){
    pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
    const i=gallery?.pick()
    if(i>=0) openProject(i)
  }
})
function init(){
  const renderer=new T.WebGLRenderer({canvas:$('scene'),alpha:true,antialias:true})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(45,1,.1,20000)
  const ray=new T.Raycaster()
  const cloud=createCloud(renderer,scene,profile.mark)
  const loader=new T.TextureLoader()
  const cards=projects.map((p,i)=>{
    const map=loader.load(p.image)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const material=new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,depthWrite:false})
    const shine={value:0}
    material.onBeforeCompile=shader=>{
      shader.uniforms.shine=shine
      shader.fragmentShader='uniform float shine;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float streak=vMapUv.x+.25*vMapUv.y-1.5*shine;
         diffuseColor.rgb+=.12*sin(3.14159*shine)*exp(-streak*streak*42.);`
      )
    }
    const geometry=new T.PlaneGeometry(1,1,32,1)
    const card=new T.Mesh(geometry,material)
    card.userData={i,lift:0,open:0,shine}
    scene.add(card)
    return card
  })
  function pick(){
    ray.setFromCamera(pointer,camera)
    const hits=ray.intersectObjects(cards.filter(c=>c.visible && c.material.opacity>.25))
    hits.sort((a,b)=>b.object.renderOrder-a.object.renderOrder)
    return hits[0]?.object.userData.i??-1
  }
  let w,h,tall
  function resize(){
    w=innerWidth
    h=innerHeight
    tall=w/h<=1 || w<=760
    camera.aspect=w/h
    camera.position.z=h/(2*Math.tan(Math.PI/8))
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
    renderer.setSize(w,h)
    fit()
  }
  resize()
  addEventListener('resize',resize)
  // Screen-space anchors describe one inward turn. Interpolate depth, yaw and roll continuously.
  const wide=[[-.35,.68,.78,1,.3],[.283,.425,.381,.44,-.065],[.532,.233,.216,.05,-.14],[.76,.261,.174,-.55,-.16],[.833,.499,.149,-.75,.09],[.749,.666,.137,-.37,.23],[.604,.65,.109,.28,.08],[.538,.53,.079,.6,-.08],[.576,.426,.057,.22,-.12],[.645,.42,.036,-.2,0],[.655,.49,.015,0,0]]
  const narrow=[[-.6,.62,1,1,0],[.403,.508,.64,.36,-.07],[.30,.264,.383,.3,-.18],[.685,.204,.29,-.52,-.19],[.812,.332,.22,-.62,.11],[.787,.577,.214,-.45,.16],[.546,.682,.193,.18,.1],[.318,.665,.155,.5,0],[.36,.5,.1,.25,0],[.51,.44,.06,0,0],[.55,.42,.02,0,0]]
  let time=0,prev=performance.now(),disp=reduced || total<3?0:-4,mark=0,fade=1,warp=0
  const look=new T.Vector2(),center=new T.Vector2(),accent=new T.Color(projects[0]?.color || '#aa88ff')
  function frame(now){
    const dt=Math.min(.08,(now-prev)/1000)
    prev=now
    if(demoViewer.open){
      requestAnimationFrame(frame)
      return
    }
    if(!reduced) time+=dt
    const ease=rate=>reduced?1:1-Math.exp(-rate*dt)
    const old=disp
    disp=total<2?0:mix(disp,target,ease(7))
    warp=mix(warp,clamp(Math.abs(disp-old)/Math.max(.001,dt)*.13),ease(6))
    const about=page==='about',home=page==='works',detail=page==='detail'
    mark=mix(mark,+about,ease(5))
    fade=mix(fade,home||about?1:.055,ease(7))
    if(!reduced) look.lerp(pointer,ease(4))
    const logoCenterX=tall?.5:.68
    const aspect=w/h
    // Fit the widest logo stamp with room for pointer parallax near the right edge.
    const logoRadius=Math.min(tall?.55*aspect:.46,(1-logoCenterX-.045)*aspect/1.56)
    center.set(mix(tall?.60:.643,logoCenterX,mark)+look.x*.012,mix(tall?.586:.51,tall?.69:.52,mark)+look.y*.018)
    if(total) accent.lerp(new T.Color(projects[detail?selected:mod(target)].color),ease(4))
    cloud.update({dt,time,spin:disp*.43,warp,intro:reduced?1:clamp(time*1.5),aspect,center,
      radius:mix(tall?.415*aspect:.288,logoRadius,mark),mark,fade,accent,light:+light,dpr:renderer.getPixelRatio()})
    const path=tall?narrow:wide
    const rect=detail?$('media').getBoundingClientRect():null
    // Keep both integer slots visible with two projects. Recycle midway
    // between slots, where the outgoing and incoming cards are invisible.
    const wrap=total-.5
    for(const card of cards){
      const data=card.userData
      let slot=mod(data.i-disp)
      if(slot>=wrap && total>1) slot-=total
      const active=detail && data.i===selected
      if(active) data.rect=rect
      data.open=mix(data.open,+active,ease(8))
      data.lift=mix(data.lift,+(hover===data.i && home),ease(10))
      data.shine.value=data.lift
      const open=data.open
      const visible=clamp((slot+.5)*2)*clamp((wrap-slot)*2)*clamp(9-slot)
      const backgroundAlpha=about?1-mark:clamp((fade-.055)/.945)
      const useCover=active && photoIndex===0 && open<.985
      if(active) $('media').classList.toggle('in-transition',useCover)
      const alpha=active && !useCover ? 0 : mix(visible*backgroundAlpha,1,open)
      card.visible=alpha>.005
      if(!card.visible) continue
      const k=Math.min(9,Math.floor(slot+1))
      const at=n=>mix(path[k][n],path[k+1][n],clamp(slot+1-k))
      let x=(at(0)-.5)*w+look.x*12
      let y=(.5-at(1))*h+look.y*10
      let width=Math.min(at(2)*w,at(2)*h*1.92)*(1+.045*data.lift)
      const image=card.material.map.image
      const ratio=image?image.width/image.height:1.6
      width=Math.min(width,ratio*h*(tall?.32:.47)/(1+.65*Math.max(slot,0)))
      if(data.rect){
        x=mix(x,data.rect.left+data.rect.width/2-w/2,open)
        y=mix(y,h/2-data.rect.top-data.rect.height/2,open)
        width=mix(width,Math.min(data.rect.width,data.rect.height*ratio),open)
      }
      const depth=1+Math.max(0,slot)*.24*(1-open)
      card.position.set(x*depth,y*depth,camera.position.z*(1-depth))
      card.scale.set(width*depth,width*depth/ratio,width*depth)
      card.rotation.set(.03*(1-open),at(3)*(1-open)*(1-data.lift*.22),at(4)*(1-open)+Math.sin(open*Math.PI)*.05)
      const vertices=card.geometry.attributes.position
      for(let j=0;j<vertices.count;j++) vertices.setZ(j,vertices.getX(j)**2*(.36+warp*.3)*(1-open))
      vertices.needsUpdate=true
      card.material.opacity=alpha
      card.material.color.setScalar(mix(1/(1+.17*Math.max(slot,0)),1,open)+data.lift*.18)
      card.renderOrder=active?100:20-slot
    }
    renderer.render(scene,camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  return {pick,move:cloud.move}
}
await document.fonts.load('800 60px Anybody')
try{gallery=init()}catch(error){console.warn('静态画廊',error)}
show('works',false)
$('hint').querySelector('span').textContent=matchMedia('(pointer:coarse)').matches?'滑动浏览':'滚动浏览'
caption()
addEventListener('resize',fit)

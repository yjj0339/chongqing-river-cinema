/* 山城放映室 — small, dependency-free player UI. HLS.js is loaded only for adaptive playback. */
'use strict'
;(() => {
const PATH = {
  movie:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M3 9h18 M7 4l3 5 M14 4l3 5 M11 13l4 2-4 2Z',
  grid:'M4 3.5h5A1.5 1.5 0 0 1 10.5 5v4A1.5 1.5 0 0 1 9 10.5H5A1.5 1.5 0 0 1 3.5 9V5A1.5 1.5 0 0 1 5 3.5Zm11 0h4A1.5 1.5 0 0 1 20.5 5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 13.5 9V5A1.5 1.5 0 0 1 15 3.5Zm0 10h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5Zm-10 0h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19v-4A1.5 1.5 0 0 1 5 13.5Z',
  share:'M13 5 20 11l-7 6v-4c-5.1 0-7.3 1.4-10 5 1-7.4 4.3-9.6 10-9.6Z',
  info:'M21.4 12A9.4 9.4 0 1 1 2.6 12a9.4 9.4 0 0 1 18.8 0ZM11 11h1v5h1m-1-8.7v.3',
  back:'m14.5 5.5-6.3 6.5 6.3 6.5',next:'m9.5 5.5 6.3 6.5-6.3 6.5',down:'m5 9 7 7 7-7',upRight:'M6 18 18 6M7 6h11v11',
  play:'M6 4.6Q6 2.8 7.7 3.7L21 11.1Q22.7 12 21 13L7.7 20.4Q6 21.3 6 19.4Z',
  pause:'M5 4h5v16H5zM14 4h5v16h-5z',skip:'M4 4.6q0-1.4 1.4-.6l11 7q1.4 1 0 2l-11 7Q4 21 4 19.4ZM18 4h2.5v16H18z',
  full:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',shrink:'M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5',
  caption:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 11h3m3 0h6M6 15h7m3 0h2',
  search:'M17.8 10.6A7.2 7.2 0 1 1 3.4 10.6a7.2 7.2 0 0 1 14.4 0Zm-2 5.2 5.4 5.4', x:'m6 6 12 12M18 6 6 18'
}
class Icon extends HTMLElement {
  static get observedAttributes(){return ['name']}
  attributeChangedCallback(){
    const name=this.getAttribute('name')
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
    const fill=['skip','pause','play'].includes(name)
    icon.setAttribute('viewBox','0 0 24 24')
    icon.setAttribute('fill',fill?'currentColor':'none')
    icon.setAttribute('stroke',fill?'none':'currentColor')
    icon.setAttribute('stroke-width','1.75')
    icon.setAttribute('stroke-linecap','round')
    icon.setAttribute('stroke-linejoin','round')
    const p=document.createElementNS(icon.namespaceURI,'path')
    p.setAttribute('d',PATH[name]||'')
    icon.append(p)
    this.setAttribute('aria-hidden','true')
    this.replaceChildren(icon)
  }
}
customElements.define('cq-icon',Icon)

const $=id=>document.getElementById(id)
const all=selector=>[...document.querySelectorAll(selector)]
const {shots,frames,fps}=window.RIVER_FILM
const pad=n=>String(n).padStart(2,'0')
const each=f=>Math.max(0,Math.min(frames-1,Math.floor(f)))
const format=f=>pad(Math.floor(f/fps/60))+':'+pad(Math.floor(f/fps)%60)
const video=$('video'), shell=$('player'), rail=$('list'), seek=$('seek')
const time=$('time').firstElementChild
const groups=(field)=>Array.from(new Set(shots.map(x=>x[field]))).map(s=>shots.filter(x=>x[field]===s))
const sources={takes:shots.map(x=>[x]),sites:groups('scene'),parts:groups('part')}
const bySite=id=>sources.sites.find(rows=>rows[0].scene===id)
const thumb=x=>'stills/'+pad(x.no)+'.jpg'
const pickCover={1:1,2:58,3:50,8:10,9:56,11:13,12:17,13:20,14:24,23:42,24:45,25:48,26:33,29:38}
const groupCover=(group,kind)=>kind==='sites'?shots[(pickCover[group[0].scene]||group[0].no)-1]:group[0]
const qualityNames={auto:'自动',2160:'4K',1080:'1080p',720:'720p',480:'480p'}
const supported=[2160,1080,720,480]
const smallScreen=matchMedia('(max-width: 920px), (pointer: coarse)')
let scrubbing=false
function autoCap(h){
  if(!h||!h.levels.length)return
  const max=navigator.connection?.saveData?720:(smallScreen.matches&&!document.fullscreenElement?1080:2160)
  h.autoLevelCapping=chosen==='auto'?h.levels.reduce((p,l,i)=>l.height<=max?i:p,0):-1
}
let mode='takes', selectedCategory='全部', clip=-1, last=-1, hasCC=false, barClock, quietUntil=0, updateID=0, messageClock, noticeClock
let state='idle', source='none', media=null, wantPlay=false, pending=null, chosen='auto', rate=1, startFrame=0, generation=0
const $el=(tag,cl,parent,text)=>{
  const el=document.createElement(tag)
  if(cl)el.className=cl
  if(text!=null)el.textContent=text
  if(parent)parent.append(el)
  return el
}
const on=(id,fn)=>$(id).addEventListener('click',fn)
const iconName=(id,name)=>$(id).querySelector('cq-icon').setAttribute('name',name)
const compact=t=>t.toLowerCase().normalize('NFKC').replace(/[\s·，、（）]/g,'')
const frame=()=>pending==null ? each(video.currentTime*fps+.00012) : pending
function say(msg){
  clearTimeout(noticeClock)
  $('toast').textContent=msg
  $('toast').hidden=false
  noticeClock=setTimeout(()=>$('toast').hidden=true,2300)
}
function image(parent,shot,when){
  const wrap=$el('div','thumb',parent),img=$el('img','',wrap)
  img.alt='';img.loading='lazy';img.decoding='async';img.width=448;img.height=252
  img.src=thumb(shot)
  $el('time','',wrap,format(when))
  return wrap
}
function present(group,kind){
  if(kind==='sites')return group[0].place
  if(kind==='parts')return group[0].chapter
  return group[0].title
}
function details(group,kind){
  const start=group[0]
  return kind==='sites'?start.category+' · '+group.length+' 镜':kind==='parts'?group.length+' 镜 · '+format(group.at(-1).end-start.start):start.light+' · '+start.chapter
}
function contains(group,query){
  return !query||group.some(q=>compact([q.place,q.title,q.chapter,q.category,q.light,pad(q.no)].join(' ')).includes(query))
}
function showList(){
  const needle=compact($('query').value)
  rail.replaceChildren()
  sources[mode].forEach((group,i)=>{
    if(!contains(group,needle))return
    const first=group[0],item=$el('button','entry',rail)
    item.dataset.ids=group.map(s=>s.no-1).join(',')
    item.dataset.first=first.no
    const artwork=image(item,groupCover(group,mode),first.start)
    const pulse=$el('span','pulse',artwork)
    for(let k=0;k<3;k++)$el('i','',pulse)
    const description=$el('span','info',item)
    $el('strong','',description,present(group,mode))
    const line=$el('small','',description)
    $el('i','',line,pad(i+1))
    $el('span','',line,details(group,mode))
    item.onclick=()=>{quietUntil=Date.now()+4100;go(first.no-1)}
  })
  if(!rail.children.length)$el('p','none',rail,'没有匹配的画面，试试「江」或「桥」。')
  rail.scrollTop=0;mark(!needle);related()
}
function mark(reveal){
  for(const item of rail.querySelectorAll('button')){
    const active=item.dataset.ids.split(',').includes(String(clip))
    item.setAttribute('aria-current',String(active))
    if(active&&reveal&&Date.now()>quietUntil){
      const bounds=rail.getBoundingClientRect(),r=item.getBoundingClientRect()
      if(r.top<bounds.top||r.bottom>bounds.bottom)rail.scrollTop+=r.top-bounds.top-bounds.height*.37
    }
  }
}
function related(){
  const wrap=$('also')
  wrap.replaceChildren()
  if(clip<0||mode!=='sites'){wrap.hidden=true;return}
  const group=bySite(shots[clip].scene)
  wrap.hidden=group.length<2
  if(!wrap.hidden)for(const s of group){
    let btn=$el('button',s.no===clip+1?'selected':'',wrap,format(s.start)+'  '+s.title.split(' · ').at(-1))
    btn.onclick=()=>go(s.no-1)
  }
}
function listMode(p){
  mode=p
  all('[data-list]').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.list===mode)))
  quietUntil=0;showList()
}
function view(id){
  const gallery=id==='atlas'
  $('atlas').hidden=!gallery;$('show').hidden=gallery
  for(const b of all('[data-view]')){
    if(b.dataset.view===id)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  }
  if(gallery){if(wantPlay||!video.paused)pause();galleryView()}else mark(true)
  window.scrollTo({top:0,behavior:'instant'})
}
function galleryView(){
  const list=$('gallery'),needle=compact($('filter').value)
  list.replaceChildren()
  for(const group of sources.sites){
    const first=group[0]
    if(selectedCategory!=='全部'&&first.category!==selectedCategory||!contains(group,needle))continue
    const item=$el('button','landmark',list)
    const pic=image(item,groupCover(group,'sites'),first.start)
    $el('span','tag',pic,first.category)
    $el('strong','',item,first.place)
    $el('small','',item,group.length+' 个镜头　·　'+first.chapter)
    item.onclick=()=>{view('show');$('query').value='';listMode('sites');go(first.no-1)}
  }
  $('resultCount').textContent=list.children.length+' 处'
  if(!list.children.length)$el('p','none',list,'没有找到匹配的地标')
}
function refresh(){
  const f=frame()
  if(f===last)return
  last=f
  if(!scrubbing){seek.value=f;time.textContent=format(f)}
  seek.setAttribute('aria-valuetext',format(scrubbing?Number(seek.value):f))
  const pos=(100*(scrubbing?Number(seek.value):f)/(frames-1))+'%'
  $('head').style.left=pos;$('watched').style.width=pos
  let index=shots.findIndex(s=>s.end>f)
  if(index===clip||index<0)return
  clip=index
  const q=shots[index]
  $('title').textContent=q.title
  $('captions').textContent=q.title
  $('light').textContent=q.light+' · '+q.chapter
  $('takeNo').textContent=pad(q.no)+' / 59'
  $('prev').disabled=index===0
  $('next').disabled=index===shots.length-1
  $('skip').disabled=$('next').disabled
  mark(true);related()
}
function progress(){
  if(!video.buffered.length)return
  let val=video.currentTime
  for(let i=0;i<video.buffered.length;i++)if(video.buffered.start(i)<=val+.1&&video.buffered.end(i)>val)val=video.buffered.end(i)
  $('buf').style.width=Math.min(100,val*fps*100/frames)+'%'
}
function visible(){
  shell.classList.remove('hidebar');clearTimeout(barClock)
  if(!video.paused&&$('options').hidden)barClock=setTimeout(()=>{if(!scrubbing&&!video.paused&&$('options').hidden)shell.classList.add('hidebar')},2600)
}
function busy(flag){
  clearTimeout(messageClock)
  if(!flag){$('busy').hidden=true;shell.classList.remove('buffer')}
  else messageClock=setTimeout(()=>{if(state!=='error'&&wantPlay){$('busy').hidden=false;shell.classList.add('buffer')}},430)
}
function tick(){
  refresh()
  if(!video.paused)updateID=requestAnimationFrame(tick)
}
function playback(){
  shell.classList.toggle('run',!video.paused)
  document.body.classList.toggle('is-playing',!video.paused)
  iconName('play',video.paused?'play':'pause')
  $('play').setAttribute('aria-label',video.paused?'播放':'暂停')
  cancelAnimationFrame(updateID);tick();visible()
}
function pause(){wantPlay=false;video.pause();busy(false);playback()}
function playNow(){
  if(!wantPlay)return
  video.muted=true
  video.playbackRate=rate
  video.play().catch(e=>{
    if(e.name==='AbortError')return
    if(e.name==='NotAllowedError'){pause();say('请点一下画面开始播放');return}
    if(e.name==='NotSupportedError'&&source!=='mp4')fallback()
  })
}
function seekTo(f,play=true){
  pending=each(f)
  wantPlay=play
  refresh()
  if(state==='idle'||state==='error'){connect();return}
  if(video.readyState>0){
    const t=(pending+.009)/fps
    pending=null
    if(!play&&!video.paused)video.pause()
    video.currentTime=t
  }
  if(wantPlay)playNow()
  visible()
}
function go(i){
  const idx=Math.max(0,Math.min(shots.length-1,i))
  showOptions(false)
  seekTo(shots[idx].start,true)
  const b=shell.getBoundingClientRect()
  if((b.top<0||b.bottom>innerHeight)&&!document.fullscreenElement) shell.scrollIntoView({block:'center',behavior:'instant'})
}
function toggle(){
  if(state==='idle'||state==='error'){seekTo(startFrame,true);return}
  if(video.paused){if(video.ended||frame()===frames-1)seekTo(0,true);else{wantPlay=true;playNow()}}
  else pause()
}
function direct(url){
  video.src=url;video.load();playNow()
}
function fallback(){
  if(state==='error'||source==='mp4')return
  const f=frame()
  generation++
  if(media){media.destroy();media=null}
  pending=f
  source='mp4'
  chosen='720';paintOptions()
  direct('film/mobile.mp4')
}
function fail(){
  if(source!=='mp4'){fallback();return}
  pause()
  state='error';shell.classList.add('failed');$('error').hidden=false
}
function attach(){
  if(!window.Hls||!Hls.isSupported()){fallback();return}
  const id=++generation
  const h=new Hls({
    capLevelToPlayerSize:false,autoStartLoad:false,startLevel:-1,maxBufferLength:17,maxMaxBufferLength:29,
    maxBufferSize:33*1024*1024,backBufferLength:16,lowLatencyMode:false,
    abrEwmaDefaultEstimate:matchMedia('(max-width:720px)').matches?2700000:6100000,
    enableWorker:true,testBandwidth:true,debug:false
  })
  media=h
  h.on(Hls.Events.MEDIA_ATTACHED,()=>{if(id===generation)h.loadSource('film/master.m3u8')})
  h.on(Hls.Events.MANIFEST_PARSED,()=>{
    if(id!==generation)return
    autoCap(h)
    const slot=h.levels.findIndex(row=>row.height===Number(chosen))
    if(slot>=0)h.startLevel=slot
    const t=Math.max(0,frame()/fps)
    h.startLoad(t)
    playNow()
  })
  h.on(Hls.Events.ERROR,(_event,data)=>{if(id===generation&&data.fatal)fallback()})
  h.attachMedia(video)
}
function connect(force=false){
  const current=++generation
  if(media){media.destroy();media=null}
  $('error').hidden=true;shell.classList.remove('failed')
  state='loading';busy(true)
  const native=video.canPlayType('application/vnd.apple.mpegurl')&&(!window.MediaSource||/iP(ad|hone|od)|AppleWebKit.*Version\//i.test(navigator.userAgent))
  if(force||location.protocol==='file:'){
    source='mp4';chosen='720';paintOptions();direct('film/mobile.mp4');return
  }
  if(native){
    source='native'
    direct('film/'+(chosen==='auto'?'master.m3u8':chosen+'/index.m3u8'))
    return
  }
  source='mse'
  if(window.Hls){attach();return}
  let script=document.createElement('script')
  script.src='vendor/hls.min.js'
  script.onload=()=>{if(current===generation)attach()}
  script.onerror=()=>{if(current===generation)fallback()}
  document.head.append(script)
}
function paintOptions(){
  $('tier').textContent=qualityNames[chosen]
  for(const b of all('[data-size]')){
    b.classList.toggle('selected',b.dataset.size===chosen)
    b.setAttribute('aria-pressed',String(b.dataset.size===chosen))
  }
  for(const b of all('[data-rate]')){
    b.classList.toggle('selected',Number(b.dataset.rate)===rate)
    b.setAttribute('aria-pressed',String(Number(b.dataset.rate)===rate))
  }
}
function showOptions(open){
  $('options').hidden=!open
  shell.classList.toggle('popover',open)
  $('quality').setAttribute('aria-expanded',String(open))
  visible()
}
function setQuality(key){
  chosen=key;paintOptions();showOptions(false)
  if(state==='idle')return
  if(source==='mse'&&media&&media.levels.length){
    const target=media.levels.findIndex(l=>l.height===Number(key))
    if(key!=='auto'&&target<0){chosen='auto';paintOptions();say('这台设备使用自动清晰度');return}
    autoCap(media)
    media.currentLevel=target
    if(wantPlay)playNow()
  }else{
    pending=frame()
    connect()
  }
}
function subtitles(){
  hasCC=!hasCC
  $('cc').setAttribute('aria-pressed',String(hasCC))
  $('captions').hidden=!hasCC
}
async function fullscreen(){
  showOptions(false)
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(shell.requestFullscreen)await shell.requestFullscreen()
    else if(video.webkitEnterFullscreen){if(state==='idle')toggle();else video.webkitEnterFullscreen()}
    else if(shell.webkitRequestFullscreen)shell.webkitRequestFullscreen()
    else say('请横置手机观看')
  }catch(_){if(video.webkitEnterFullscreen&&video.readyState>0)video.webkitEnterFullscreen();else say('请先播放影片')}
}
function search(open){
  $('tabs').hidden=open;$('searchBox').hidden=!open
  if(open)$('query').focus({preventScroll:true})
  else{$('query').value='';showList()}
}
const sheet=$('sheet')
function dialog(section){
  if(wantPlay||!video.paused)pause()
  $('aboutContent').hidden=section!=='about'
  $('shareContent').hidden=section!=='share'
  const label=$(section+'Content').querySelector('h2')
  sheet.setAttribute('aria-label',label.textContent)
  if(section==='share'){
    $('startHere').checked=false
    $('shareFrom').textContent='从当前镜头开始　'+format(shots[clip].start)
    $('nativeShare').hidden=typeof navigator.share!=='function'
    setURL()
  }
  if(typeof sheet.showModal==='function')sheet.showModal()
  else sheet.setAttribute('open','')
}
function setURL(){
  const u=new URL(location.href)
  u.search='';u.hash=''
  if($('startHere').checked)u.searchParams.set('shot',shots[clip].no)
  $('url').value=u.href
}
async function copy(){
  const name=$('url')
  try{await navigator.clipboard.writeText(name.value)}
  catch(_){name.focus();name.select();if(!document.execCommand('copy')){$('copy').textContent='请长按复制';return}}
  $('copy').textContent='已复制'
  setTimeout(()=>$('copy').textContent='复制',1700)
}
function init(){
  video.addEventListener('loadedmetadata',()=>{
    if(pending!=null&&video.readyState>=1){
      const t=(pending+.009)/fps
      pending=null
      if(Math.abs(t-video.currentTime)>.001)video.currentTime=t
    }
    video.playbackRate=rate
    if(wantPlay)playNow()
  })
  video.addEventListener('error',()=>{if(video.error&&state!=='idle')fail()})
  video.addEventListener('play',()=>{wantPlay=true;playback()})
  video.addEventListener('pause',playback)
  video.addEventListener('playing',()=>{state='ready';busy(false);playback()})
  video.addEventListener('ended',()=>{pause();refresh()})
  video.addEventListener('waiting',()=>busy(true))
  video.addEventListener('canplay',()=>{state='ready';busy(false)})
  video.addEventListener('seeked',()=>{busy(false);refresh()})
  video.addEventListener('timeupdate',refresh)
  video.addEventListener('progress',progress)
  on('retry',()=>{pending=frame();wantPlay=true;connect(true)})
  on('play',toggle);on('screen',e=>{
    if(!$('options').hidden){showOptions(false);return}
    if(shell.classList.contains('hidebar')&&matchMedia('(pointer:coarse)').matches){visible();return}
    toggle()
  })
  on('prev',()=>go(clip-1));on('next',()=>go(clip+1));on('skip',()=>go(clip+1))
  on('quality',()=>showOptions($('options').hidden));on('closeQ',()=>showOptions(false))
  on('cc',subtitles);on('full',fullscreen)
  document.addEventListener('fullscreenchange',()=>{visible();autoCap(media);iconName('full',document.fullscreenElement?'shrink':'full')})
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#options,#quality'))showOptions(false)})
  shell.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')visible()})
  shell.addEventListener('focusin',visible)
  for(const key of ['auto',...supported.map(String)]){
    const el=$el('button','',$('qualities'),qualityNames[key])
    $el('small','',el,({auto:'随网速调整',2160:'超高清',1080:'全高清',720:'高清',480:'流畅'})[key])
    el.dataset.size=key
    el.onclick=()=>setQuality(key)
  }
  for(const speed of [.75,1,1.25,1.5,2]){
    const el=$el('button','',$('rates'),speed+'×')
    el.dataset.rate=speed
    el.onclick=()=>{rate=speed;video.playbackRate=speed;paintOptions();showOptions(false)}
  }
  paintOptions()
  window.addEventListener('resize',()=>autoCap(media),{passive:true})
  const preview=$el('img','',$('tooltip'))
  preview.alt=''
  const hoverText=$el('span','',$('tooltip'))
  const hover=v=>{
    const out=$('tooltip'),q=shots.find(s=>s.end>v)
    if(preview.dataset.clip!==String(q.no)){
      preview.dataset.clip=String(q.no);preview.src=thumb(q)
    }
    hoverText.textContent=format(v)+' · '+q.title
    out.hidden=false
    const clamp=Math.min(48,(out.offsetWidth/2+4)/Math.max(1,seek.clientWidth)*100)
    out.style.left=Math.min(100-clamp,Math.max(clamp,v/(frames-1)*100))+'%'
  }
  const endPreview=()=>{scrubbing=false;$('tooltip').hidden=true;last=-1;visible()}
  seek.oninput=()=>{
    scrubbing=true
    const f=each(Number(seek.value))
    time.textContent=format(f)
    const pos=(100*f/(frames-1))+'%'
    $('head').style.left=pos;$('watched').style.width=pos
    hover(f);visible()
  }
  seek.onchange=()=>{
    const f=Number(seek.value)
    endPreview()
    seekTo(f,state==='idle'||!video.paused)
  }
  seek.onpointercancel=()=>{endPreview();refresh()}
  seek.onblur=()=>{endPreview();refresh()}
  seek.onpointerleave=()=>{if(!scrubbing)$('tooltip').hidden=true}
  seek.onpointermove=e=>{const rect=seek.getBoundingClientRect();hover(each((e.clientX-rect.left)/rect.width*frames))}
  for(const b of all('[data-list]'))b.onclick=()=>listMode(b.dataset.list)
  for(const b of all('[data-view]'))b.onclick=()=>view(b.dataset.view)
  for(const event of ['touchmove','wheel'])rail.addEventListener(event,()=>quietUntil=Date.now()+5900,{passive:true})
  on('find',()=>search(true));on('cancel',()=>search(false))
  $('query').oninput=showList
  $('query').onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){rail.querySelector('button')?.click();$('query').blur()}
    if(e.key==='Escape')search(false)
  }
  $('filter').oninput=galleryView
  const tags=['全部',...new Set(shots.map(s=>s.category))]
  for(const tag of tags){
    const b=$el('button','',$('filters'),tag)
    b.setAttribute('aria-pressed',String(tag===selectedCategory))
    b.onclick=()=>{
      selectedCategory=tag
      for(const other of $('filters').children)other.setAttribute('aria-pressed',String(b===other))
      galleryView()
    }
  }
  sources.parts.forEach((items,i)=>{
    let x=items[0]
    if(i>0)$el('i','',$('ticks')).style.left=x.start*100/frames+'%'
    let card=$el('button','chapter',$('strip'))
    image(card,items[Math.floor((items.length-1)*.45)],x.start)
    $el('b','',card,pad(i+1));$el('span','name',card,x.chapter)
    card.onclick=()=>{window.scrollTo({top:0,behavior:'instant'});go(x.no-1)}
  })
  for(const step of [-1,1])on(step===1?'scrollR':'scrollL',()=>$('strip').scrollBy({left:step*$('strip').clientWidth*.87,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'}))
  on('share',()=>dialog('share'));on('about',()=>dialog('about'));on('source',()=>dialog('about'))
  on('close',()=>sheet.close());on('copy',copy);$('startHere').onchange=setURL
  on('nativeShare',async()=>{try{await navigator.share({title:'重庆 · 两江四岸',url:$('url').value})}catch(e){if(e.name!=='AbortError')copy()}})
  sheet.onclick=e=>{
    const r=sheet.getBoundingClientRect()
    if(e.target===sheet&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))sheet.close()
  }
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||sheet.open||e.target.tagName==='INPUT'||$('show').hidden)return
    const key=e.key.toLowerCase()
    if(key===' '){if(e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;toggle()}
    else if(key==='arrowleft')go(clip-1)
    else if(key==='arrowright')go(clip+1)
    else if(key==='c')subtitles()
    else if(key==='f')fullscreen()
    else if(key==='escape')showOptions(false)
    else if(key===','||key==='.'){pause();seekTo(frame()+(key===','?-1:1),false)}
    else return
    e.preventDefault()
  })
  const link=Number(new URL(location.href).searchParams.get('shot'))
  if(Number.isInteger(link)&&link>=1&&link<=shots.length){
    startFrame=shots[link-1].start
    pending=startFrame
    video.poster=thumb(shots[link-1])
  }
  showList();refresh()
}
init()
})()

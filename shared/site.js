const $=id=>document.getElementById(id)
const icons={
  clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v4m-7 3h3m4 0h-.1',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon:'M21 14A9 9 0 1 1 10 3a8 8 0 0 0 11 11Z',
  add:'M12 5v14M5 12h14',
  volume:'M2 9v6h4l6 5V4L6 9zM16 8q4 4 0 8M19 5q7 7 0 14',
  mute:'M2 9v6h4l6 5V4L6 9zM16 9l6 6m0-6-6 6',
  anchor:'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6v14M6 11h12M2 15q2 7 10 7t10-7M2 19v-4h4m12 0h4v4',
  question:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.2',
  user:'M16 21v-2q0-5-7-5t-7 5v2M9 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8M19 7v6m-3-3h6',
  shuffle:'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  ship:'M3 17l-2-5 11-4 11 4-2 5M5 10V5h14v5M10 5V2h4v3M2 20q3 3 5 0 5 3 10 0 2 3 5 0M12 8v8',
  aim:'M12 1v6m0 10v6M1 12h6m10 0h6M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  check:'M4 13l5 5L21 6',
  bot:'M12 8V4h-2M5 8h14q2 0 2 2v9H3v-9q0-2 2-2M8 13v2m8-2v2M1 12v4m22-4v4',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.2'
}
const icon=name=>'<svg viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
function dialog(html,kind=''){
  $('modal').dataset.kind=kind
  $('body').innerHTML=html
  if(!$('modal').open) $('modal').showModal()
}
function closeConnectionDialog(){
  const modal=$('modal')
  if(modal.open && (modal.dataset.kind==='invite' || modal.querySelector('#roomCode,#pairStatus,#cameraText'))) modal.close()
}
$('close').onclick=()=>$('modal').close()
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function generate(length){
  return Array.from(crypto.getRandomValues(new Uint8Array(length)),x=>alphabet[x%32]).join('')
}

function playerName(value){
  if(typeof value!=='string') return ''
  return Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/\s+/g,' ')).slice(0,20).join('')
}
try {$('nickname').value=playerName(localStorage.getItem('play-nickname'))} catch {}
$('nickname').addEventListener('change',()=>{
  const name=playerName($('nickname').value)
  $('nickname').value=name
  try {localStorage.setItem('play-nickname',name)} catch {}
})

const games=new Map()
let activeGame
function registerGame(prefix,game){games.set(prefix,game)}
function roomCode(value){
  try {
    const url=new URL(value)
    const code=(url.searchParams.get('room')||'').trim().toUpperCase()
    const game=games.get(code[0])
    if(game?.rooms && game.route===url.searchParams.get('game')) return code
  } catch {}
  return value.split('#').at(-1).trim().toUpperCase().replace(/[- ]/g,'')
}
function gameUrl(route='',hash='',mode=''){
  const url=new URL(location.href)
  if(/^https?:$/.test(url.protocol)) url.pathname=url.pathname.replace(/index\.html$/,'')
  url.search=''
  url.hash=hash
  if(route) url.searchParams.set('game',route)
  if(mode) url.searchParams.set('mode',mode)
  return url
}
function returnToGameMenu(){
  location.replace(gameUrl(activeGame.route,'','menu'))
}
function showGameMenu(game,prefix,online=false){
  const cover=document.querySelector('[data-game-menu="'+game.route+'"]')
  const coverTitle=cover.querySelector('h3')
  const title=document.createElement('h1')
  title.id='gameMenuTitle'
  title.textContent=coverTitle.textContent
  coverTitle.replaceWith(title)

  const menu=$('gameMenu'),actions=$('gameMenuModeActions')
  const coverActions=cover.querySelector('.actions')
  actions.append(...coverActions.children)
  coverActions.remove()
  menu.prepend(cover)
  menu.hidden=false
  $('lobby').classList.add('showGameMenu')
  $('exit').hidden=false
  $('exit').textContent='К играм'
  const catalog=()=>location.assign(gameUrl())
  $('exit').onclick=catalog
  if(game.rooms){
    const access=$('gameMenuAccess')
    const create=actions.querySelector('[aria-haspopup="dialog"]')
    const network=document.createElement('button')
    network.type='button'
    network.textContent='Играть по сети'
    network.setAttribute('aria-controls',access.id)
    network.setAttribute('aria-expanded','false')
    create.replaceWith(network)
    access.append(create,$('browseRooms'),document.querySelector('.lobbyAccess'),$('notice'))
    network.onclick=()=>{
      access.hidden=!access.hidden
      network.setAttribute('aria-expanded',String(!access.hidden))
      $('exit').textContent=access.hidden?'К играм':'К режимам'
      $('exit').onclick=access.hidden?catalog:()=>{
        network.click()
        network.focus()
      }
      if(!access.hidden)create.focus()
    }
    $('browseRooms').onclick=()=>showRooms(prefix)
    if(online) network.click()
  }
  document.title=game.title+' · DAKIR Play'
}
function launchGame(game,code,host,local,offer){
  activeGame=game
  $('modal').close()
  $('lobby').hidden=true
  const panel=$(game.panel)
  panel.hidden=false
  $('exit').hidden=false
  $('exit').textContent='К меню'
  $('exit').onclick=returnToGameMenu
  $('how').hidden=true
  $('sound').hidden=!game.sound
  document.title=game.title+' · DAKIR Play'
  if(game.rooms){
    const badge=document.createElement('span')
    badge.className='gameModeLabel'
    badge.textContent=local?(game.localLabel || 'Вдвоём на одном устройстве'):(game.maxPlayers?'По сети':'Вдвоём по сети')
    badge.setAttribute('aria-label','Режим: '+badge.textContent)
    panel.querySelector('.gameTitle h1').after(badge)
  }
  game.start(code,host,local,offer)
}
function openGame(room,host,local=false,offer=null){
  const game=games.get(room[0])
  if(!game?.rooms){
    $('notice').textContent='Такой игры пока нет. Проверьте код приглашения.'
    return
  }
  if(!local){
    const settings=roomOptions(room)
    if(keyRequired(room) && (!settings?.address || (!host && settings.owner))) return requestKey(room,null,offer)
    roomDirectory.stopWatching()
  }
  const hash=local?'':host?'host='+room:room
  history.replaceState(null,'',gameUrl(game.route,hash,local?(game.localMode || 'solo'):''))
  launchGame(game,local?'':room,host,local,offer)
}
$('create').onclick=()=>configureRoom('B')
$('bot').onclick=()=>openGame('B',true,true)
$('squaresCreate').onclick=()=>configureRoom('Q')
$('squaresLocal').onclick=()=>openGame('Q',true,true)
$('raceCreate').onclick=()=>configureRoom('R')
$('raceLocal').onclick=()=>openGame('R',true,true)
$('safeCreate').onclick=()=>configureRoom('V')
$('caravanCreate').onclick=()=>configureRoom('C')
$('caravanLocal').onclick=()=>openGame('C',true,true)
$('enter').onsubmit=e=>{
  e.preventDefault()
  const signal=parseSignal($('code').value)
  if(signal?.type==='offer') return openGame(signal.code,false,false,signal)
  if(signal?.type==='answer'){
    $('notice').textContent='Вставьте ответ в окно прямого соединения в той вкладке, где вы создали комнату.'
    return
  }
  const value=roomCode($('code').value)
  if(!validRoomCode(value)){
    $('notice').textContent='Введите 8 или 9 символов комнаты или вставьте полное приглашение.'
    return
  }
  if(keyRequired(value)) return requestKey(value,null)
  openGame(value,false)
}

function showInvite(code,title){
  const url=gameUrl(games.get(code[0]).route,code).href
  dialog(`<h2>Пригласить друга</h2>
  <p>Отправьте другу ссылку или покажите QR-код. Он также может ввести код комнаты на главной странице.</p>
  <div id="roomCode">${code}</div><div id="qr"></div>
  <input id="url" aria-label="Ссылка на комнату" readonly>
  <button class="primary" id="copy">Скопировать ссылку</button>
  <button id="share">Поделиться</button>`,'invite')
  const options=roomOptions(code)
  const access=document.createElement('p')
  access.id='roomVisibility'
  access.className='roomAccessNote'
  access.textContent=(options?.listed?'В списке комнат':'По приглашению')+' · '+accessLabel(keyRequired(code))
  $('roomCode').before(access)
  if(keyRequired(code)) access.append(' · Передайте ключ отдельно.')
  $('url').value=url
  const web=/^https?:$/.test(location.protocol)
  const direct=web && url.length<=106
  $('qr').innerHTML=qr(direct?url:code)
  if(!direct) $('modal').querySelector('p').textContent='Откройте игру на втором устройстве и отсканируйте код через сканер на главной странице.'
  if(!web){
    for(const id of ['url','copy','share']) $(id).hidden=true
    return
  }
  $('share').hidden=!navigator.share
  $('share').onclick=()=>navigator.share({title,url}).catch(()=>{})
  $('copy').onclick=async()=>{
    $('url').select()
    try {
      await navigator.clipboard.writeText(url)
      $('copy').textContent='Скопировано'
    } catch { $('copy').textContent='Скопируйте выделенную ссылку' }
  }
}


$('how').onclick=()=>dialog(`<h2>Как играть</h2>
<p>Для одиночной партии откройте раздел «Игры для одного» и нажмите «Играть». Для игры вдвоём на общем экране выберите «На одном устройстве». Если у игры есть бот, на обложке появится кнопка «С компьютером».</p>
<p>Нажмите «Комнаты», чтобы найти игру и посмотреть участников. У открытого замка вход свободный, у закрытого нужен ключ от создателя.</p>
<p>Чтобы пригласить друга, нажмите «Создать комнату». Выберите, показывать ли её в списке. Войти можно также по ссылке, QR-коду или коду комнаты. Ключ передайте отдельно.</p>
<p>Держите вкладки открытыми до конца партии. Откройте «Правила» рядом с названием игры. В сетевой партии там же доступен «Чат». Для реванша нужно согласие всех игроков.</p>`)
$('about').onclick=()=>dialog('<h2>DAKIR Play</h2><p>Браузерные игры для 1–6 игроков. Играйте на телефоне или компьютере, приглашайте друзей в комнату и общайтесь во время партии.</p><p><a href="https://dakir.tech/" target="_blank" rel="noopener">Сайт DAKIR</a> · <a href="https://github.com/Dakirchik" target="_blank" rel="noopener">GitHub</a> · <a href="https://github.com/Dakirchik/dakir-play" target="_blank" rel="noopener">Исходный код</a></p>')
function theme(mode){
  document.documentElement.dataset.theme=mode
  $('logo').src='shared/assets/logos/logo-'+mode+'.svg'
  $('theme').innerHTML=icon(mode==='dark'?'sun':'moon')
  $('theme').ariaLabel=mode==='dark'?'Включить светлую тему':'Включить тёмную тему'
  try {localStorage.setItem('play-theme',mode)} catch {}
}
$('theme').onclick=()=>theme(document.documentElement.dataset.theme==='dark'?'light':'dark')
let preferred='dark'
try {preferred=localStorage.getItem('play-theme')||preferred} catch {}
theme(preferred==='light'?'light':'dark')
async function scanner(onSignal){
  dialog('<h2>Вход по QR-коду</h2><video id="camera" autoplay muted playsinline></video><p id="cameraText" role="status">Наведите камеру на приглашение.</p>')
  const video=$('camera'), canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const active=()=>$('modal').open && video.isConnected
  let stream,interval
  function stop(){
    clearInterval(interval)
    stream?.getTracks().forEach(track=>track.stop())
  }
  $('modal').addEventListener('close',stop,{once:true})
  if(typeof onSignal==='function'){
    $('cameraText').insertAdjacentHTML('afterend','<button id="backPair">Вставить текст</button>')
    $('backPair').onclick=()=>{stop();onSignal()}
  }
  try {
    if(!window.jsQR) await new Promise((ok,fail)=>{
      const script=document.createElement('script')
      script.src='vendor/jsQR.js'
      script.onload=ok
      script.onerror=fail
      document.head.append(script)
    })
    if(!active()) return
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
    if(!active()) return stop()
    video.srcObject=stream
    await video.play()
    let frame=0
    interval=setInterval(()=>{
      if(!active()) return stop()
      if(!video.videoWidth) return
      // Vary the sampling scale so dense invitation codes align with more camera grids.
      canvas.width=Math.min([1080,900,720][frame++%3],video.videoWidth)
      canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth)
      ctx.drawImage(video,0,0,canvas.width,canvas.height)
      const found=jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
      if(!found) return
      const signal=parseSignal(found.data)
      if(typeof onSignal==='function'){
        stop()
        return onSignal(found.data)
      }
      if(signal?.type==='offer'){
        stop()
        return openGame(signal.code,false,false,signal)
      }
      const value=roomCode(found.data)
      if(!validRoomCode(value)){
        $('cameraText').textContent='Наведите камеру на код комнаты DAKIR Play.'
        return
      }
      stop()
      openGame(value,false)
    },260)
  } catch {
    stop()
    if(active()) $('cameraText').textContent='Камера недоступна. Введите код комнаты на главной странице.'
  }
}
$('scan').onclick=scanner
window.addEventListener('hashchange',()=>{
  if(!['#main','#games-for-two','#games-for-one'].includes(location.hash)) location.reload()
})
window.addEventListener('DOMContentLoaded',()=>{
  if(location.hash==='#rooms'){
    history.replaceState(null,'',gameUrl())
    return showRooms()
  }
  const signal=parseSignal(location.hash)
  if(signal?.type==='offer') return openGame(signal.code,false,false,signal)
  const match=location.hash.match(/^#(host=)?([A-HJ-NP-Z2-9]{8,9})$/i)
  if(match){
    const room=match[2].toUpperCase()
    const game=games.get(room[0])
    const owner=!!match[1] && !!(game?.roomOwner?game.roomOwner(room):
      gameSave((game?.roomStorage || 'fleet-')+room,'session').read())
    return openGame(room,owner)
  }
  const params=new URLSearchParams(location.search)
  const entry=[...games.entries()].find(([,game])=>game.route===params.get('game'))
  const [prefix,game]=entry || []
  if(!game) return
  const mode=params.get('mode')
  if(mode==='menu') return showGameMenu(game,prefix)
  if(game.rooms && params.has('room')){
    const legacy=roomCode(location.href)
    if(legacy[0]===prefix && validRoomCode(legacy)) return openGame(legacy,false)
  }
  if(game.rooms && mode==='online') return showGameMenu(game,prefix,true)
  if(!game.rooms) return launchGame(game)
  if(mode===(game.localMode || 'solo')) return openGame(prefix,true,true)
  showGameMenu(game,prefix)
})


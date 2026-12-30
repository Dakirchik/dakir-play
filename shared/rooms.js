// The directory has a separate peer group. Only the host advertises a room.
const roomDirectory=(()=>{
  let group,feed,heartbeat,listing,viewer
  let openedAt=0,lastReply=0,hiddenAt=0,resumeTimer,retryAfter=8000
  const rows=new Map(),peers=new Set()
  const send=(data,target)=>{
    if(!feed) return
    feed.send(data,target?{target}:{}).catch(()=>{})
  }
  function announce(target){
    if(listing) send(listing,target)
    else if(viewer) send({type:'browse'},target)
  }
  function disconnect(){
    clearTimeout(resumeTimer)
    clearInterval(heartbeat)
    const previous=group
    group=feed=null
    peers.clear()
    previous?.leave().catch(()=>{})
  }
  function shutdown(){
    disconnect()
    rows.clear()
    retryAfter=8000
  }
  function refresh(){
    const now=Date.now()
    for(const [id,row] of rows){
      if(now-row.seen>45000) rows.delete(id)
    }
    viewer?.([...rows.values()],peers.size>0)
  }
  function reconnect(){
    disconnect()
    if(!join()) return false
    announce()
    refresh()
    return true
  }
  // Mobile browsers suspend timers and sockets independently while the page is hidden.
  // Request fresh listings first. Rebuild stale discovery without touching the game.
  function resume(){
    if(!group || document.hidden) return
    const now=Date.now()
    if(hiddenAt && now-hiddenAt>15000 && !peers.size){
      hiddenAt=0
      reconnect()
      return
    }
    hiddenAt=0
    announce()
    refresh()
    clearTimeout(resumeTimer)
    resumeTimer=setTimeout(()=>{
      if(!group || document.hidden || lastReply>=now) return
      if(viewer||peers.size) reconnect()
    },4500)
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) hiddenAt=Date.now()
    else resume()
  })
  window.addEventListener('pageshow',resume)
  window.addEventListener('online',()=>{
    if(group) reconnect()
  })
  function join(){
    if(group) return true
    if(!window.PlayDiscovery || !window.crypto?.subtle) return false
    try {
      const current=PlayDiscovery.joinRoom({
        appId:'dakir-play-catalog-v1',identity:'none',maxReceiveBytes:2048,
        relayConfig:{redundancy:6,warnOnRelayFailure:false}
      },'rooms')
      group=current
      openedAt=Date.now()
      lastReply=0
      feed=current.makeAction('catalog')
      current.onPeerJoin(({peerId})=>{
        if(group!==current) return
        peers.add(peerId)
        announce(peerId)
      })
      current.onPeerLeave(({peerId})=>{
        if(group!==current) return
        peers.delete(peerId)
        if(rows.delete(peerId)) refresh()
      })
      feed.onMessage((data,{peerId})=>{
        if(group!==current || !data) return
        if(listing){
          if(data.type==='browse'){
            lastReply=Date.now()
            announce(peerId)
          }
          return
        }
        if(!viewer) return
        if(data.type==='closed'){
          if(rows.delete(peerId)) refresh()
          return
        }
        if(data.type!=='listing' || typeof data.code!=='string' || !validRoomCode(data.code)) return
        const game=games.get(data.code[0])
        const limit=data.limit ?? 2
        if(!Number.isInteger(limit) || limit<2 || limit>(game.maxPlayers || 2)) return
        if(!Array.isArray(data.players) || data.players.length<1 || data.players.length>limit) return
        const rules=Object.hasOwn(game.roomModes || {},data.mode)?game.roomModes[data.mode]:''
        if(keyRequired(data.code)){
          if(typeof data.check!=='string' || !/^[0-9a-f]{64}$/.test(data.check)) return
        } else if(data.check!==undefined) return
        if(!rows.has(peerId) && rows.size>=100) return
        if(data.players.some(name=>typeof name!=='string')) return
        const players=data.players.map(name=>playerName(name) || 'Игрок')
        lastReply=Date.now()
        retryAfter=8000
        for(const [other,row] of rows){
          if(other!==peerId && row.code===data.code) rows.delete(other)
        }
        rows.set(peerId,{code:data.code,players,limit,rules,check:data.check,seen:Date.now()})
        refresh()
      })
      heartbeat=setInterval(()=>{
        if(!listing) refresh()
        if(!listing && document.hidden) return
        // A browse packet may be lost during negotiation. Keep asking while open.
        if(viewer && !rows.size && Date.now()-Math.max(openedAt,lastReply)>=retryAfter){
          retryAfter=Math.min(64000,retryAfter*2)
          reconnect()
          return
        }
        announce()
      },8000)
      return true
    } catch {shutdown();return false}
  }
  return {
    refresh,
    watch(callback){
      viewer=callback
      retryAfter=8000
      if(group && !rows.size && !listing) return reconnect()
      if(!join()) return false
      announce()
      refresh()
      return true
    },
    stopWatching(){
      if(!viewer) return
      viewer=null
      if(!listing) shutdown()
    },
    advertise(code,players,check,limit=2,mode){
      listing={type:'listing',code,players,check,limit,mode}
      if(!join()){
        listing=null
        return false
      }
      announce()
      return true
    },
    withdraw(){
      if(listing) send({type:'closed'})
      listing=null
      shutdown()
    }
  }
})()

// A keyed invitation has nine characters. Its public code is never the network address.
const keyRequired=code=>code.length===9
function validRoomCode(code){
  return /^[A-HJ-NP-Z2-9]{8,9}$/.test(code) && games.get(code[0])?.rooms
}
async function roomCredentials(code,key){
  const utf8=new TextEncoder()
  const material=await crypto.subtle.importKey('raw',utf8.encode(key),'PBKDF2',false,['deriveBits'])
  const secret=await crypto.subtle.deriveBits({
    name:'PBKDF2',hash:'SHA-256',salt:utf8.encode('play-room-v1:'+code),iterations:600000
  },material,512)
  const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
  // The directory receives only a verifier. Keep both connection secrets in this tab.
  const manual=secret.slice(32)
  return {
    address:code+'-'+hex(secret.slice(0,32)),
    check:hex(await crypto.subtle.digest('SHA-256',manual)),
    manualKey:hex(manual)
  }
}
const roomSettings=code=>gameSave('play-room-options-'+code,'session')
let currentRoomOptions
function roomOptions(code){
  if(currentRoomOptions?.code===code) return currentRoomOptions
  const saved=roomSettings(code).read()
  return saved?.code===code?saved:null
}
function rememberRoom(code,options){
  currentRoomOptions={code,...options}
  roomSettings(code).write(currentRoomOptions)
}
function accessLabel(locked){
  return locked?'🔒 С ключом':'🔓 Без ключа'
}
function configureRoom(prefix){
  dialog(`<h2>Создать комнату</h2>
    <p id="roomSize">Два места · для игры по сети</p>
    <form class="roomSetup" id="createSettings">
      <label>Игра<select id="roomGame"></select></label>
      <label hidden>Правила<select id="roomMode"></select></label>
      <label hidden>Максимум игроков<select id="roomLimit"></select></label>
      <label>Ваш ник<input id="creatorName" maxlength="20" placeholder="Игрок" autocomplete="nickname"></label>
      <label class="roomCheck"><input id="listed" type="checkbox">Показывать в списке комнат</label>
      <p class="roomNote" id="visibilityNote"></p>
      <label class="roomCheck"><input id="locked" type="checkbox">Вход по ключу</label>
      <label id="keyField" hidden>Ключ комнаты
        <input id="newKey" type="password" minlength="6" maxlength="80" autocomplete="new-password" placeholder="От 6 символов">
        <small>Придумайте отдельную фразу для игры. Передайте её другу отдельно от приглашения.</small>
      </label>
      <div role="alert" class="roomError"></div>
      <button class="primary" type="submit">Создать комнату</button>
    </form>`,'setup-room')
  for(const [id,game] of games) if(game.rooms) $('roomGame').add(new Option(game.title,id))
  if(prefix) $('roomGame').value=prefix
  const form=$('createSettings'),listed=$('listed'),locked=$('locked'),key=$('newKey')
  const selection=$('roomGame'),mode=$('roomMode'),limit=$('roomLimit')
  selection.onchange=()=>{
    const game=games.get(selection.value)
    $('roomSize').hidden=!!game.maxPlayers
    mode.parentElement.hidden=!game.roomModes
    limit.parentElement.hidden=!game.maxPlayers
    mode.replaceChildren()
    limit.replaceChildren()
    for(const [id,label] of Object.entries(game.roomModes || {})) mode.add(new Option(label,id))
    for(let n=2;n<=game.maxPlayers;n++) limit.add(new Option(n,n))
    if(game.maxPlayers) limit.value=String(game.maxPlayers)
  }
  selection.onchange()
  $('creatorName').value=$('nickname').value
  listed.onchange=()=>{
    $('visibilityNote').textContent=listed.checked?
      'В каталоге будут видны игра и ники участников. При прямом соединении другие участники каталога могут видеть ваш IP-адрес.':
      'Только по приглашению. Комната останется вне списка.'
  }
  listed.onchange()
  locked.onchange=()=>{
    $('keyField').hidden=!locked.checked
    key.required=locked.checked
    if(locked.checked) key.focus()
    else key.value=''
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const secret=locked.checked?key.value:''
    if(locked.checked && secret.trim().length<6) return roomError(form,'Введите ключ длиной от 6 символов.')
    const code=selection.value+generate(secret?8:7)
    const settings=games.get(selection.value).maxPlayers?{limit:Number(limit.value),mode:mode.value}:{}
    const nickname=playerName($('creatorName').value)
    const publish=listed.checked
    form.querySelector('[type=submit]').disabled=true
    try {
      const credentials=secret?await roomCredentials(code,secret):{}
      if(!form.isConnected || !$('modal').open) return
      $('nickname').value=nickname
      $('nickname').dispatchEvent(new Event('change'))
      rememberRoom(code,{...credentials,...settings,listed:publish,owner:true})
    } catch {return roomError(form,'Для входа по ключу откройте игру по HTTPS в современном браузере.')}
    openGame(code,true)
  }
}
function roomError(form,message){
  form.querySelector('.roomError').textContent=message
  form.querySelector('button[type="submit"]').disabled=false
}
function requestKey(code,check,offer=null){
  dialog(`<h2>🔒 Вход по ключу</h2><p id="keyTitle"></p>
    <form id="keyEntry" class="roomSetup">
      <label>Ключ комнаты<input id="joinKey" type="password" maxlength="80" autocomplete="off" required></label>
      <div role="alert" class="roomError"></div>
      <button type="submit" class="primary">Войти</button>
    </form>`,'join-key')
  $('keyTitle').textContent=games.get(code[0]).title+' · '+code
  const form=$('keyEntry'),input=$('joinKey')
  form.dataset.code=code
  $('modal').scrollTop=0
  if(check){
    const back=document.createElement('button')
    back.type='button'
    back.textContent='К списку комнат'
    back.onclick=showRooms
    form.append(back)
  }
  input.focus()
  form.onsubmit=async event=>{
    event.preventDefault()
    form.querySelector('[type=submit]').disabled=true
    try {
      const access=await roomCredentials(code,input.value)
      if(!form.isConnected || !$('modal').open) return
      if(check && access.check!==check){
        roomError(form,'Неверный ключ. Попробуйте ещё раз.')
        input.select()
        return
      }
      rememberRoom(code,{...access,fromCatalog:!!check})
    } catch {return roomError(form,'Не удалось проверить ключ. Откройте игру по HTTPS.')}
    openGame(code,false,false,offer)
  }
}
function showRooms(selectedGame=''){
  dialog(`<h2>Комнаты</h2>
    <p class="roomNote">В списке видны ники игроков. При прямом соединении участники каталога могут видеть ваш IP-адрес.</p>
    <div class="roomTools">
      <select id="roomFilter" aria-label="Игра"><option value="">Все игры</option></select>
      <button id="refreshRooms" type="button">Обновить</button>
      <button id="createFromRooms" type="button" class="primary">Создать</button>
    </div>
    <p id="catalogStatus" role="status"></p><div id="roomList"></div>
    <p class="roomNote">Есть приглашение? Введите код на главной странице.</p>`,'room-list')
  const filter=$('roomFilter'),list=$('roomList'),status=$('catalogStatus')
  $('modal').scrollTop=0
  for(const [prefix,game] of games) if(game.rooms) filter.add(new Option(game.title,prefix))
  filter.value=selectedGame
  const entries=new Map()
  let searching=true
  function display(rows,connected){
    if(!$('modal').open) return
    if(!list.isConnected){
      const keyForm=$('keyEntry')
      if(keyForm && rows.some(row=>row.code===keyForm.dataset.code && row.players.length>=row.limit)) showFullRoom()
      return
    }
    const visible=rows.filter(row=>!filter.value || filter.value===row.code[0])
    const keys=new Set(visible.map(row=>row.code))
    for(const [code,el] of entries) if(!keys.has(code)){
      el.remove()
      entries.delete(code)
    }
    for(const row of visible){
      let card=entries.get(row.code)
      if(!card){
        card=document.createElement('article')
        card.className='roomListing'
        card.innerHTML=`<div class="roomLine"><h3></h3><span></span></div>
          <div class="roomLine"><span class="places"></span><button type="button" class="primary"></button></div>
          <details><summary>Участники</summary><ul></ul></details>`
        entries.set(row.code,card)
        list.append(card)
      }
      const title=games.get(row.code[0]).title,full=row.players.length>=row.limit
      card.querySelector('h3').textContent=row.rules?title+' · '+row.rules:title
      card.querySelector('summary').setAttribute('aria-label','Участники · '+title+' · '+row.players[0])
      card.querySelector('.roomLine span').textContent=accessLabel(keyRequired(row.code))
      card.querySelector('.places').textContent='Свободно мест: '+(row.limit-row.players.length)+' из '+row.limit
      const button=card.querySelector('button')
      button.disabled=full
      button.textContent=full?'Занята':'Войти'
      button.onclick=()=>{
        if(full) return
        if(keyRequired(row.code)) return requestKey(row.code,row.check)
        rememberRoom(row.code,{fromCatalog:true})
        openGame(row.code,false)
      }
      const names=card.querySelector('ul')
      names.replaceChildren()
      for(const [i,name] of row.players.entries()){
        const item=document.createElement('li')
        item.textContent=name+(i?'':' · создатель')
        names.append(item)
      }
    }
    const label=visible.length?'Комнат в списке: '+visible.length:searching?'Ищем комнаты…':
      connected?'Подходящих комнат пока нет.':'Комнаты пока не найдены. Проверьте сеть или создайте свою.'
    if(status.textContent!==label) status.textContent=label
  }
  let timer
  function scan(){
    clearTimeout(timer)
    searching=true
    if(!roomDirectory.watch(display)){
      status.textContent='Поиск недоступен. Откройте игру по HTTPS или войдите по коду.'
      return
    }
    timer=setTimeout(()=>{searching=false;roomDirectory.refresh()},8500)
  }
  filter.onchange=()=>roomDirectory.refresh()
  $('refreshRooms').onclick=scan
  $('createFromRooms').onclick=()=>{
    configureRoom(filter.value)
    $('listed').checked=true
    $('listed').onchange()
    $('modal').scrollTop=0
  }
  $('modal').addEventListener('close',()=>{
    clearTimeout(timer)
    roomDirectory.stopWatching()
  },{once:true})
  scan()
}
$('browseRooms').onclick=()=>showRooms()

function showFullRoom(){
  dialog(`<h2>Комната занята</h2>
    <p>Все места уже заняты. Выберите другую комнату или создайте свою.</p>
    <button class="primary" type="button" id="findAnotherRoom">К списку комнат</button>`,'room-full')
  $('modal').scrollTop=0
  $('findAnotherRoom').onclick=()=>{
    if(!$('lobby').hidden) return showRooms()
    location.replace(gameUrl('','rooms'))
  }
}

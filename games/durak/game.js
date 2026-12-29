{
  const title='Дурак',el=name=>$('durak'+name)
  const {modes}=Durak
  const verbs={throw:'Подкинуть',cover:'Отбить',transfer:'Перевести'}
  const params=new URLSearchParams(location.search)
  let state,link,host,local,seat=-1,view,shown=false,selected=null,stamp=0,limit=6
  let roster=[],votes=new Set(),onlineMode=false,mode='standard',notice='',drag=null,suppressClick=false

  function node(tag,text,className){
    const element=document.createElement(tag)
    element.textContent=text
    if(className)element.className=className
    return element
  }
  function card(value,button=false){
    const element=node(button?'button':'span',Durak.label(value),'durakCard')
    if(button) element.type='button'
    if(Durak.suit(value)%2)element.classList.add('redSuit')
    return element
  }
  function player(id){
    return roster[id]?.name||'Игрок '+(id+1)
  }
  function codeOf(raw){
    const value=raw.trim()
    try {return (new URL(value).searchParams.get('room')||'').toUpperCase()}
    catch {return value.toUpperCase()}
  }
  function inviteUrl(code){
    if(!/^D[A-HJ-NP-Z2-9]{7}$/.test(code))return null
    const url=gameUrl('durak','','online')
    url.searchParams.set('room',code)
    return url
  }
  function share(code){
    const url=inviteUrl(code)
    el('Invite').value=url.href
    el('RoomCode').textContent='Код комнаты: '+code
    if(typeof qrcode==='function') el('Qr').innerHTML=qr(code)
  }
  function renderLobby(message){
    el('Setup').hidden=!!link||!!state
    el('Room').hidden=!link||!!view
    el('Board').hidden=!view
    el('RoomStatus').textContent=message||(host?'Игроков: '+roster.length+' из '+limit:'Ждём начала партии')
    el('RoomList').replaceChildren(...roster.map(member=>node('li',member.name)))
    el('StartOnline').hidden=!host
    el('StartOnline').disabled=!host||!link?.ready()||roster.length<2
    el('Retry').hidden=host||!message
  }
  function sync(){
    if(!link||!host)return
    roster=link.roster()
    for(let i=1;i<roster.length;i++){
      link.send(i,{type:'snapshot',roster,stamp,votes:[...votes],view:state?Durak.view(state,i):null})
    }
    view=state?Durak.view(state,0):null
    render()
  }
  function startRound(){
    state=Durak.start(roster.length,mode)
    votes.clear()
    stamp++
    if(local){
      seat=state.turn
      shown=false
      selected=null
      view=Durak.view(state,seat)
      render()
    }else{
      link.lock()
      sync()
    }
  }
  function onlineVotes(id){
    if(!state?.finished||votes.has(id))return
    votes.add(id)
    if(votes.size===roster.length&&roster.every(p=>p.online))startRound()
    else sync()
  }
  function onMessage(payload,sender){
    if(!payload||typeof payload!=='object')return
    if(host){
      if(payload.type==='move' && payload.stamp===stamp)apply(sender,payload.action,payload.card,payload.target)
      if(payload.type==='next' && payload.stamp===stamp)onlineVotes(sender)
      return
    }
    if(payload.type==='seat' && Number.isInteger(payload.seat)) seat=payload.seat
    if(payload.type!=='snapshot')return
    roster=payload.roster
    if(payload.stamp!==stamp)selected=null
    stamp=payload.stamp
    votes=new Set(payload.votes)
    view=payload.view
    render()
  }
  function connect(code,isHost){
    if(!window.Peer){
      el('SetupStatus').textContent='Сетевое подключение недоступно в этом браузере.'
      return
    }
    link?.stop()
    const nickname=playerName(el('Name').value)
    const key='durak-seat-'+code
    let token
    try {token=sessionStorage.getItem(key)} catch {}
    if(!/^[A-HJ-NP-Z2-9]{24}$/.test(token||''))token=generate(24)
    try {sessionStorage.setItem(key,token)} catch {}
    local=false
    host=isHost
    seat=host?0:-1
    notice='Подключение…'
    link=durakSession({code,host,token,name:nickname||(host?'Игрок 1':''),limit,
      change(message){
        notice=message
        if(host)sync()
        else render()
      },
      receive:onMessage})
    if(host) roster=link.roster()
    share(code)
    render()
  }
  function apply(id,action,value,target){
    if(!state||(!local&&roster.some(p=>!p.online)))return
    if(!Durak.play(state,id,action,value,target))return
    stamp++
    selected=null
    if(!local){
      sync()
      return
    }
    if(state.turn!==seat){
      seat=state.turn??id
      shown=false
    }
    view=Durak.view(state,seat)
    render()
  }
  function action(kind,value,target){
    if(local||host)apply(seat,kind,value,target)
    else link.send(0,{type:'move',stamp,action:kind,card:value,target})
  }
  function stopDrag(){
    const moving=drag
    drag=null
    if(!moving)return
    moving.preview?.remove()
    moving.button.classList.remove('dragging')
    moving.drop?.element.classList.remove('durakDrop')
    el('TransferDrop').hidden=true
    if(el('Board').hasPointerCapture(moving.id))el('Board').releasePointerCapture(moving.id)
  }
  function dropAt(x,y,value){
    const hit=document.elementFromPoint(x,y)
    const allowed=view.allowed
    const moves=allowed.cards[value]
    if(!hit||!moves)return null
    if(hit.closest('#durakTransferDrop')&&moves.includes('transfer'))
      return {element:el('TransferDrop'),kind:'transfer'}
    if(!hit.closest('#durakTable'))return null
    const pair=hit.closest('[data-attack]')
    if(moves.includes('cover')){
      const target=pair?Number(pair.dataset.attack):allowed.targets[value][0]
      if(allowed.targets[value].includes(target))return {element:pair||el('Table'),kind:'cover',target}
      return null
    }
    return {element:el('Table'),kind:moves[0]}
  }
  el('Board').onpointerdown=event=>{
    if(!event.isPrimary||event.button!==0)return
    suppressClick=false
    const button=event.target.closest('#durakHand button')
    if(!button||button.disabled)return
    const bounds=button.getBoundingClientRect()
    drag={id:event.pointerId,button,value:Number(button.dataset.card),x:event.clientX,y:event.clientY,
      dx:event.clientX-bounds.left,dy:event.clientY-bounds.top}
  }
  el('Board').onpointermove=event=>{
    if(drag?.id!==event.pointerId)return
    if(!drag.preview){
      if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6)return
      el('Board').setPointerCapture(event.pointerId)
      drag.preview=card(drag.value)
      drag.preview.classList.add('durakDragPreview')
      drag.preview.setAttribute('aria-hidden','true')
      document.body.append(drag.preview)
      drag.button.classList.add('dragging')
      el('TransferDrop').hidden=!view.allowed.cards[drag.value]?.includes('transfer')
    }
    drag.preview.style.transform='translate3d('+(event.clientX-drag.dx)+'px,'+(event.clientY-drag.dy)+'px,0)'
    drag.drop?.element.classList.remove('durakDrop')
    drag.drop=dropAt(event.clientX,event.clientY,drag.value)
    drag.drop?.element.classList.add('durakDrop')
  }
  el('Board').onpointerup=event=>{
    if(drag?.id!==event.pointerId)return
    const {preview,value}=drag
    const drop=preview&&dropAt(event.clientX,event.clientY,value)
    stopDrag()
    if(!preview)return
    suppressClick=true
    if(drop)action(drop.kind,value,drop.target)
  }
  el('Board').onpointercancel=event=>{
    if(drag?.id===event.pointerId)stopDrag()
  }
  el('Board').onlostpointercapture=event=>{
    if(event.target===el('Board')&&drag?.id===event.pointerId)stopDrag()
  }
  el('Board').onpointerleave=()=>{if(drag&&!drag.preview)stopDrag()}
  el('Hand').oncontextmenu=event=>{if(event.target.closest('button'))event.preventDefault()}

  function render(){
    if(drag)stopDrag()
    renderLobby(notice)
    if(!view)return
    const {turn,counts,retired,taking,defender,table,stock,trump,finished,loser,hand,allowed}=view
    const frozen=!local&&roster.some(member=>!member.online)
    const current=turn===seat && !finished && !frozen
    const hide=local&&!shown&&!finished
    el('Badge').hidden=false
    el('Badge').textContent=local?'На одном устройстве':'Игра по сети'
    el('RoundMode').textContent=modes[view.mode]
    el('Deck').textContent=stock?'Колода: '+stock:'Колода пуста'
    el('Trump').replaceChildren(card(trump))
    el('Status').textContent=finished?(loser===null?'Ничья':player(loser)+' — дурак'):
      frozen?'Пауза. Ждём возвращения игрока.':hide?'Передайте устройство игроку «'+player(seat)+'»':
      taking?player(turn)+' может подкинуть перед тем, как '+player(defender)+' заберёт карты':
      turn===defender?player(turn)+' отбивается':player(turn)+' атакует'
    el('Players').replaceChildren(...roster.map((member,id)=>{
      const item=node('li',member.name+(!member.online?' · вне сети':retired.includes(id)?' · вышел':' · '+counts[id]+' карт'))
      if(id===turn)item.setAttribute('aria-current','true')
      return item
    }))
    el('Table').replaceChildren(...table.map(({attack,defense},index)=>{
      const pair=node('div','','durakPair')
      pair.dataset.attack=String(index)
      pair.append(card(attack))
      if(defense!==null)pair.append(card(defense))
      return pair
    }))
    el('Reveal').hidden=!hide
    el('Hand').hidden=hide||finished
    el('Hand').replaceChildren()
    if(!hide&&!finished) for(const value of hand){
      const button=card(value,true)
      button.dataset.card=String(value)
      button.disabled=!current||!allowed.cards[value]
      button.setAttribute('aria-pressed',String(selected===value))
      button.onclick=event=>{
        if(event.detail&&suppressClick)return
        selected=selected===value?null:value
        render()
      }
      el('Hand').append(button)
    }
    el('Choices').replaceChildren()
    if(current&&!hide)for(const kind of allowed.cards[selected]||[]){
      const button=node('button',verbs[kind],'primary')
      button.type='button'
      button.onclick=()=>action(kind,selected)
      el('Choices').append(button)
    }
    el('Take').hidden=!current||hide||!allowed.take
    el('Pass').hidden=!current||hide||!allowed.pass
    el('Pass').textContent=taking?'Больше не подкидываю':'Пас'
    el('Again').hidden=!finished
    el('Again').disabled=!local&&(votes.has(seat)||frozen)
    el('Again').textContent=!local&&votes.has(seat)?'Готовы: '+votes.size+' из '+roster.length:'Новая партия'
    el('Reconnect').hidden=local||host||!notice
  }
  function setup(value){
    onlineMode=value
    el('OnlineFields').hidden=!value
    el('Code').closest('.durakJoin').hidden=!value
    el('CountLabel').textContent=value?'Максимум игроков':'Число игроков'
    el('Start').textContent=value?'Создать комнату':'Начать партию'
    el('LocalMode').setAttribute('aria-pressed',String(!value))
    el('OnlineMode').setAttribute('aria-pressed',String(value))
  }
  function start(){
    el('Mode').replaceChildren(...Object.entries(modes).map(([value,label])=>new Option(label,value)))
    el('Name').value=$('nickname').value
    setup(params.get('mode')==='online')
    $('exit').onclick=()=>{link?.stop();returnToGameMenu()}
    el('Rules').onclick=()=>dialog(`<h2>Правила игры «Дурак»</h2>
      <p>В колоде 36 карт. Каждому раздают по шесть. Старшая карта той же масти бьёт младшую, козырь бьёт другую масть. Перетащите карту на стол или выберите её нажатием. Подкидывать можно карты того же достоинства, что уже есть на столе. За атаку можно подкинуть до шести карт, в пределах числа карт у отбивающегося в начале атаки.</p>
      <p><strong>Подкидной.</strong> Подкидывают все, кроме отбивающегося.</p>
      <p><strong>Подкидной соседями.</strong> Подкидывают только ближайшие оставшиеся игроки слева и справа от отбивающегося.</p>
      <p><strong>Переводной.</strong> Пока ни одна карта не отбита, можно положить карту того же достоинства и передать атаку следующему игроку по кругу, если ему хватает карт для защиты. Подкидывают все, кроме отбивающегося.</p>
      <p>Если отбились, начинается ваш ход. Если забрали карты, ходит следующий игрок. После атаки добирают карты до шести, начиная с атаковавшего. Проигрывает последний игрок с картами.</p>`)
    const invite=codeOf(params.get('room')||'')
    if(/^D[A-HJ-NP-Z2-9]{7}$/.test(invite)){
      setup(true)
      el('Code').value=invite
    }
    render()
  }
  el('LocalMode').onclick=()=>setup(false)
  el('OnlineMode').onclick=()=>setup(true)
  el('Form').onsubmit=event=>{
    event.preventDefault()
    mode=el('Mode').value
    limit=Number(el('Count').value)
    if(onlineMode)return connect('D'+generate(7),true)
    local=true
    roster=Array.from({length:limit},(_,id)=>({name:'Игрок '+(id+1),online:true}))
    startRound()
  }
  el('Join').onclick=()=>{
    const code=codeOf(el('Code').value)
    if(!/^D[A-HJ-NP-Z2-9]{7}$/.test(code)){
      el('SetupStatus').textContent='Введите восьмизначный код комнаты или ссылку приглашения.'
      return
    }
    connect(code,false)
  }
  el('Copy').onclick=async()=>{
    el('Invite').select()
    try {
      await navigator.clipboard.writeText(el('Invite').value)
      el('RoomStatus').textContent='Ссылка скопирована'
    } catch {el('RoomStatus').textContent='Скопируйте выделенную ссылку'}
  }
  el('StartOnline').onclick=()=>{if(host&&roster.length>=2&&link.ready())startRound()}
  el('Reveal').onclick=()=>{shown=true;render()}
  el('Take').onclick=()=>action('take')
  el('Pass').onclick=()=>action('pass')
  el('Again').onclick=()=>{
    if(local)startRound()
    else if(host)onlineVotes(0)
    else link.send(0,{type:'next',stamp})
  }
  el('Retry').onclick=el('Reconnect').onclick=()=>link.retry()
  registerGame('D',{title,route:'durak',panel:'durakGame',lobbyInvite:inviteUrl,start})
}

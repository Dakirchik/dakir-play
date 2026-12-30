{
  const title='Дурак',el=name=>$('durak'+name)
  const {modes}=Durak
  const verbs={throw:'Подкинуть',cover:'Отбить',transfer:'Перевести'}
  const maxPlayers=6
  let state,link,host,local,seat=-1,view,shown=false,selected=null,stamp=0,limit=maxPlayers
  let roster=[],votes=new Set(),mode='standard',notice='',drag=null,suppressClick=false

  function node(tag,text,className){
    const element=document.createElement(tag)
    element.textContent=text
    if(className)element.className=className
    return element
  }
  function card(value,button=false){
    const element=node(button?'button':'span','','durakCard')
    if(button) element.type='button'
    const label=Durak.label(value)
    element.replaceChildren(node('span',label,'durakIndex'),node('span',label.slice(-1),'durakPip'))
    element.lastChild.setAttribute('aria-hidden','true')
    if(Durak.suit(value)%2)element.classList.add('redSuit')
    return element
  }
  function player(id){
    return roster[id]?.name||'Игрок '+(id+1)
  }
  let chat
  function saveName(){
    const name=playerName(el('Nickname').value)
    if(!name){
      el('Nickname').value=player(seat)
      return
    }
    $('nickname').value=name
    $('nickname').dispatchEvent(new Event('change'))
    el('Nickname').value=name
    if(host)link.rename(0,name)
    else link.send(0,{type:'profile',name})
  }
  function sendChat(data,except){
    if(!host)return link.send(0,data)
    if(data.type==='chat-received')return link.send(except,data)
    for(let i=1;i<roster.length;i++){
      if(i!==except && roster[i].online)link.send(i,{...data,author:except??0})
    }
  }
  function publish(){
    if(!host || state || !link?.ready())return
    const options=roomOptions(room)
    if(options?.listed && !roomDirectory.advertise(room,roster.map(p=>p.name),options.check,limit,mode))
      notice='Каталог недоступен. Передайте приглашение друзьям.'
  }
  function renderLobby(message){
    const atTable=!!view&&!preparing
    el('Setup').hidden=!local||atTable
    el('Room').hidden=local||atTable
    el('Board').hidden=!atTable
    $('exit').textContent=atTable?(local?'К настройкам':'К комнате'):'К меню'
    el('Resume').hidden=!preparing
    el('Start').textContent=preparing?'Начать новую партию':'Начать партию'
    el('Resume').textContent=view?.finished?'К итогам':'Вернуться к партии'
    if(local)return
    const count=roster.length
    el('RoomStatus').textContent=message||(preparing?'Партия уже началась.':!host?'Ждём начала партии':
      count<2?'Пригласите ещё хотя бы одного игрока.':'Можно начинать партию.')
    el('RoomTitle').textContent=!host&&!count?'Вход в комнату':modes[mode]+' · мест: '+limit
    el('RoomCount').textContent=count?count+' из '+limit:''
    el('RoomList').replaceChildren(...roster.map((member,id)=>{
      const row=node('li',member.name+(id===seat?' · Вы':''))
      row.append(node('span',!member.online?'Вне сети':id===0?'Ведущий':'В комнате'))
      return row
    }))
    el('Invite').hidden=!host||preparing
    el('Nickname').closest('label').hidden=preparing
    el('Nickname').disabled=!host && (!roster[seat]?.online || !!notice)
    chat?.setConnected(!notice && !!roster[seat]?.online && roster.some((member,id)=>id!==seat&&member.online))
    el('StartOnline').hidden=!host||preparing
    el('StartOnline').disabled=!host||!link?.ready()||roster.length<2
    el('Retry').hidden=!message||message==='Подключение…'||host&&link?.ready()
  }
  function sync(){
    if(!link||!host)return
    roster=link.roster()
    publish()
    for(let i=1;i<roster.length;i++){
      link.send(i,{type:'snapshot',roster,limit,mode,stamp,votes:[...votes],view:state?Durak.view(state,i):null})
    }
    view=state?Durak.view(state,0):null
    render()
  }
  function startRound(){
    preparing=false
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
      if(host && roomOptions(room)?.listed)roomDirectory.withdraw()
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
    if(host && payload.type==='profile')return link.rename(sender,payload.name)
    if(payload.type==='durak-chat' || payload.type==='chat-received'){
      const author=host?sender:payload.author
      if(payload.type==='durak-chat' && (!Number.isInteger(author)||!roster[author]||author===seat))return
      chat.receive(payload,roster[author]?.name,author)
      if(host && payload.type==='durak-chat'){
        const text=roomChatMessage(payload.text)
        if(text)sendChat({type:'durak-chat',text,id:payload.id},sender)
      }
      return
    }
    if(host){
      if(payload.type==='move' && payload.stamp===stamp)apply(sender,payload.action,payload.card,payload.target)
      if(payload.type==='next' && payload.stamp===stamp)onlineVotes(sender)
      return
    }
    if(payload.type==='seat' && Number.isInteger(payload.seat)) seat=payload.seat
    if(payload.type!=='snapshot')return
    roster=payload.roster
    limit=payload.limit || maxPlayers
    mode=payload.mode || 'standard'
    if(payload.stamp!==stamp)selected=null
    stamp=payload.stamp
    votes=new Set(payload.votes)
    view=payload.view
    render()
  }
  let room,preparing=false
  function back(){
    if(view && !preparing){
      preparing=true
      shown=false
      selected=null
      render()
      el('Resume').focus()
      return
    }
    leave()
    returnToGameMenu()
  }
  function connect(code,isHost){
    room=code
    const options=roomOptions(code)
    host=isHost
    el('RoomTitle').textContent=host?modes[mode]+' · мест: '+limit:'Вход в комнату'
    el('RoomCode').textContent=code
    el('RoomAccess').textContent=accessLabel(keyRequired(code))
    el('RoomStatus').textContent='Подключение…'
    el('Setup').hidden=true
    el('Room').hidden=false
    el('Invite').hidden=!host
    el('Invite').onclick=()=>showInvite(code,title)
    el('StartOnline').hidden=!host
    if(!window.Peer && !(window.PlayDiscovery && window.crypto?.subtle)){
      el('StartOnline').hidden=el('Invite').hidden=el('Retry').hidden=true
      el('RoomStatus').textContent='Сетевое подключение недоступно в этом браузере.'
      return
    }
    link?.stop()
    const nickname=playerName($('nickname').value)
    el('Nickname').value=nickname
    el('Nickname').onchange=saveName
    el('Nickname').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();event.target.blur()}}
    const key='durak-seat-'+code
    let token
    try {token=sessionStorage.getItem(key)} catch {}
    if(!/^[A-HJ-NP-Z2-9]{24}$/.test(token||''))token=generate(24)
    try {sessionStorage.setItem(key,token)} catch {}
    seat=host?0:-1
    chat=createRoomChat('durak','Участник',()=>player(seat))
    chat.reset(false)
    chat.bind(host,sendChat)
    notice='Подключение…'
    link=durakSession({address:options?.address || code,host,token,name:nickname||(host?'Игрок 1':''),limit,
      change(message){
        notice=message
        if(host)sync()
        else render()
      },
      receive:onMessage})
    if(host) roster=link.roster()
    window.addEventListener('pagehide',leave,{once:true})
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
      const targets=allowed.targets[value]
      const target=pair?Number(pair.dataset.attack):targets.length===1?targets[0]:null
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
    if(!view||preparing){
      el('Hand').replaceChildren()
      return
    }
    const {turn,counts,retired,taking,defender,table,stock,trump,finished,loser,hand,allowed}=view
    const frozen=!local&&(!!notice||roster.some(member=>!member.online))
    const current=turn===seat && !finished && !frozen
    const hide=local&&!shown&&!finished
    el('RoundMode').textContent=modes[view.mode]
    el('Deck').textContent=stock?'Колода: '+stock:'Колода пуста'
    el('Trump').replaceChildren(card(trump))
    const turnName=local?player(turn):'Ваш ход'
    el('Status').textContent=notice|| (finished?(loser===null?'Ничья':player(loser)+' — дурак'):
      frozen?'Пауза. Ждём возвращения игрока.':hide?'Передайте устройство игроку «'+player(seat)+'»':
      taking?player(turn)+' может подкинуть перед тем, как '+player(defender)+' заберёт карты':
      current&&!hide?turnName+(turn===defender?' · выберите карту для защиты':table.length?' · подкиньте карту или пасуйте':' · выберите карту для атаки'):
      turn===defender?player(turn)+' отбивается':player(turn)+' атакует')
    const targets=current&&!hide?allowed.targets?.[selected]||[]:[]
    if(targets.length)el('Status').textContent=targets.length>1?'Выберите карту на столе, которую хотите отбить':'Нажмите на подсвеченную карту на столе'
    el('Players').replaceChildren(...roster.map((member,id)=>{
      const count=counts[id]
      const suffix=count%10===1 && count%100!==11?'карта':count%10>=2 && count%10<=4 && (count%100<12||count%100>14)?'карты':'карт'
      const item=node('li',member.name+(!local&&id===seat?' · Вы':''))
      item.append(node('span',!member.online?'вне сети':retired.includes(id)?'вышел':count+' '+suffix))
      if(id===turn&&!finished)item.setAttribute('aria-current','true')
      return item
    }))
    el('Table').replaceChildren(...table.map(({attack,defense},index)=>{
      const canCover=targets.includes(index)
      const pair=node(canCover?'button':'div','','durakPair')
      pair.dataset.attack=String(index)
      pair.append(card(attack))
      if(defense!==null)pair.append(card(defense))
      if(canCover){
        pair.type='button'
        pair.setAttribute('aria-label','Отбить '+Durak.label(attack)+' картой '+Durak.label(selected))
        pair.onclick=()=>action('cover',selected,index)
      } else {
        pair.setAttribute('role','group')
        pair.setAttribute('aria-label',Durak.label(attack)+(defense===null?' · открыта':' · отбита картой '+Durak.label(defense)))
      }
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
        if(!event.detail){
          const next=el('Table').querySelector('button')||el('Choices').querySelector('button')||
            el('Hand').querySelector('[data-card="'+value+'"]')
          next?.focus()
        }
      }
      el('Hand').append(button)
    }
    el('Choices').replaceChildren()
    if(current&&!hide)for(const kind of allowed.cards[selected]||[]){
      if(kind==='cover'&&targets.length>1)continue
      const label=kind==='cover'?'Отбить '+Durak.label(table[targets[0]].attack):verbs[kind]
      const button=node('button',label,'primary')
      button.type='button'
      button.onclick=()=>action(kind,selected,kind==='cover'?targets[0]:undefined)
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
  function leave(){
    if(host && !state && roomOptions(room)?.listed)roomDirectory.withdraw()
    chat?.reset(true)
    link?.stop()
  }
  function localNames(){
    const fields=el('Names')
    while(fields.children.length>Number(el('Count').value))fields.lastElementChild.remove()
    while(fields.children.length<Number(el('Count').value)){
      const id=fields.children.length
      const label=node('label','Игрок '+(id+1))
      const input=node('input','')
      input.maxLength=20
      input.placeholder='Ник'
      if(!id)input.value=playerName($('nickname').value)
      label.append(input)
      fields.append(label)
    }
  }
  function start(code,creator,onDevice){
    local=onDevice
    el('Room').hidden=local
    $('exit').onclick=back
    el('Resume').onclick=()=>{preparing=false;render()}
    el('Rules').onclick=()=>dialog(`<h2>Правила игры «Дурак»</h2>
      <p>В колоде 36 карт. Каждому раздают по шесть. Старшая карта той же масти бьёт младшую, козырь бьёт другую масть. Перетащите карту на стол или выберите её нажатием. Чтобы отбиться, нажмите на подсвеченную карту соперника. Карта, которой вы отбились, ляжет сверху со сдвигом вправо. Подкидывать можно карты того же достоинства, что уже есть на столе. За атаку можно подкинуть до шести карт, в пределах числа карт у отбивающегося в начале атаки.</p>
      <p><strong>Подкидной.</strong> Подкидывают все, кроме отбивающегося.</p>
      <p><strong>Подкидной соседями.</strong> Подкидывают только ближайшие оставшиеся игроки слева и справа от отбивающегося.</p>
      <p><strong>Переводной.</strong> Пока ни одна карта не отбита, можно положить карту того же достоинства и передать атаку следующему игроку по кругу, если ему хватает карт для защиты. Подкидывают все, кроме отбивающегося.</p>
      <p>Если отбились, начинается ваш ход. Если забрали карты, ходит следующий игрок. После атаки добирают карты до шести, начиная с атаковавшего. Проигрывает последний игрок с картами.</p>`)
    if(!local){
      const options=roomOptions(code)
      if(creator && options?.owner){
        mode=options.mode || 'standard'
        limit=options.limit || maxPlayers
      }
      try {connect(code,creator)}
      catch(error){
        console.error('Ошибка открытия комнаты «Дурака»',error)
        leave()
        el('StartOnline').hidden=el('Invite').hidden=true
        el('RoomStatus').textContent='Не удалось открыть комнату. Обновите страницу для повторного подключения.'
        el('Retry').hidden=false
        el('Retry').onclick=()=>location.reload()
      }
      return
    }
    el('Count').onchange=localNames
    localNames()
    el('Mode').replaceChildren(...Object.entries(modes).map(([value,label])=>new Option(label,value)))
    render()
  }
  el('Form').onsubmit=event=>{
    event.preventDefault()
    if(!local)return
    mode=el('Mode').value
    limit=Number(el('Count').value)
    roster=Array.from(el('Names').querySelectorAll('input'),(input,id)=>({
      name:playerName(input.value)||'Игрок '+(id+1),online:true
    }))
    startRound()
  }
  el('StartOnline').onclick=()=>{if(host&&!state&&roster.length>=2&&link?.ready())startRound()}
  el('Reveal').onclick=()=>{shown=true;render()}
  el('Take').onclick=()=>action('take')
  el('Pass').onclick=()=>action('pass')
  el('Again').onclick=()=>{
    if(local)startRound()
    else if(host)onlineVotes(0)
    else link.send(0,{type:'next',stamp})
  }
  el('Retry').onclick=el('Reconnect').onclick=()=>link.retry()
  $('durakCreate').onclick=()=>configureRoom('D')
  registerGame('D',{title,route:'durak',panel:'durakGame',rooms:true,maxPlayers,roomModes:modes,
    roomOwner:code=>roomOptions(code)?.owner,localMode:'local',localLabel:'На одном устройстве',start})
}

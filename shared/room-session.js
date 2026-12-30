// Wrap both connection paths without exposing game state to the transport.
function createRoomSession({code,title,chat,host,seat,guest,onState,onOpen,onMessage,onPeerName}){
  let link,manualInvite,reopenTimer,attempt=0
  const options=roomOptions(code)
  const state={guest,online:false,registered:false,error:''}
  const publish=host && options?.owner && options.listed
  let guestName='',advertised=false,leaving=false
  function send(data){
    if(state.online) link?.send(data)
  }
  function shareName(){
    send({type:'chat-profile',name:playerName($('nickname').value),fromCatalog:!!options?.fromCatalog})
    updateListing()
  }
  chat.bind(host,send)
  $('nickname').addEventListener('change',shareName)
  function updateListing(){
    if(!publish || leaving) return
    if(!state.registered || state.error || manualInvite || (state.guest && !state.online)){
      if(advertised) roomDirectory.withdraw()
      advertised=false
      return
    }
    const names=[playerName($('nickname').value) || 'Игрок 1']
    if(state.online) names.push(guestName || 'Игрок 2')
    advertised=roomDirectory.advertise(code,names,options.check)
    if(!advertised && $('roomVisibility')) $('roomVisibility').textContent='Каталог недоступен. Передайте приглашение другу.'
  }
  if(publish){
    window.addEventListener('pagehide',()=>roomDirectory.withdraw())
    window.addEventListener('pageshow',updateListing)
  }
  const notify=()=>{
    onState({...state,manual:!!manualInvite})
    updateListing()
  }
  const invite=()=>showInvite(code,title)

  function disconnect(){
    attempt++
    clearTimeout(reopenTimer)
    link?.stop()
    link=null
  }
  function connect(manual=false,incoming=null){
    disconnect()
    const current=attempt
    const active=()=>current===attempt
    manualInvite=null
    Object.assign(state,{online:false,registered:false,error:''})
    notify()
    const events={
      accept:token=>active() && typeof token==='string' && (!state.guest || state.guest===token),
      registered(){
        if(!active()) return
        state.registered=true
        notify()
        if(host && !state.online && !state.guest && !$('modal').open) invite()
      },
      open(token){
        if(!active()) return
        if(host && token) state.guest=token
        state.online=true
        state.error=''
        manualInvite=null
        closeConnectionDialog()
        notify()
        onOpen()
        shareName()
      },
      receive(data){
        if(!active() || !state.online) return
        if(data?.type==='chat-profile' || data?.type==='catalog-name'){
          const name=playerName(data.name)
          chat.setPeerName(name)
          onPeerName?.(name)
          if(publish && (data.fromCatalog===true || data.type==='catalog-name') && name!==guestName){
            guestName=name
            updateListing()
          }
          return
        }
        if(chat.receive(data)) return
        onMessage(data)
      },
      offline(){
        if(!active()) return
        state.online=false
        notify()
      },
      reconnect(){
        if(!active()) return
        clearTimeout(reopenTimer)
        reopenTimer=setTimeout(()=>connect(),1200)
      },
      error(reason){
        if(!active()) return
        const full=!host && reason===roomFullMessage
        state.error=!full && !host && keyRequired(code)?'Не удалось войти. Проверьте ключ и доступность комнаты. '+reason:reason
        state.online=false
        manualInvite=null
        closeConnectionDialog()
        notify()
        if(full) showFullRoom()
      }
    }
    if(keyRequired(code) && (!options?.address || !options.manualKey)){
      events.error('Введите ключ комнаты ещё раз.')
      return
    }
    if(!manual){
      link=connectRoom(options?.address || code,host,seat,events)
      return
    }
    try {
      link=directRoom(code,host,seat,events,options?.manualKey)
      state.error='Прямое соединение · '+code
      manualInvite=directInvite(code,host,link,incoming)
      notify()
    } catch {events.error('Прямое соединение недоступно в этом браузере.')}
  }

  return {
    connect,invite,
    send,
    openDirect(){if(!state.online) return manualInvite?manualInvite():connect(true)},
    leave(){
      leaving=true
      $('nickname').removeEventListener('change',shareName)
      if(publish){
        window.removeEventListener('pageshow',updateListing)
        roomDirectory.withdraw()
      }
      roomSettings(code).clear()
      if(state.online) link?.send({type:'leave'})
      disconnect()
    }
  }
}

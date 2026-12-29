// Wrap both connection paths without exposing game state to the transport.
function createRoomSession({code,title,host,seat,guest,onState,onOpen,onMessage}){
  let link,manualInvite,reopenTimer,attempt=0
  const options=roomOptions(code)
  const state={guest,online:false,registered:false,error:''}
  const publish=host && options?.owner && options.listed
  let guestName='',advertised=false,leaving=false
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
    $('nickname').addEventListener('change',updateListing)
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
        if(!host && options?.fromCatalog) link?.send({type:'catalog-name',name:playerName($('nickname').value)})
      },
      receive(data){
        if(!active()) return
        if(data?.type==='catalog-name'){
          if(publish && state.online && !guestName){
            guestName=playerName(data.name)
            updateListing()
          }
          return
        }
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
        state.error=!host && keyRequired(code)?'Не удалось войти. Проверьте ключ и доступность комнаты. '+reason:reason
        state.online=false
        manualInvite=null
        closeConnectionDialog()
        notify()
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
    send(data){if(state.online) link?.send(data)},
    openDirect(){if(!state.online) return manualInvite?manualInvite():connect(true)},
    leave(){
      leaving=true
      if(publish){
        $('nickname').removeEventListener('change',updateListing)
        window.removeEventListener('pageshow',updateListing)
        roomDirectory.withdraw()
      }
      roomSettings(code).clear()
      if(state.online) link?.send({type:'leave'})
      disconnect()
    }
  }
}

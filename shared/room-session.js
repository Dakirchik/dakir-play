// Wrap both connection paths without exposing game state to the transport.
function createRoomSession({code,title,host,seat,guest,onState,onOpen,onMessage}){
  let link,manualInvite,reopenTimer,attempt=0
  const state={guest,online:false,registered:false,error:''}
  const notify=()=>onState({...state,manual:!!manualInvite})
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
      },
      receive(data){if(active()) onMessage(data)},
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
        state.error=reason
        state.online=false
        manualInvite=null
        closeConnectionDialog()
        notify()
      }
    }
    if(!manual){
      link=connectRoom(code,host,seat,events)
      return
    }
    try {
      link=directRoom(code,host,seat,events)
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
      if(state.online) link?.send({type:'leave'})
      disconnect()
    }
  }
}

const roomFullMessage='Оба места в комнате заняты.'

// Only the creator claims a public room ID. A returning guest keeps a private seat token.
function cloudRoom(code,host,seat,events) {
  const name='dakir-play-v1-'+code
  const peer=new Peer(host?name:'dakir-guest-'+generate(16))
  let channel, closed=false, timer, lastSeen=Date.now()
  function stop(){
    closed=true
    clearTimeout(timer)
    clearInterval(heartbeat)
    peer.destroy()
  }
  function waitForConnection(){
    clearTimeout(timer)
    timer=setTimeout(()=>fail('Нет связи. Проверьте код комнаты и доступ к сети.'),12000)
  }
  function fail(reason,terminal=false){
    if(closed) return
    stop()
    events.error(reason,terminal)
  }
  function attach(conn){
    if(host && (channel?.open || !conn.metadata?.seat || !events.accept(conn.metadata.seat))){
      const reject=()=>{
        conn.send({type:'full'})
        setTimeout(()=>conn.close(),1200)
      }
      if(conn.open) reject()
      else conn.on('open',reject)
      return
    }
    const previous=channel
    channel=conn
    previous?.close()
    waitForConnection()
    // Confirm admission before either player can send chat or game actions.
    let confirmed=false
    function confirm(){
      if(confirmed || closed || channel!==conn) return
      confirmed=true
      clearTimeout(timer)
      lastSeen=Date.now()
      events.open(conn.metadata?.seat)
    }
    function opened(){
      if(host && !confirmed && !closed && channel===conn){
        conn.send({type:'welcome'})
        confirm()
      }
    }
    conn.on('open',opened)
    conn.on('data',data=>{
      if(closed || channel!==conn) return
      lastSeen=Date.now()
      if(!host && !confirmed && data?.type==='full') return fail(roomFullMessage,true)
      if(data?.type==='leave') return fail('Соперник вышел из комнаты.',true)
      if(!host && data?.type==='welcome') return confirm()
      // Earlier hosts send the game's initial snapshot without a welcome.
      if(!host && typeof data?.type==='string' && (data.type==='state' || data.type.endsWith('-state'))) confirm()
      if(confirmed && data?.type!=='ping') events.receive(data)
    })
    function lost(){
      if(closed || channel!==conn) return
      channel=null
      events.offline()
      if(!host) retry()
    }
    conn.on('close',lost)
    conn.on('error',lost)
    if(conn.open) opened()
  }
  function retry(){
    clearTimeout(timer)
    timer=setTimeout(()=>{
      if(!closed && !channel && !peer.disconnected) dial()
    },1800)
  }
  function dial(){
    attach(peer.connect(name,{reliable:true,metadata:{seat}}))
  }
  const heartbeat=setInterval(()=>{
    if(!channel?.open) return
    if(Date.now()-lastSeen>35000){
      channel.close()
      return
    }
    channel.send({type:'ping'})
  },5000)
  waitForConnection()
  peer.on('open',()=>{
    if(closed) return
    clearTimeout(timer)
    events.registered()
    if(!host && !channel) dial()
  })
  peer.on('connection',conn=>{
    if(closed) return conn.close()
    if(host) attach(conn)
    else conn.close()
  })
  peer.on('disconnected',()=>{
    if(!closed && !peer.destroyed) peer.reconnect()
  })
  peer.on('error',err=>{
    if(closed || channel?.open) return
    const reasons={
      'peer-unavailable':'Комната не найдена. Проверьте код и попросите друга открыть игру.',
      'unavailable-id':'Код уже занят. Создайте другую комнату.',
      'webrtc':'Устройства не смогли соединиться. Попробуйте другую сеть.',
      'browser-incompatible':'Откройте игру в современном браузере с WebRTC.'
    }
    fail(reasons[err.type] || 'Нет связи с сервисом комнат.',err.type==='unavailable-id')
  })
  return {stop,send(data){if(channel?.open) channel.send(data)}}
}

// Both sides must be able to find each other even when only one network blocks PeerJS.
// Wait for the first successful channel and stop the other discovery route.
function connectRoom(code,host,seat,events){
  let cloud,backup,active,closed=false,delay,timeout
  function stop(){
    if(closed) return
    closed=true
    clearTimeout(delay)
    clearTimeout(timeout)
    cloud?.stop()
    backup?.stop()
  }
  function fail(reason){
    if(closed) return
    stop()
    events.error(reason)
  }
  function route(kind){
    return {
      accept:token=>!closed && (!active || active===kind) && events.accept(token),
      open(token){
        if(closed || active && active!==kind) return
        clearTimeout(timeout)
        clearTimeout(delay)
        active=kind
        if(kind==='cloud') backup?.stop()
        else cloud?.stop()
        events.open(token)
      },
      receive(data){if(!closed && active===kind) events.receive(data)},
      offline(){
        if(closed || active!==kind) return
        events.offline()
        // Restart discovery on both routes when the other tab reloads.
        stop()
        events.reconnect()
      },
      registered(){},
      error(reason,terminal=false){
        if(closed) return
        if(terminal || active===kind) return fail(reason)
        if(kind==='cloud') cloud=null
        else backup=null
        if(!active && kind==='cloud') startBackup()
        if(!cloud && !backup) fail('Нет связи. Проверьте сеть и повторите попытку.')
      }
    }
  }
  function startBackup(){
    if(closed || active || backup) return
    clearTimeout(delay)
    if(!window.PlayDiscovery || !window.crypto?.subtle){
      if(!cloud) fail('Не удалось подключиться. Попробуйте открыть игру по HTTPS в Chrome или Safari.')
      return
    }
    try {backup=discoveryRoom(code,host,seat,route('backup'))}
    catch {if(!cloud) fail('Не удалось подключиться. Проверьте доступ к сети.')}
  }
  const link={
    stop,
    send(data){
      if(active==='cloud') cloud?.send(data)
      if(active==='backup') backup?.send(data)
    }
  }
  // The invitation only needs the locally generated room code.
  queueMicrotask(()=>{
    if(closed) return
    events.registered()
    if(!host) timeout=setTimeout(()=>fail('Друг пока не найден. Проверьте код и нажмите «Переподключиться».'),23000)
    if(window.Peer){
      try {cloud=cloudRoom(code,host,seat,route('cloud'))} catch {}
    }
    if(!cloud) startBackup()
    else delay=setTimeout(startBackup,host?1800:3000)
  })
  return link
}

// Trystero publishes encrypted WebRTC connection details via Nostr.
// Only the two accepted peers exchange game messages, on their data channel.
function discoveryRoom(code,host,seat,events){
  const room=PlayDiscovery.joinRoom({
    appId:'dakir-play-v1',password:code,identity:'none',maxReceiveBytes:32768,
    relayConfig:{redundancy:3,warnOnRelayFailure:false}
  },code)
  const action=room.makeAction('game')
  let partner=null,closed=false
  function stop(){
    if(closed) return
    closed=true
    room.leave().catch(()=>{})
  }
  function sendTo(id,data){
    if(closed) return
    action.send(data,{target:id}).catch(()=>{
      if(!closed && id===partner) events.offline()
    })
  }
  function fail(reason){
    stop()
    events.error(reason,true)
  }
  room.onPeerJoin(({peerId})=>{
    if(!host && !partner) sendTo(peerId,{type:'join',seat})
  })
  action.onMessage((data,{peerId})=>{
    if(closed || !data) return
    if(host && data.type==='join'){
      if((partner && partner!==peerId) || !events.accept(data.seat)){
        sendTo(peerId,{type:'full'})
        return
      }
      partner=peerId
      sendTo(peerId,{type:'welcome'})
      events.open(data.seat)
      return
    }
    if(!host && !partner){
      if(data.type==='full') return fail(roomFullMessage)
      if(data.type!=='welcome') return
      partner=peerId
      events.open()
      return
    }
    if(peerId!==partner) return
    if(data.type==='leave') return fail('Соперник вышел из комнаты.')
    events.receive(data)
  })
  room.onPeerLeave(({peerId})=>{
    if(!closed && partner===peerId) events.offline()
  })
  return {stop,send(data){if(partner) sendTo(partner,data)}}
}



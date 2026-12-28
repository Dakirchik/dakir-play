// Only the creator claims a public room ID. A returning guest keeps a private seat token.
function connectRoom(code,host,seat,events) {
  const name='dakir-play-v1-'+code
  const peer=new Peer(host?name:'dakir-guest-'+seat+'-'+Date.now())
  let channel, closed=false, timer, lastSeen=Date.now()
  function stop(){
    closed=true
    clearTimeout(timer)
    clearInterval(heartbeat)
    peer.destroy()
  }
  function waitForConnection(){
    clearTimeout(timer)
    timer=setTimeout(()=>fail('Нет связи. Проверьте код комнаты и доступ к сети.',true),12000)
  }
  function fail(reason,canPair=false){
    if(closed) return
    stop()
    events.error(reason,canPair)
  }
  function attach(conn){
    if(host && (!conn.metadata?.seat || !events.accept(conn.metadata.seat))){
      conn.on('open',()=>conn.send({type:'full'}))
      setTimeout(()=>conn.close(),1200)
      return
    }
    const previous=channel
    channel=conn
    previous?.close()
    waitForConnection()
    conn.on('open',()=>{
      if(closed || channel!==conn) return
      clearTimeout(timer)
      lastSeen=Date.now()
      events.open(conn.metadata?.seat)
    })
    conn.on('data',data=>{
      if(closed || channel!==conn) return
      lastSeen=Date.now()
      if(data?.type==='full') return fail('Оба места в комнате заняты.')
      if(data?.type==='leave') return fail('Соперник вышел из комнаты.')
      if(data?.type!=='ping') events.receive(data)
    })
    function lost(){
      if(closed || channel!==conn) return
      channel=null
      events.offline()
      if(!host) retry()
    }
    conn.on('close',lost)
    conn.on('error',lost)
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
    fail(reasons[err.type] || 'Нет связи с PeerJS. Попробуйте прямое соединение.',!['peer-unavailable','unavailable-id','browser-incompatible'].includes(err.type))
  })
  return {stop,send(data){if(channel?.open) channel.send(data)}}
}



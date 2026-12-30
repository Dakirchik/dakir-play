function durakSession({address,host,token,name,limit,change,receive}){
  const prefix='dakir-play-durak-v1-'
  const members=host?[{token,name,connection:null,online:true}]:[]
  let server,locked=false,closed=false,retry,waiting,backupTimer
  let peer,group,attempting=false
  const routes=new Map()
  function report(message){
    if(!closed) change(message)
  }
  function send(connection,payload){
    if(connection?.open) connection.send(payload)
  }
  function roster(){
    return members.map(({name:memberName,online})=>({name:memberName,online}))
  }
  function reject(connection,message){
    send(connection,{type:'error',message})
    setTimeout(()=>connection.close(),500)
  }
  // Both transports use the same seats and only the host sends private views.
  function accept(connection,details){
    if(closed||!connection.open)return connection.close()
    if(typeof details?.token!=='string'||!/^[A-HJ-NP-Z2-9]{24}$/.test(details.token))
      return reject(connection,'Недействительное приглашение.')
    let seat=members.findIndex(member=>member.token===details.token)
    if(seat===0 || seat<0&&(locked||members.length>=limit))return reject(connection,'Свободных мест в комнате нет.')
    if(seat<0){
      seat=members.length
      members.push({token:details.token,name:playerName(details.name)||'Игрок '+(seat+1),online:false})
    }
    const member=members[seat]
    const previous=member.connection
    member.name=playerName(details.name)||member.name
    member.connection=connection
    member.online=true
    previous?.close()
    send(connection,{type:'seat',seat})
    report('')
    const disconnected=()=>{
      if(closed||member.connection!==connection)return
      member.connection=null
      if(locked) member.online=false
      else {
        members.splice(members.indexOf(member),1)
        members.forEach((current,id)=>send(current.connection,{type:'seat',seat:id}))
      }
      report('')
    }
    connection.onClose=disconnected
    connection.onData=data=>{
      if(!closed&&member.online&&member.connection===connection)receive(data,members.indexOf(member))
    }
  }
  function attach(connection){
    clearTimeout(retry)
    server=connection
    let joined=false
    connection.onData=data=>{
      if(closed||server!==connection)return
      if(data?.type==='error'){
        attempting=false
        clearTimeout(waiting)
        clearTimeout(retry)
        report(data.message)
        return
      }
      if(data?.type==='seat'){
        joined=true
        attempting=false
        clearTimeout(waiting)
        clearTimeout(backupTimer)
        report('')
      }
      receive(data)
    }
    connection.onClose=()=>{
      if(closed||server!==connection)return
      server=null
      if(!joined){
        // A failed dial must not tear down discovery while it is still looking.
        if(attempting)startBackup()
        return
      }
      clearTimeout(waiting)
      clearTimeout(retry)
      attempting=true
      report('Связь прервалась. Переподключаемся…')
      retry=setTimeout(restart,2500)
    }
  }
  function direct(channel){
    const connection={
      get open(){return channel.open},
      send:data=>channel.send(data),
      close:()=>channel.close()
    }
    channel.on('data',data=>connection.onData?.(data))
    channel.on('close',()=>connection.onClose?.())
    channel.on('error',()=>connection.onClose?.())
    return connection
  }
  function startBackup(){
    clearTimeout(backupTimer)
    if(closed || group || (!host && (server?.open || !attempting)))return
    if(!window.PlayDiscovery || !window.crypto?.subtle){
      if(!host || !peer?.open)report('Нет связи. Проверьте сеть и откройте игру по HTTPS.')
      return
    }
    try {
      const current=PlayDiscovery.joinRoom({
        appId:'dakir-play-durak-v1',password:address,identity:'none',maxReceiveBytes:32768,
        relayConfig:{redundancy:3,warnOnRelayFailure:false}
      },address)
      group=current
      const action=current.makeAction('durak')
      function route(id){
        const connection={
          open:true,
          send(data){
            action.send(data,{target:id}).catch(()=>connection.close())
          },
          close(){
            if(!connection.open)return
            connection.open=false
            routes.delete(id)
            connection.onClose?.()
          }
        }
        routes.set(id,connection)
        return connection
      }
      current.onPeerJoin(({peerId})=>{
        if(group!==current || closed)return
        const connection=routes.get(peerId) || route(peerId)
        if(host)connection.send({type:'host'})
        else if(!server?.open)connection.send({type:'find'})
      })
      action.onMessage((data,{peerId})=>{
        if(group!==current || closed || !data)return
        const connection=routes.get(peerId)
        if(!connection)return
        if(host && data.type==='find')return connection.send({type:'host'})
        if(!host && data.type==='host' && !server?.open && attempting){
          const pending=server
          attach(connection)
          pending?.close()
          connection.send({type:'join',token,name})
          return
        }
        if(host && data.type==='join' && !connection.onData)return accept(connection,data)
        connection.onData?.(data)
      })
      current.onPeerLeave(({peerId})=>{
        if(current===group)routes.get(peerId)?.close()
      })
      if(host)report('')
    } catch {
      stopBackup()
      if(!host || !peer?.open)report('Нет связи. Проверьте сеть и повторите попытку.')
    }
  }
  function stopBackup(){
    const previous=group
    group=null
    for(const connection of routes.values())connection.open=false
    routes.clear()
    previous?.leave().catch(()=>{})
  }
  function start(){
    if(closed)return
    if(!host){
      attempting=true
      waiting=setTimeout(()=>{
        if(attempting)report('Ведущий пока недоступен. Проверьте код комнаты.')
      },23000)
    }
    try {
      const current=host?new Peer(prefix+address):new Peer()
      peer=current
      if(host)current.on('connection',channel=>{
        channel.on('open',()=>accept(direct(channel),channel.metadata))
      })
      current.on('open',()=>{
        if(closed || peer!==current)return
        if(host)return report('')
        if(server || !attempting)return
        try {
          const channel=current.connect(prefix+address,{reliable:true,metadata:{token,name}})
          attach(direct(channel))
        } catch {startBackup()}
      })
      current.on('error',error=>{
        if(closed || peer!==current || !host && server?.open)return
        if(host && error.type==='unavailable-id')return report('Код комнаты уже занят. Создайте другую комнату.')
        startBackup()
      })
      current.on('disconnected',()=>{
        if(closed || peer!==current)return
        startBackup()
        if(!current.destroyed && current.disconnected){
          try {current.reconnect()} catch {startBackup()}
        }
      })
      // A host must be discoverable even when only a guest cannot reach PeerJS.
      backupTimer=setTimeout(startBackup,host?1800:3000)
    } catch {startBackup()}
  }
  function stopRoutes(){
    clearTimeout(waiting)
    clearTimeout(retry)
    clearTimeout(backupTimer)
    server=null
    stopBackup()
    const previous=peer
    peer=null
    previous?.destroy()
  }
  function restart(){
    if(closed)return
    if(host && members.some(m=>m.connection?.open)){
      startBackup()
      return
    }
    stopRoutes()
    report('Подключение…')
    start()
  }
  queueMicrotask(start)
  return {
    lock(){locked=true},
    ready(){return !!(peer?.open || group)},
    rename(seat,value){
      const label=playerName(value)
      if(!host||locked||!label||!members[seat]||members[seat].name===label)return
      members[seat].name=label
      report('')
    },
    roster,
    send(seat,payload){send(host?members[seat]?.connection:server,payload)},
    retry:restart,
    stop(){closed=true;stopRoutes()}
  }
}

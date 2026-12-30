function durakSession({address,host,token,name,limit,change,receive}){
  const prefix='dakir-play-durak-v1-'
  const peer=host?new Peer(prefix+address):new Peer()
  const members=host?[{token,name,connection:null,online:true}]:[]
  let server,locked=false,closed=false,retry,waiting,attempt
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
  function accept(connection){
    connection.on('open',()=>{
      if(closed)return connection.close()
      const details=connection.metadata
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
      member.connection=connection
      member.online=true
      previous?.close()
      send(connection,{type:'seat',seat})
      report('')
      const disconnected=()=>{
        if(closed||member.connection!==connection)return
        if(locked) member.online=false
        else {
          members.splice(members.indexOf(member),1)
          members.forEach((current,id)=>send(current.connection,{type:'seat',seat:id}))
        }
        report('')
      }
      connection.on('close',disconnected)
      connection.on('error',disconnected)
      connection.on('data',data=>{
        if(!closed&&member.online&&member.connection===connection)receive(data,members.indexOf(member))
      })
    })
  }
  function connect(){
    if(closed||host||!peer.open||server?.open)return
    clearTimeout(waiting)
    const connection=peer.connect(prefix+address,{reliable:true,metadata:{token,name}})
    server=connection
    waiting=setTimeout(()=>{if(server===connection&&!connection.open)report('Ведущий пока недоступен. Проверьте код комнаты.')},12000)
    connection.on('data',data=>{
      if(closed||server!==connection)return
      if(data?.type==='error'){
        clearTimeout(waiting)
        clearTimeout(retry)
        attempt=0
        report(data.message)
        return
      }
      if(data?.type==='seat'){
        clearTimeout(waiting)
        attempt=0
        report('')
      }
      receive(data)
    })
    connection.on('close',()=>{
      clearTimeout(waiting)
      if(closed||server!==connection||!attempt)return
      report('Связь прервалась. Переподключаемся…')
      retry=setTimeout(connect,2500)
    })
    connection.on('error',()=>{if(!closed&&server===connection)report('Нет связи с ведущим. Попробуйте ещё раз.')})
  }
  if(host)peer.on('connection',accept)
  peer.on('open',()=>{
    if(host)report('')
    else {attempt=1;connect()}
  })
  peer.on('error',error=>{
    clearTimeout(waiting)
    if(error.type==='peer-unavailable')report('Комната пока недоступна. Проверьте приглашение.')
    else report('Нет связи с сервером подключения. Попробуйте ещё раз.')
  })
  peer.on('disconnected',()=>{
    if(!closed&&!peer.destroyed)peer.reconnect()
  })
  return {
    lock(){locked=true},
    ready(){return peer.open},
    roster,
    send(seat,payload){send(host?members[seat]?.connection:server,payload)},
    retry(){attempt=1;connect()},
    stop(){closed=true;clearTimeout(retry);clearTimeout(waiting);peer.destroy()}
  }
}

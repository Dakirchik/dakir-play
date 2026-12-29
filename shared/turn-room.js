// Shared room transport for deterministic, turn-based games.
function createTurnRoom({prefix,title,storage,empty,play,canPlay,replay,winner,renderBoard,resultText,scoreLine,cooperative=false,peerName="Соперник",turnText}){
const result=gameResult()
const chat=createRoomChat(prefix,peerName)
const element=suffix=>$(prefix+suffix)
let game=empty(),room,host,local,seat,guest,session,savedRoom,error,ready,online,pending,registered
let round=1,rematch=[false,false],manualInvite
const player=()=>host?0:1
const finished=()=>winner(game)!==undefined

function save(){
  savedRoom?.write({host,seat,guest,round,rematch,first:game.first,moves:game.moves})
}
function snapshot(){
  if(!local && host && online) session.send({type:prefix+'-state',round,rematch,first:game.first,moves:game.moves})
}
function render(){
  const done=finished()
  const enabled=(local || online && ready && game.turn===player()) && !pending && !done
  renderBoard(game,enabled,local,player(),{connected:online && ready,pending})
  chat.setConnected(online && ready)
  element('Room').hidden=local
  element('Connection').textContent=error || (online && ready?peerName+' подключён':online || !registered?'Подключение…':guest?peerName+' вне сети':host?'Комната '+room:'Подключение к комнате '+room+'…')
  element('Invite').hidden=local || !host || online || !registered || !!error || !!guest
  element('Retry').hidden=local || online || !(error || guest)
  element('Direct').hidden=local || online || (!error && !manualInvite)
  const incoming=!local && online && ready && !rematch[player()] && rematch[1-player()]
  showRestartPrompt(incoming?(peerName+(done?' предлагает реванш.':' предлагает начать новую игру.')):null,confirmRematch)
  const restart=element('Restart')
  restart.hidden=done || incoming
  restart.disabled=!local && (!online || !ready || rematch[player()])
  restart.textContent=!local && rematch[player()]?'Ждём подтверждения':
    !local && rematch[1-player()]?'Принять перезапуск':'Новая игра'
  element('Again').hidden=!done
  element('Again').disabled=!local && (!online || !ready || rematch[player()])
  element('Again').textContent=incoming?'Принять реванш':!local && rematch[player()]?'Ждём ответ':'Сыграть ещё'
  const victor=winner(game)
  element('Status').textContent=done?(resultText?resultText(game):victor===null?'Ничья':local?'Победил игрок '+(victor+1):victor===player()?'Победа':'Поражение'):
    local?'Ходит игрок '+(game.turn+1):!online || !ready?'Ждём соединения':pending?'Передаём ход…':turnText?turnText(game,player()):game.turn===player()?'Ваш ход':'Ход соперника'
  if(done){
    const victory=victor!==null && (local || victor===player() || cooperative)
    const detail=scoreLine?title+' · '+scoreLine(game):title
    const again=element('Again')
    result(true,element('Status').textContent,detail,confirmRematch,again.disabled,again.textContent,victory)
  } else result(false)
  save()
}
function choose(id){
  if(finished() || !canPlay(game,id)) return false
  if(!local && (!online || !ready || pending || game.turn!==player())) return false
  if(local || host){
    if(!play(game,id)) return false
    snapshot()
  } else {
    pending=true
    session.send({type:prefix+'-move',round,index:game.moves.length,id})
  }
  render()
  return true
}
function nextRound(){
  round++
  game=empty(1-game.first,round)
  rematch=[false,false]
  pending=false
}
function requestRematch(who){
  rematch[who]=true
  if(rematch.every(Boolean)) nextRound()
  snapshot()
  render()
}
function receive(data){
  if(!online || !data) return
  if(data.type===prefix+'-chat'){
    const text=roomChatMessage(data.text)
    if(text) chat.receive(text,false)
    return
  }
  if(host){
    if(data.type===prefix+'-ready'){
      ready=true
      snapshot()
      render()
      return
    }
    if(!ready) return
    if(data.round!==round) return snapshot()
    if(data.type===prefix+'-move'){
      if(!finished() && game.turn===1 && data.index===game.moves.length) play(game,data.id)
      snapshot()
      render()
    } else if(data.type===prefix+'-again') requestRematch(1)
  } else if(data?.type===prefix+'-state' && Number.isSafeInteger(data.round) && data.round>=round){
    const incoming=replay(data.first,data.moves,data.round)
    if(!incoming || !Array.isArray(data.rematch) || data.rematch.length!==2 ||
        !data.rematch.every(value=>typeof value==='boolean')) return
    if(data.round===round && game.moves.some((id,i)=>incoming.moves[i]!==id)) return
    game=incoming
    round=data.round
    rematch=data.rematch
    pending=false
    ready=true
    render()
  }
}
function start(code,creator,sharedDevice,offer){
  room=code
  host=creator
  local=sharedDevice
  game=empty()
  round=1
  rematch=[false,false]
  seat=generate(24)
  guest=null
  ready=online=pending=false
  error=''
  savedRoom=local?null:gameSave(storage+room,'session')
  chat.reset(local)
  if(!local){
    const saved=savedRoom.read()
    const previous=saved?.host===host && replay(saved.first,saved.moves,saved.round)
    if(previous){
      game=previous
      ;({seat,guest,round,rematch}=saved)
    }
    save()
    session=createRoomSession({
      code:room,title,host,seat,guest,onMessage:receive,
      onState(next){
        if(!next.online) ready=pending=false
        ;({guest,online,registered,error,manual:manualInvite}=next)
        render()
      },
      onOpen(){
        if(host) snapshot()
        else session.send({type:prefix+'-ready',round})
      }
    })
    session.connect(!!offer,offer)
  }
  const firstLabel=element('First'),secondLabel=element('Second')
  if(firstLabel && secondLabel){
    firstLabel.textContent=local?'Игрок 1':host?'Вы':peerName
    secondLabel.textContent=local?'Игрок 2':host?peerName:'Вы'
  }
  $('exit').onclick=()=>{
    if(!local) session.leave()
    location.assign(gameUrl())
  }
  render()
}
element('Invite').onclick=()=>session.invite()
element('Retry').onclick=()=>session.connect()
element('Direct').onclick=()=>session.openDirect()
function confirmRematch(){
  if(!local && (!online || !ready || rematch[player()])) return
  if(local){nextRound();render()}
  else if(host) requestRematch(0)
  else {
    rematch[1]=true
    session.send({type:prefix+'-again',round})
    render()
  }
}
element('Again').onclick=()=>{
  if(finished()) confirmRematch()
}
element('Restart').onclick=()=>{
  if(finished() || !local && (!online || !ready || rematch[player()])) return
  const requestedRound=round
  confirmGameRestart({local,accepting:!local && rematch[1-player()],confirm(){
    if(round===requestedRound && !finished()) confirmRematch()
  }})
}
chat.bind(value=>{
  const text=roomChatMessage(value)
  if(!online || !ready || !text) return false
  session.send({type:prefix+'-chat',text})
  chat.receive(text,true)
  return true
})
return {start,choose}
}

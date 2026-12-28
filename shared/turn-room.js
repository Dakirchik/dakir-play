// Shared room transport for deterministic, turn-based games.
function createTurnRoom({prefix,title,storage,empty,play,canPlay,replay,winner,renderBoard,resultText,onChat}){
const element=suffix=>$(prefix+suffix)
let game=empty(),room,host,local,seat,guest,link,reconnectTimer,error,ready,online,pending,registered
let round=1,rematch=[false,false],manualInvite
const player=()=>host?0:1
const finished=()=>winner(game)!==undefined

function save(){
  if(!room) return
  try {sessionStorage.setItem(storage+room,JSON.stringify({host,seat,guest,round,rematch,first:game.first,moves:game.moves}))} catch {}
}
function snapshot(){
  if(!local && host && online) link.send({type:prefix+'-state',round,rematch,first:game.first,moves:game.moves})
}
function render(){
  const done=finished()
  const enabled=(local || online && ready && game.turn===player()) && !pending && !done
  renderBoard(game,enabled,local,player(),{connected:online && ready,pending})
  element('Room').hidden=local
  element('Connection').textContent=error || (online?'Соперник подключён':!registered?'Подключение…':guest?'Соперник вне сети':host?'Комната '+room:'Подключение к комнате '+room+'…')
  element('Invite').hidden=local || !host || online || !registered || !!error || !!guest
  element('Retry').hidden=local || online || !(error || guest)
  element('Direct').hidden=local || online || (!error && !manualInvite)
  const incoming=!local && online && ready && !rematch[player()] && rematch[1-player()]
  showRestartPrompt(incoming?(done?'Соперник предлагает реванш.':'Соперник предлагает начать новую игру.'):null,confirmRematch)
  const restart=element('Restart')
  restart.hidden=done || incoming
  restart.disabled=!local && (!online || !ready || rematch[player()])
  restart.textContent=!local && rematch[player()]?'Ждём подтверждения':
    !local && rematch[1-player()]?'Принять перезапуск':'Новая игра'
  element('Again').hidden=!done || incoming
  element('Again').disabled=!local && (!online || rematch[player()])
  element('Again').textContent=!local && rematch[player()]?'Ждём ответ':'Сыграть ещё'
  const victor=winner(game)
  element('Status').textContent=done?(resultText?resultText(game):victor===null?'Ничья':local?'Победил игрок '+(victor+1):victor===player()?'Победа':'Поражение'):
    local?'Ходит игрок '+(game.turn+1):!online || !ready?'Ждём соединения':pending?'Передаём ход…':game.turn===player()?'Ваш ход':'Ход соперника'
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
    link.send({type:prefix+'-move',round,index:game.moves.length,id})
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
  if(onChat && data.type===prefix+'-chat'){
    if(typeof data.text==='string' && data.text.length<=280 && data.text.trim()) onChat(data.text.trim(),false)
    return
  }
  if(host){
    if(data?.round!==round) return snapshot()
    if(data.type===prefix+'-move'){
      if(!finished() && game.turn===1 && data.index===game.moves.length) play(game,data.id)
      snapshot()
      render()
    } else if(data.type===prefix+'-again') requestRematch(1)
    else if(data.type===prefix+'-ready') snapshot()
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
function connect(manual=false,incoming=null){
  clearTimeout(reconnectTimer)
  link?.stop()
  manualInvite=null
  ready=false
  online=registered=false
  pending=false
  error=''
  const events={
    accept:token=>typeof token==='string' && (!guest || token===guest),
    registered(){
      registered=true
      render()
      if(host && !online && !guest && !$('modal').open) showInvite(room,title)
    },
    open(token){
      if(host && token) guest=token
      ready=host
      online=true
      manualInvite=null
      error=''
      closeConnectionDialog()
      if(host) snapshot()
      else link.send({type:prefix+'-ready',round})
      render()
    },
    receive,
    offline(){online=false;pending=false;render()},
    reconnect(){reconnectTimer=setTimeout(()=>connect(),1200)},
    error(reason){
      online=false
      pending=false
      manualInvite=null
      error=reason
      if($('url') || $('pairStatus')) $('modal').close()
      render()
    }
  }
  if(manual){
    try {
      link=directRoom(room,host,seat,events)
      error='Прямое соединение · '+room
      manualInvite=directInvite(room,host,link,incoming)
    } catch {events.error('Прямое соединение недоступно в этом браузере.')}
  } else link=connectRoom(room,host,seat,events)
  render()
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
  if(!local){
    try {
      const saved=JSON.parse(sessionStorage.getItem(storage+room))
      const previous=saved?.host===host && replay(saved.first,saved.moves,saved.round)
      if(previous){
        game=previous
        ;({seat,guest,round,rematch}=saved)
      }
    } catch {}
    save()
    connect(!!offer,offer)
  }
  element('First').textContent=local?'Игрок 1':host?'Вы':'Соперник'
  element('Second').textContent=local?'Игрок 2':host?'Соперник':'Вы'
  $('exit').onclick=()=>{
    clearTimeout(reconnectTimer)
    if(online) link?.send({type:'leave'})
    link?.stop()
    location.assign(gameUrl())
  }
  render()
}
element('Invite').onclick=()=>showInvite(room,title)
element('Retry').onclick=()=>connect()
element('Direct').onclick=()=>manualInvite?manualInvite():connect(true)
function confirmRematch(){
  if(!local && (!online || rematch[player()])) return
  if(local){nextRound();render()}
  else if(host) requestRematch(0)
  else {
    rematch[1]=true
    link.send({type:prefix+'-again',round})
    render()
  }
}
element('Again').onclick=()=>{
  if(finished()) confirmRematch()
}
element('Restart').onclick=()=>{
  if(finished() || !local && (!online || !ready || rematch[player()])) return
  const accepting=!local && rematch[1-player()]
  const message=local?'Текущая партия завершится.':accepting?'Соперник уже согласился. Текущая партия завершится.':'Текущая партия завершится после подтверждения соперника.'
  dialog('<h2>Начать новую игру?</h2><p>'+message+'</p><button class="primary" id="turnConfirmRestart">Подтвердить</button>')
  const requestedRound=round
  $('turnConfirmRestart').onclick=()=>{
    $('modal').close()
    if(round===requestedRound && !finished()) confirmRematch()
  }
}
function sendChat(value){
  const text=value.trim()
  if(!onChat || !online || !ready || !text || text.length>280) return false
  link.send({type:prefix+'-chat',text})
  onChat(text,true)
  return true
}
return {start,choose,sendChat}
}

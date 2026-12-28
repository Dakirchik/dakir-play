{
const side=4
const grid=side*2+1
const maxEdges=2*side*(side+1)
const storage='squares-'
const board=$('squaresBoard')
const edges=new Map(),boxes=new Map(),borders=new Map()
const scores=[$('squaresScore0'),$('squaresScore1')]
const number=(x,y)=>y*grid+x

for(let y=0;y<grid;y++) for(let x=0;x<grid;x++){
  const id=number(x,y)
  const isBox=x%2 && y%2
  const isEdge=(x+y)%2
  const node=document.createElement(isEdge?'button':'span')
  node.style.gridArea=(y+1)+' / '+(x+1)
  if(isEdge){
    node.type='button'
    node.className='squaresEdge '+(x%2?'horizontal':'vertical')
    const row=Math.floor(y/2)+1,col=Math.floor(x/2)+1
    node.setAttribute('aria-label',(x%2?'Горизонтальное':'Вертикальное')+' ребро, ряд '+row+', столбец '+col)
    node.onclick=()=>choose(id)
    edges.set(id,node)
  } else if(isBox){
    node.className='squaresBox'
    node.setAttribute('aria-hidden','true')
    boxes.set(id,node)
    borders.set(id,[id-grid,id+grid,id-1,id+1])
  } else {
    node.className='squaresDot'
    node.setAttribute('aria-hidden','true')
  }
  board.append(node)
}

function empty(first=0){
  return {first,turn:first,moves:[],edges:new Map(),boxes:new Map(),score:[0,0]}
}
function play(game,id){
  if(!edges.has(id) || game.edges.has(id)) return false
  const player=game.turn
  game.moves.push(id)
  game.edges.set(id,player)
  let earned=0
  for(const [box,sides] of borders){
    if(sides.includes(id) && sides.every(edge=>game.edges.has(edge))){
      game.boxes.set(box,player)
      earned++
    }
  }
  game.score[player]+=earned
  if(!earned) game.turn=1-player
  return true
}
function replay(first,moves){
  if((first!==0 && first!==1) || !Array.isArray(moves) || moves.length>maxEdges) return null
  const game=empty(first)
  for(const id of moves) if(!play(game,id)) return null
  return game
}
let game=empty(),room,host,local,seat,guest,link,reconnectTimer,error,ready,online,pending,registered
let round=1,rematch=[false,false],manualInvite
const player=()=>host?0:1
const finished=()=>game.moves.length===maxEdges

function save(){
  if(!room) return
  try {sessionStorage.setItem(storage+room,JSON.stringify({host,seat,guest,round,rematch,first:game.first,moves:game.moves}))} catch {}
}
function snapshot(){
  if(!local && host && online) link.send({type:'squares-state',round,rematch,first:game.first,moves:game.moves})
}
function render(){
  const done=finished()
  const enabled=(local || online && ready && game.turn===player()) && !pending && !done
  for(const [id,node] of edges){
    const owner=game.edges.get(id)
    node.dataset.owner=owner??''
    node.setAttribute('aria-disabled',String(owner!==undefined || !enabled))
  }
  for(const [id,node] of boxes){
    const owner=game.boxes.get(id)
    node.dataset.owner=owner??''
    node.textContent=owner===undefined?'':owner+1
  }
  for(const [i,node] of scores.entries()){
    node.textContent=game.score[i]
    node.parentElement.classList.toggle('active',!done && game.turn===i)
  }
  $('squaresRoom').hidden=local
  $('squaresConnection').textContent=error || (online?'Соперник подключён':!registered?'Подключение…':guest?'Соперник вне сети':host?'Комната '+room:'Подключение к комнате '+room+'…')
  $('squaresInvite').hidden=local || !host || online || !registered || !!error || !!guest
  $('squaresRetry').hidden=local || online || !(error || guest)
  $('squaresDirect').hidden=local || online || (!error && !manualInvite)
  $('squaresAgain').hidden=!done
  $('squaresAgain').disabled=!local && (!online || rematch[player()])
  $('squaresAgain').textContent=!local && rematch[player()]?'Ждём ответ':'Сыграть ещё'
  const winner=game.score[0]>game.score[1]?0:1
  $('squaresStatus').textContent=done?(game.score[0]===game.score[1]?'Ничья':local?'Победил игрок '+(winner+1):winner===player()?'Победа':'Поражение'):
    local?'Ходит игрок '+(game.turn+1):!online || !ready?'Ждём соединения':pending?'Передаём ход…':game.turn===player()?'Ваш ход':'Ход соперника'
  save()
}
function choose(id){
  if(finished() || game.edges.has(id)) return
  if(!local && (!online || !ready || pending || game.turn!==player())) return
  if(local || host){
    if(play(game,id)){snapshot();render()}
  } else {
    pending=true
    link.send({type:'squares-move',round,index:game.moves.length,id})
    render()
  }
}
function nextRound(){
  round++
  game=empty(1-game.first)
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
  if(!online) return
  if(host){
    if(data?.round!==round) return snapshot()
    if(data.type==='squares-move'){
      if(!finished() && game.turn===1 && data.index===game.moves.length) play(game,data.id)
      snapshot()
      render()
    } else if(data.type==='squares-again' && finished()) requestRematch(1)
    else if(data.type==='squares-ready') snapshot()
  } else if(data?.type==='squares-state' && Number.isSafeInteger(data.round) && data.round>=round){
    const incoming=replay(data.first,data.moves)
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
      if(host && !guest && !$('modal').open) showInvite(room,'Квадраты')
    },
    open(token){
      if(host && token) guest=token
      ready=host
      online=true
      manualInvite=null
      error=''
      if($('url') || $('pairStatus') || $('cameraText')) $('modal').close()
      if(host) snapshot()
      else link.send({type:'squares-ready',round})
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
      const previous=saved?.host===host && replay(saved.first,saved.moves)
      if(previous){
        game=previous
        ;({seat,guest,round,rematch}=saved)
      }
    } catch {}
    save()
    connect(!!offer,offer)
  }
  $('squaresFirst').textContent=local?'Игрок 1':host?'Вы':'Соперник'
  $('squaresSecond').textContent=local?'Игрок 2':host?'Соперник':'Вы'
  $('exit').onclick=()=>{
    clearTimeout(reconnectTimer)
    if(online) link?.send({type:'leave'})
    link?.stop()
    location.assign(gameUrl())
  }
  render()
}
$('squaresRules').onclick=()=>dialog('<h2>Правила игры</h2><p>За ход соедините две соседние точки. Если линия замкнула квадрат, вы получаете очко и ходите ещё раз. Одна линия может замкнуть сразу два квадрата. Побеждает тот, кто забрал больше квадратов.</p>')
$('squaresInvite').onclick=()=>showInvite(room,'Квадраты')
$('squaresRetry').onclick=()=>connect()
$('squaresDirect').onclick=()=>manualInvite?manualInvite():connect(true)
$('squaresAgain').onclick=()=>{
  if(!finished()) return
  if(local){nextRound();render()}
  else if(host) requestRematch(0)
  else {
    rematch[1]=true
    link.send({type:'squares-again',round})
    render()
  }
}
registerGame('Q',{title:'Квадраты',route:'squares',rooms:true,panel:'squaresGame',localMode:'local',roomStorage:storage,start})
}

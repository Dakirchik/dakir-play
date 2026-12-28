{
const side=7,grid=side*2-1,wallAction=100
const gates=new Set([22,24,26])
const board=$('raceBoard')
const tiles=new Map(),edges=new Map()
const adjacent=Array.from({length:side*side},()=>[])
const index=(x,y)=>y*side+x
const row=n=>Math.floor(n/side)
const reached=(player,cell)=>row(cell)===(player?0:side-1)
const label=n=>'АБВГДЕЖ'[n%side]+(row(n)+1)
let wallMode=false,current,enabled=false,renderedMoves=-1
function button(className,x,y){
  const node=document.createElement('button')
  node.type='button'
  node.className=className
  node.style.gridArea=(y+1)+' / '+(x+1)
  board.append(node)
  return node
}
for(let y=0;y<grid;y++) for(let x=0;x<grid;x++){
  if(!(x%2 || y%2)){
    const n=index(x/2,y/2)
    const node=button('raceCell',x,y)
    node.dataset.gate=String(gates.has(n))
    if(y===0 || y===grid-1) node.dataset.goal=y===0?'1':'0'
    node.onclick=()=>{if(!wallMode) room.choose(n)}
    tiles.set(n,node)
  } else if((x+y)%2){
    const a=index(Math.floor(x/2),Math.floor(y/2)),b=a+(x%2?1:side)
    const id=y*grid+x
    const node=button('raceEdge '+(x%2?'raceEdgeVertical':'raceEdgeHorizontal'),x,y)
    node.setAttribute('aria-label','Перегородка между '+label(a)+' и '+label(b))
    node.onclick=()=>{
      if(!enabled || !wallMode) return
      if(!canPlay(current,wallAction+id)){
        $('raceFeedback').textContent='У каждого игрока должен остаться путь через контрольную точку к финишу.'
        return
      }
      room.choose(wallAction+id)
    }
    edges.set(id,node)
    adjacent[a].push({cell:b,id})
    adjacent[b].push({cell:a,id})
  }
}
function empty(first=0){
  return {first,turn:first,moves:[],positions:[3,45],stock:[6,6],checked:[false,false],walls:new Map(),victor:undefined}
}
function routeExists(game,player,extra){
  const start=game.positions[player]*2+Number(game.checked[player])
  const visited=new Set([start]),queue=[start]
  for(let i=0;i<queue.length;i++){
    const state=queue[i],cell=Math.floor(state/2),checked=state%2
    if(checked && reached(player,cell)) return true
    for(const step of adjacent[cell]){
      if(step.id===extra || game.walls.has(step.id)) continue
      const next=step.cell*2+Number(checked || gates.has(step.cell))
      if(!visited.has(next)){visited.add(next);queue.push(next)}
    }
  }
  return false
}
function canPlay(game,action){
  if(game.victor!==undefined || !Number.isInteger(action) || action<0) return false
  if(action<wallAction) return adjacent[game.positions[game.turn]].some(({cell,id})=>cell===action && !game.walls.has(id))
  const id=action-wallAction
  return game.stock[game.turn]>0 && edges.has(id) && !game.walls.has(id) &&
    routeExists(game,0,id) && routeExists(game,1,id)
}
function play(game,action){
  if(!canPlay(game,action)) return false
  const p=game.turn
  game.moves.push(action)
  if(action>=wallAction){
    game.walls.set(action-wallAction,p)
    game.stock[p]--
  } else {
    game.positions[p]=action
    if(gates.has(action)) game.checked[p]=true
    if(game.checked[p] && reached(p,action)) game.victor=p
  }
  game.turn=1-p
  return true
}
function replay(first,moves){
  if((first!==0 && first!==1) || !Array.isArray(moves)) return null
  const game=empty(first)
  for(const action of moves) if(!play(game,action)) return null
  return game
}
function pawn(player){
  const token=document.createElement('span')
  token.className='racePawn player'+player
  token.textContent=player+1
  token.setAttribute('aria-hidden','true')
  return token
}
function toggleMode(wall){
  wallMode=wall
  $('raceFeedback').textContent=''
  paint()
}
function paint(){
  if(!current) return
  const game=current
  $('raceWalk').disabled=!enabled
  $('raceWall').disabled=!enabled || !game.stock[game.turn]
  if($('raceWall').disabled) wallMode=false
  $('raceWalk').setAttribute('aria-pressed',String(!wallMode))
  $('raceWall').setAttribute('aria-pressed',String(wallMode))
  board.classList.toggle('placingWall',wallMode)
  for(const [n,node] of tiles){
    const occupants=[0,1].filter(p=>game.positions[p]===n)
    const available=enabled && !wallMode && canPlay(game,n)
    node.setAttribute('aria-label',[label(n),gates.has(n)?'контрольная точка':'',...occupants.map(p=>'игрок '+(p+1))].filter(Boolean).join(', '))
    node.setAttribute('aria-disabled',String(!available))
    node.tabIndex=available?0:-1
    node.replaceChildren(...occupants.map(pawn))
  }
  for(const [id,node] of edges){
    const owner=game.walls.get(id),available=enabled && wallMode && owner===undefined
    node.dataset.owner=owner??''
    node.setAttribute('aria-disabled',String(!available))
    node.tabIndex=available?0:-1
  }
  for(const p of [0,1]){
    const score=$('raceScore'+p)
    score.textContent=game.stock[p]+' / 6 · '+(game.checked[p]?'Точка пройдена':'Нужна точка')
    score.parentElement.classList.toggle('active',game.victor===undefined && game.turn===p)
  }
}
const title='Гонка с преградами',storage='race-'
const room=createTurnRoom({
  prefix:'race',title,storage,empty,play,canPlay,replay,winner:game=>game.victor,
  renderBoard(game,active){
    if(renderedMoves!==game.moves.length){
      wallMode=false
      $('raceFeedback').textContent=''
    }
    renderedMoves=game.moves.length
    current=game
    enabled=active
    paint()
  }
})
$('raceWalk').onclick=()=>toggleMode(false)
$('raceWall').onclick=()=>toggleMode(true)
$('raceRules').onclick=()=>dialog('<h2>Правила игры</h2><p>За ход передвиньте фигуру на соседнюю клетку или поставьте преграду между двумя клетками. У каждого игрока шесть преград. Преграда не может лишить ни одного игрока пути к финишу через контрольную точку.</p><p>Посетите любую из трёх контрольных точек посередине и дойдите до противоположного края. Фигуры могут находиться на одной клетке.</p>')
registerGame('R',{title,route:'race',rooms:true,panel:'raceGame',localMode:'local',roomStorage:storage,start:room.start})
}

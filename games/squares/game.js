{
const side=4
const grid=side*2+1
const maxEdges=2*side*(side+1)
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
    node.onclick=()=>room.choose(id)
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
const storage='squares-'
const room=createTurnRoom({
  prefix:'squares',title:'Квадраты',storage,empty,play,replay,
  canPlay:(game,id)=>edges.has(id) && !game.edges.has(id),
  winner(game){
    if(game.moves.length!==maxEdges) return undefined
    if(game.score[0]===game.score[1]) return null
    return game.score[0]>game.score[1]?0:1
  },
  scoreLine:game=>game.score.join(' : '),
  renderBoard(game,enabled){
    const done=game.moves.length===maxEdges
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
  }
})
$('squaresRules').onclick=()=>dialog('<h2>Правила игры</h2><p>За ход соедините две соседние точки. Если линия замкнула квадрат, вы получаете очко и ходите ещё раз. Одна линия может замкнуть сразу два квадрата. Побеждает тот, кто забрал больше квадратов.</p>')
registerGame('Q',{title:'Квадраты',route:'squares',rooms:true,panel:'squaresGame',localMode:'local',roomStorage:storage,start:room.start})
}

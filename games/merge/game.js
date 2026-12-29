{
const width=5
const directions=['left','up','right','down']
const board=$('mergeBoard')
const tiles=[]
const format=new Intl.NumberFormat('ru')
const savedGame=gameSave('play-merge-v1')
let cells,score,record,finished,gesture
let motion=null,queued=null
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const nova=getComputedStyle(board)
const slideDuration=parseFloat(nova.getPropertyValue('--motion-0'))
const emphasisDuration=parseFloat(nova.getPropertyValue('--motion-1'))
const easing=nova.getPropertyValue('--ease').trim()

function lines(direction){
  const vertical=direction==='up' || direction==='down'
  const reverse=direction==='right' || direction==='down'
  return Array.from({length:width},(_,line)=>Array.from({length:width},(_,offset)=>{
    const n=reverse?width-1-offset:offset
    return vertical?n*width+line:line*width+n
  }))
}
const lanes=Object.fromEntries(directions.map(direction=>[direction,lines(direction)]))

function slide(source,direction){
  const next=Array(source.length).fill(0)
  const moves=[],merges=[]
  let earned=0
  for(const line of lanes[direction]){
    const occupied=line.filter(index=>source[index]>0)
    let slot=0
    for(let i=0;i<occupied.length;i++){
      const from=occupied[i]
      const to=line[slot++]
      const value=source[from]
      next[to]=value
      moves.push({from,to})
      if(value===source[occupied[i+1]]){
        moves.push({from:occupied[++i],to})
        next[to]*=2
        earned+=next[to]
        merges.push(to)
      }
    }
  }
  return {next,earned,moves,merges,changed:next.some((value,i)=>value!==source[i])}
}
function spawn(){
  const open=cells.flatMap((value,i)=>value===0?[i]:[])
  if(!open.length) return
  const index=open[Math.floor(Math.random()*open.length)]
  cells[index]=Math.random()<0.9?2:4
  return index
}
function save(){
  savedGame.write({cells,score})
}
function restore(){
  try {
    const saved=savedGame.read()
    if(!Array.isArray(saved?.cells) || saved.cells.length!==width*width ||
        !saved.cells.some(Boolean) || !saved.cells.every(n=>n===0 || n>=2 && Number.isSafeInteger(n) && Number.isInteger(Math.log2(n))) ||
        !Number.isSafeInteger(saved.score) || saved.score<0) return false
    ;({cells,score}=saved)
    finished=directions.every(direction=>!slide(cells,direction).changed)
    return true
  } catch {return false}
}
const result=gameResult()
function render(){
  result(finished,'Ходов больше нет','Счёт: '+score+' · Рекорд: '+record,restart)
  $('mergeScore').textContent=format.format(score)
  $('mergeBest').textContent=format.format(record)
  $('mergeStatus').textContent=finished?'Ходов больше нет. Начните новую игру.':''
  tiles.forEach((tile,i)=>{
    const value=cells[i]
    tile.dataset.level=value>0?Math.min(7,Math.log2(value)):0
    tile.textContent=value>0?value:''
    tile.setAttribute('aria-label',value?String(value):'Пустая клетка')
  })
}
function clearMotion(){
  for(const tile of board.querySelectorAll('.mergeMotion')){
    for(const animation of tile.getAnimations()) animation.cancel()
    tile.remove()
  }
  board.classList.remove('mergeMoving')
}
function animateSlide(moves){
  const animations=[]
  for(const {from,to} of moves){
    const source=tiles[from],destination=tiles[to]
    const tile=source.cloneNode(true)
    tile.className='mergeMotion'
    tile.setAttribute('aria-hidden','true')
    tile.style.left=source.offsetLeft+'px'
    tile.style.top=source.offsetTop+'px'
    tile.style.width=source.offsetWidth+'px'
    tile.style.height=source.offsetHeight+'px'
    board.append(tile)
    const dx=destination.offsetLeft-source.offsetLeft
    const dy=destination.offsetTop-source.offsetTop
    animations.push(tile.animate([
      {transform:'translate(0,0)'},
      {transform:'translate('+dx+'px,'+dy+'px)'}
    ],{duration:slideDuration,easing,fill:'forwards'}).finished)
  }
  board.classList.add('mergeMoving')
  return Promise.allSettled(animations)
}
async function move(direction){
  if(finished) return
  if(motion){
    queued=direction
    return
  }
  const {next,earned,moves,merges,changed}=slide(cells,direction)
  if(!changed) return
  const animated=!reducedMotion.matches && typeof board.animate==='function'
  cells=next
  score+=earned
  if(score>record){
    record=score
    try {localStorage.setItem('play-merge-best',record)} catch {}
  }
  const spawned=spawn()
  finished=directions.every(direction=>!slide(cells,direction).changed)
  save()
  if(animated){
    const current=animateSlide(moves)
    motion=current
    await current
    if(motion!==current) return
    clearMotion()
    motion=null
  }
  render()
  if(animated){
    for(const index of merges){
      tiles[index].animate([{transform:'scale(.94)'},{transform:'scale(1.11)',offset:.55},{transform:'scale(1)'}],
        {duration:emphasisDuration,easing})
    }
    if(spawned!==undefined){
      tiles[spawned].animate([{transform:'scale(.65)',opacity:.2},{transform:'scale(1)',opacity:1}],
        {duration:emphasisDuration,easing})
    }
  }
  const following=queued
  queued=null
  if(following) move(following)
}
function restart(){
  motion=null
  queued=null
  clearMotion()
  for(const tile of tiles) for(const animation of tile.getAnimations()) animation.cancel()
  cells=Array(width*width).fill(0)
  finished=false
  score=0
  spawn()
  spawn()
  save()
  render()
}
function start(){
  record=0
  try {record=Math.max(0,Number(localStorage.getItem('play-merge-best'))||0)} catch {}
  $('exit').onclick=()=>location.assign(gameUrl())
  if(restore()) render()
  else restart()
  board.focus({preventScroll:true})
}
for(let i=0;i<width*width;i++){
  const tile=document.createElement('span')
  tile.setAttribute('role','img')
  tiles.push(tile)
  board.append(tile)
}
for(const button of $('mergeGame').querySelectorAll('[data-move]')){
  button.onclick=()=>move(button.dataset.move)
}
$('mergeRules').onclick=()=>dialog('<h2>Правила игры</h2><p>Сдвигайте все плитки в одну сторону стрелками, свайпом или кнопками под полем. Две одинаковые плитки объединяются в одну с удвоенным значением. Оно прибавляется к счёту.</p><p>После каждого успешного хода появляется новая плитка. Наберите как можно больше очков, пока есть свободные клетки или возможные слияния.</p>')
$('mergeRestart').onclick=()=>{
  restart()
  board.focus({preventScroll:true})
}
document.addEventListener('keydown',e=>{
  if($('mergeGame').hidden || document.querySelector('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey || !e.key.startsWith('Arrow')) return
  const direction=e.key.slice(5).toLowerCase()
  if(!directions.includes(direction)) return
  e.preventDefault()
  move(direction)
})
board.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0) return
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY}
  board.setPointerCapture(e.pointerId)
}
board.onpointerup=e=>{
  if(gesture?.id!==e.pointerId) return
  const dx=e.clientX-gesture.x
  const dy=e.clientY-gesture.y
  gesture=null
  if(Math.max(Math.abs(dx),Math.abs(dy))<24) return
  move(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'))
}
board.onpointercancel=()=>{gesture=null}
registerGame('M',{title:'Слияние',route:'merge',panel:'mergeGame',start})
}

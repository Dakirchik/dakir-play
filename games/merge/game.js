{
const width=5
const center=12
const directions=['left','up','right','down']
const board=$('mergeBoard')
const tiles=[]
const format=new Intl.NumberFormat('ru')
let cells,score,record,finished,gesture

function segments(direction){
  const vertical=direction==='up' || direction==='down'
  const reverse=direction==='right' || direction==='down'
  const lines=[]
  for(let line=0;line<width;line++){
    let segment=[]
    for(let offset=0;offset<width;offset++){
      const n=reverse?width-1-offset:offset
      const index=vertical?n*width+line:line*width+n
      if(index===center){
        lines.push(segment)
        segment=[]
      } else segment.push(index)
    }
    lines.push(segment)
  }
  return lines
}
const lanes=Object.fromEntries(directions.map(direction=>[direction,segments(direction)]))

function slide(source,direction){
  const next=source.slice()
  let earned=0
  for(const segment of lanes[direction]){
    const values=segment.map(index=>source[index]).filter(Boolean)
    const merged=[]
    for(let i=0;i<values.length;i++){
      let value=values[i]
      if(value===values[i+1]){
        value*=2
        earned+=value
        i++
      }
      merged.push(value)
    }
    segment.forEach((index,i)=>{next[index]=merged[i]||0})
  }
  return {next,earned,changed:next.some((value,i)=>value!==source[i])}
}
function spawn(){
  const open=cells.flatMap((value,i)=>value===0?[i]:[])
  if(!open.length) return
  cells[open[Math.floor(Math.random()*open.length)]]=Math.random()<0.9?2:4
}
function render(){
  $('mergeScore').textContent=format.format(score)
  $('mergeBest').textContent=format.format(record)
  $('mergeStatus').textContent=finished?'Ходов больше нет. Начните новую игру.':''
  tiles.forEach((tile,i)=>{
    const value=cells[i]
    tile.dataset.level=value>0?Math.min(7,Math.log2(value)):0
    tile.textContent=value>0?value:''
    tile.setAttribute('aria-label',value<0?'Перегородка':value?String(value):'Пустая клетка')
  })
}
function move(direction){
  if(finished) return
  const {next,earned,changed}=slide(cells,direction)
  if(!changed) return
  cells=next
  score+=earned
  if(score>record){
    record=score
    try {localStorage.setItem('play-merge-best',record)} catch {}
  }
  spawn()
  finished=directions.every(direction=>!slide(cells,direction).changed)
  render()
}
function restart(){
  cells=Array(width*width).fill(0)
  cells[center]=-1
  finished=false
  score=0
  spawn()
  spawn()
  render()
}
function start(){
  record=0
  try {record=Math.max(0,Number(localStorage.getItem('play-merge-best'))||0)} catch {}
  $('exit').onclick=()=>location.assign(gameUrl())
  restart()
  board.focus({preventScroll:true})
}
for(let i=0;i<width*width;i++){
  const tile=document.createElement('span')
  tile.setAttribute('role','img')
  if(i===center) tile.className='mergeBarrier'
  tiles.push(tile)
  board.append(tile)
}
$('mergeRestart').onclick=()=>{
  restart()
  board.focus({preventScroll:true})
}
document.addEventListener('keydown',e=>{
  if($('mergeGame').hidden || $('modal').open || e.ctrlKey || e.altKey || e.metaKey || !e.key.startsWith('Arrow')) return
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

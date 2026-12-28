{
const suits=['♠','♥','♣','♦']
const suitNames=['пики','червы','трефы','бубны']
const ranks=['','Т','2','3','4','5','6','7','8','9','10','В','Д','К']
const rankNames={1:'Туз',11:'Валет',12:'Дама',13:'Король'}
const board=$('solitaireBoard')
const rank=card=>card%13+1
const suit=card=>Math.floor(card/13)
const red=card=>suit(card)%2===1
let state,history,selected,dragSource,dragPreview

function deal(){
  const stock=Array.from({length:52},(_,i)=>i)
  for(let i=stock.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[stock[i],stock[j]]=[stock[j],stock[i]]
  }
  const columns=Array.from({length:7},(_,i)=>stock.splice(-i-1).map((card,j)=>({card,up:j===i})))
  return {stock,waste:[],homes:suits.map(()=>[]),columns}
}
function cardsAt(game,source){
  if(source.pile==='columns'){
    const cards=game.columns[source.index].slice(source.offset)
    return cards.length && cards.every(entry=>entry.up)?cards.map(entry=>entry.card):[]
  }
  const last=(source.pile==='waste'?game.waste:game.homes[source.index]).at(-1)
  return last===undefined?[]:[last]
}
function legal(game,source,target){
  if(!source || !target || source.pile===target.pile && source.index===target.index) return false
  const cards=cardsAt(game,source)
  if(!cards.length) return false
  const card=cards[0]
  if(target.pile==='homes'){
    return cards.length===1 && suit(card)===target.index && rank(card)===game.homes[target.index].length+1
  }
  if(target.pile!=='columns') return false
  const top=game.columns[target.index].at(-1)
  return top?top.up && rank(top.card)===rank(card)+1 && red(top.card)!==red(card):rank(card)===13
}
function transfer(game,source,target){
  const cards=cardsAt(game,source)
  if(source.pile==='columns'){
    const column=game.columns[source.index]
    column.splice(source.offset)
    if(column.length) column.at(-1).up=true
  } else if(source.pile==='waste') game.waste.pop()
  else game.homes[source.index].pop()
  if(target.pile==='homes') game.homes[target.index].push(cards[0])
  else game.columns[target.index].push(...cards.map(card=>({card,up:true})))
}
function draw(game){
  if(game.stock.length) game.waste.push(game.stock.pop())
  else game.stock=game.waste.splice(0).reverse()
}
function won(){return state.homes.every(pile=>pile.length===13)}
function remember(){history.push(structuredClone(state))}
function focusPile(target){
  if(!target) return
  const pile=board.querySelector('[data-pile="'+target.pile+'"][data-index="'+target.index+'"]')
  ;(pile?.querySelector('button:last-child:not(:disabled)') || pile?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true})
}
function move(source,target){
  if(!legal(state,source,target)) return false
  remember()
  transfer(state,source,target)
  selected=null
  render()
  focusPile(target)
  return true
}

function pile(row,type,index){
  const element=document.createElement('div')
  element.className='solitairePile'
  element.dataset.pile=type
  element.dataset.index=index
  row.append(element)
  return element
}
function button(label){
  const el=document.createElement('button')
  el.type='button'
  el.className='solitaireCard'
  el.setAttribute('aria-label',label)
  return el
}
function face(card){
  const el=button((rankNames[rank(card)]||rank(card))+' · '+suitNames[suit(card)])
  el.classList.add('solitaireFace')
  el.classList.toggle('solitaireRed',red(card))
  el.innerHTML='<span aria-hidden="true">'+ranks[rank(card)]+'</span><span aria-hidden="true">'+suits[suit(card)]+'</span>'
  return el
}
function sourceCard(el,source){
  el.draggable=true
  el.source=source
  el.setAttribute('aria-pressed','false')
  return el
}
function slot(container,label,symbol){
  const el=button(label)
  el.classList.add('solitaireSlot')
  el.textContent=symbol
  container.append(el)
  return el
}
function render(){
  const top=$('solitaireTop'), columns=$('solitaireColumns')
  top.replaceChildren()
  columns.replaceChildren()
  const stock=pile(top,'stock',0)
  const drawButton=slot(stock,state.stock.length?'Взять карту. Осталось '+state.stock.length:'Перевернуть сброс',state.stock.length?state.stock.length:'↻')
  drawButton.classList.toggle('solitaireBack',!!state.stock.length)
  drawButton.disabled=!state.stock.length && !state.waste.length
  const waste=pile(top,'waste',0)
  if(state.waste.length) waste.append(sourceCard(face(state.waste.at(-1)),{pile:'waste',index:0}))
  else slot(waste,'Сброс пуст','—').disabled=true
  for(const [index,home] of state.homes.entries()){
    const target=pile(top,'homes',index)
    if(home.length) target.append(sourceCard(face(home.at(-1)),{pile:'homes',index}))
    else slot(target,'Дом · '+suitNames[index],suits[index])
  }
  for(const [index,column] of state.columns.entries()){
    const target=pile(columns,'columns',index)
    if(!column.length) slot(target,'Пустой столбец '+(index+1),'К')
    for(const [offset,entry] of column.entries()){
      if(entry.up) target.append(sourceCard(face(entry.card),{pile:'columns',index,offset}))
      else {
        const back=document.createElement('span')
        back.className='solitaireCard solitaireBack'
        back.setAttribute('aria-label','Закрытая карта')
        target.append(back)
      }
    }
  }
  $('solitaireUndo').disabled=!history.length
  $('solitaireStatus').textContent=won()?'Пасьянс собран!':'Ходов: '+history.length
}
function targetAt(element){
  const target=element.closest('[data-pile]')
  return target?{pile:target.dataset.pile,index:Number(target.dataset.index)}:null
}
function select(el){
  board.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false')
  selected=el?.source||null
  if(selected) el.setAttribute('aria-pressed','true')
}
board.onclick=e=>{
  const el=e.target.closest('button')
  const target=targetAt(e.target)
  if(!target) return
  if(target.pile==='stock'){
    if(!state.stock.length && !state.waste.length) return
    remember()
    draw(state)
    selected=null
    render()
    focusPile(target)
    return
  }
  if(move(selected,target)) return
  select(selected===el?.source?null:el)
}
board.ondblclick=e=>{
  const source=e.target.closest('button')?.source
  if(!source || source.pile==='homes') return
  const card=cardsAt(state,source)[0]
  if(card!==undefined) move(source,{pile:'homes',index:suit(card)})
}
function endDrag(){
  dragSource=null
  dragPreview?.remove()
  dragPreview=null
  board.querySelector('.solitaireDrop')?.classList.remove('solitaireDrop')
}
board.ondragstart=e=>{
  const source=e.target.source
  if(!source) return
  dragSource=source
  select(null)
  e.dataTransfer.effectAllowed='move'
  e.dataTransfer.setData('text/plain','dakir-solitaire')
  dragPreview=document.createElement('div')
  dragPreview.className='solitaireDragPreview'
  dragPreview.setAttribute('aria-hidden','true')
  dragPreview.style.width=e.target.offsetWidth+'px'
  for(const card of cardsAt(state,source)) dragPreview.append(face(card))
  document.body.append(dragPreview)
  e.dataTransfer.setDragImage(dragPreview,Math.max(0,e.offsetX),Math.max(0,e.offsetY))
}
board.ondragover=e=>{
  board.querySelector('.solitaireDrop')?.classList.remove('solitaireDrop')
  if(!legal(state,dragSource,targetAt(e.target))) return
  e.preventDefault()
  e.dataTransfer.dropEffect='move'
  e.target.closest('[data-pile]').classList.add('solitaireDrop')
}
board.ondragleave=e=>{
  const highlight=board.querySelector('.solitaireDrop')
  if(highlight && !highlight.contains(e.relatedTarget)) highlight.classList.remove('solitaireDrop')
}
board.ondrop=e=>{
  if(!dragSource) return
  e.preventDefault()
  move(dragSource,targetAt(e.target))
  endDrag()
}
board.ondragend=endDrag
function restart(){
  endDrag()
  state=deal()
  history=[]
  selected=null
  render()
}
$('solitaireUndo').onclick=()=>{
  if(!history.length) return
  state=history.pop()
  selected=null
  render()
  if(!history.length) focusPile({pile:'stock',index:0})
}
$('solitaireNew').onclick=()=>{
  if(history.length && !won() && !confirm('Начать новую раздачу? Текущая партия завершится.')) return
  restart()
  focusPile({pile:'stock',index:0})
}
function start(){
  $('exit').onclick=()=>location.assign(gameUrl())
  restart()
}
registerGame('S',{title:'Косынка',route:'solitaire',panel:'solitaireGame',start})
}

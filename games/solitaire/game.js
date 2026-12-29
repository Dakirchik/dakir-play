{
const suits=['♠','♥','♣','♦']
const suitNames=['пики','червы','трефы','бубны']
const ranks=['','Т','2','3','4','5','6','7','8','9','10','В','Д','К']
const rankNames={1:'Туз',11:'Валет',12:'Дама',13:'Король'}
const board=$('solitaireBoard')
const rank=card=>card%13+1
const suit=card=>mode==='spider'?0:Math.floor(card/13)
const red=card=>suit(card)%2===1
let state,history,selected,drag
let suppressClick=false
const modePicker=$('solitaireMode'),backPicker=$('solitaireBack')
const preferences=gameSave('dakir-solitaire-options')
let mode='one'
const saves={
  three:gameSave('dakir-solitaire-three'),
  spider:gameSave('dakir-solitaire-spider'),
  one:gameSave('dakir-solitaire-v1')
}
let moves=0,elapsed=0,clockStart=null,timer
let finishPlan=null
const pipLayout={
  2:[1,13],3:[1,7,13],4:[0,2,12,14],5:[0,2,7,12,14],6:[0,2,6,8,12,14],
  7:[0,2,4,6,8,12,14],8:[0,2,4,6,8,10,12,14],
  9:[0,2,3,5,7,9,11,12,14],10:[0,2,3,5,4,10,9,11,12,14]
}

function deal(){
  const spider=mode==='spider'
  const stock=Array.from({length:spider?104:52},(_,i)=>i)
  for(let i=stock.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[stock[i],stock[j]]=[stock[j],stock[i]]
  }
  if(spider){
    const columns=Array.from({length:10},(_,i)=>{
      const count=i<4?6:5
      return stock.splice(-count).map((card,j)=>({card,up:j===count-1}))
    })
    return {stock,waste:[],homes:[],columns}
  }
  const columns=Array.from({length:7},(_,i)=>stock.splice(-i-1).map((card,j)=>({card,up:j===i})))
  return {stock,waste:[],homes:suits.map(()=>[]),columns}
}
function cardsAt(game,source){
  if(source.pile==='columns'){
    const cards=game.columns[source.index].slice(source.offset)
    if(!cards.length || cards.some(entry=>!entry.up)) return []
    if(mode==='spider' && cards.some((entry,i)=>i>0 && rank(cards[i-1].card)!==rank(entry.card)+1)) return []
    return cards.map(entry=>entry.card)
  }
  if(source.pile!=='waste' && source.pile!=='homes') return []
  const last=(source.pile==='waste'?game.waste:game.homes[source.index]).at(-1)
  return last===undefined?[]:[last]
}
function legal(game,source,target){
  if(!source || !target || source.pile===target.pile && source.index===target.index) return false
  const cards=cardsAt(game,source)
  if(!cards.length) return false
  const card=cards[0]
  if(mode==='spider'){
    if(target.pile!=='columns') return false
    const top=game.columns[target.index].at(-1)
    return !top || rank(top.card)===rank(card)+1
  }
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
function collectRuns(game){
  for(const column of game.columns){
    const run=column.slice(-13)
    if(run.length!==13 || !run.every((entry,i)=>entry.up && rank(entry.card)===13-i)) continue
    game.homes.push(column.splice(-13).map(entry=>entry.card))
    if(column.length) column.at(-1).up=true
  }
}
function draw(game){
  if(mode==='spider'){
    for(const column of game.columns) column.push({card:game.stock.pop(),up:true})
    collectRuns(game)
  } else if(game.stock.length){
    const count=mode==='three'?3:1
    game.waste.push(...game.stock.splice(-count).reverse())
  } else game.stock=game.waste.splice(0).reverse()
}
function won(){
  if(mode==='spider') return state.homes.length===8
  return state.homes.every(pile=>pile.length===13)
}
function runningTime(){return elapsed+(clockStart===null?0:Date.now()-clockStart)}
function updateTime(){
  const seconds=Math.floor(runningTime()/1000)
  $('solitaireTime').textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function syncClock(){
  const active=moves>0 && !won() && !document.hidden && !$('solitaireGame').hidden
  if(active && clockStart===null) clockStart=Date.now()
  if(!active && clockStart!==null){
    elapsed=runningTime()
    clockStart=null
  }
  updateTime()
}
function save(){
  if(!state) return
  const snapshot={state,history,moves,elapsed:runningTime()}
  if(!saves[mode].write(snapshot) && history.length) saves[mode].write({...snapshot,history:[]})
}
function restore(){
  try {
    const saved=saves[mode].read()
    const {state:game}=saved
    const spider=mode==='spider',size=spider?104:52
    if(game.columns.length!==(spider?10:7) || !Array.isArray(saved.history)) return false
    if(!Array.isArray(game.stock) || !Array.isArray(game.homes) || !Array.isArray(game.waste)) return false
    if(spider){
      if(game.waste.length || game.stock.length>50 || game.stock.length%10 || game.homes.some(home=>home.length!==13)) return false
    } else if(game.homes.length!==4) return false
    const cards=[...game.stock,...game.waste,...game.homes.flat(),...game.columns.flat().map(entry=>entry.card)]
    if(cards.length!==size || new Set(cards).size!==size || cards.some(card=>!Number.isInteger(card) || card<0 || card>=size)) return false
    state=game
    history=saved.history
    moves=Number.isSafeInteger(saved.moves)?Math.max(0,saved.moves):history.length
    elapsed=Number.isFinite(saved.elapsed)?Math.max(0,saved.elapsed):0
    return true
  } catch {return false}
}
function remember(){
  history.push(structuredClone(state))
  if(history.length>120) history.shift()
  moves++
}
function completion(game){
  if(mode==='spider') return null
  if(game.stock.length || game.waste.length || game.columns.some(column=>column.some(entry=>!entry.up))) return null
  const draft=structuredClone(game)
  const plan=[]
  while(draft.columns.some(column=>column.length)){
    const index=draft.columns.findIndex((column,i)=>{
      const top=column.at(-1)
      return top && legal(draft,{pile:'columns',index:i,offset:column.length-1},{pile:'homes',index:suit(top.card)})
    })
    if(index<0) return null
    const column=draft.columns[index]
    const source={pile:'columns',index,offset:column.length-1}
    const target={pile:'homes',index:suit(column.at(-1).card)}
    transfer(draft,source,target)
    plan.push({source,target})
  }
  return plan.length?plan:null
}
function hint(game){
  const sources=game.columns.flatMap((column,index)=>column.flatMap((entry,offset)=>
    entry.up?[{pile:'columns',index,offset}]:[]))
  if(game.waste.length) sources.unshift({pile:'waste',index:0})
  const options=[]
  for(const source of sources){
    const card=cardsAt(game,source)[0]
    if(card===undefined) continue
    const home={pile:'homes',index:suit(card)}
    if(legal(game,source,home)) options.push({source,target:home,priority:2})
    for(let index=0;index<game.columns.length;index++){
      const target={pile:'columns',index}
      if(!legal(game,source,target)) continue
      if(!game.columns[index].length && source.pile==='columns' && !source.offset) continue
      const reveals=source.pile==='columns' && source.offset>0 && !game.columns[source.index][source.offset-1].up
      options.push({source,target,priority:reveals?3:1})
    }
  }
  return options.sort((a,b)=>b.priority-a.priority)[0]||null
}
function focusPile(target){
  if(!target) return
  const pile=board.querySelector('[data-pile="'+target.pile+'"][data-index="'+target.index+'"]')
  ;(pile?.querySelector('button:last-child:not(:disabled)') || pile?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true})
}
function move(source,target){
  if(!legal(state,source,target)) return false
  remember()
  transfer(state,source,target)
  if(mode==='spider') collectRuns(state)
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
  const value=ranks[rank(card)]
  const pip=suits[suit(card)]
  const layout=pipLayout[rank(card)]
  const art=layout?'<span class="solitairePips">'+layout.map(position=>
    '<span style="grid-area:'+(Math.floor(position/3)+1)+' / '+(position%3+1)+'">'+pip+'</span>').join('')+'</span>':
    '<span class="solitaireMedallion">'+pip+'</span>'
  el.innerHTML='<span class="solitaireIndex" aria-hidden="true">'+value+
    ' <span>'+pip+'</span></span><span class="solitaireArt" aria-hidden="true">'+art+
    '<span class="solitaireMobilePip">'+pip+'</span></span>'+
    '<span class="solitaireIndex solitaireIndexBottom" aria-hidden="true">'+value+' <span>'+pip+'</span></span>'
  return el
}
function sourceCard(el,source){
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
const result=gameResult()
function render(){
  const top=$('solitaireTop'), columns=$('solitaireColumns')
  top.replaceChildren()
  columns.replaceChildren()
  const spider=mode==='spider'
  board.classList.toggle('spider',spider)
  $('solitaireTitle').textContent=spider?'Паук':'Косынка'
  document.title=$('solitaireTitle').textContent+' · DAKIR Play'
  $('solitaireGoal').textContent=spider?'Серии':'В домах'
  const stock=pile(top,'stock',0)
  const drawButton=slot(stock,state.stock.length?'Взять карту. Осталось '+state.stock.length:'Перевернуть сброс',state.stock.length?state.stock.length:'↻')
  drawButton.classList.toggle('solitaireBack',!!state.stock.length)
  drawButton.disabled=!state.stock.length && !state.waste.length
  if(spider){
    drawButton.textContent=state.stock.length/10
    for(let i=0;i<8;i++){
      const home=pile(top,'runs',i)
      const marker=slot(home,'Серия '+(i+1)+(state.homes[i]?' собрана':' не собрана'),state.homes[i]?'✓':'♠')
      marker.disabled=true
      marker.classList.toggle('collected',!!state.homes[i])
    }
    drawButton.setAttribute('aria-label','Раздать ряд. Осталось рядов: '+state.stock.length/10)
  } else {
    if(mode==='three') drawButton.setAttribute('aria-label',state.stock.length?'Взять до трёх карт. Осталось '+state.stock.length:'Перевернуть сброс')
    const waste=pile(top,'waste',0)
    if(state.waste.length){
      if(mode==='three'){
        for(const card of state.waste.slice(-3,-1)){
          const preview=face(card)
          preview.disabled=true
          waste.append(preview)
        }
      }
      waste.append(sourceCard(face(state.waste.at(-1)),{pile:'waste',index:0}))
    }
    else slot(waste,'Сброс пуст','—').disabled=true
    for(const [index,home] of state.homes.entries()){
      const target=pile(top,'homes',index)
      if(home.length) target.append(sourceCard(face(home.at(-1)),{pile:'homes',index}))
      else slot(target,'Дом · '+suitNames[index],suits[index])
    }
  }
  for(const [index,column] of state.columns.entries()){
    const target=pile(columns,'columns',index)
    if(!column.length) slot(target,'Пустой столбец '+(index+1),spider?'·':'К')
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
  finishPlan=completion(state)
  $('solitaireFinish').hidden=!finishPlan
  $('solitaireHint').disabled=won()
  $('solitaireMoves').textContent=moves
  $('solitaireProgress').textContent=spider?state.homes.length+' / 8':state.homes.flat().length+' / 52'
  $('solitaireStatus').textContent=won()?'Пасьянс собран!':''
  syncClock()
  save()
  result(won(),'Пасьянс собран!',"Ходы: "+moves+" · Время: "+$('solitaireTime').textContent,restart,false,'Сыграть ещё',true)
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
function clearHint(){
  for(const el of board.querySelectorAll('.solitaireHint')) el.classList.remove('solitaireHint')
  if(!won()) $('solitaireStatus').textContent=''
}
board.onclick=e=>{
  if(suppressClick && e.detail){
    suppressClick=false
    return
  }
  clearHint()
  const el=e.target.closest('button')
  const target=targetAt(e.target)
  if(!target || target.pile==='runs') return
  if(target.pile==='stock'){
    if(!state.stock.length && !state.waste.length) return
    if(mode==='spider' && state.columns.some(column=>!column.length)){
      $('solitaireStatus').textContent='Перед раздачей заполните все пустые столбцы.'
      return
    }
    remember()
    draw(state)
    selected=null
    render()
    focusPile(target)
    return
  }
  if(move(selected,target)) return
  if(mode==='spider' && el?.source && !cardsAt(state,el.source).length){
    select(null)
    $('solitaireStatus').textContent='Вместе можно перенести только карты, идущие подряд по убыванию.'
    return
  }
  select(selected===el?.source?null:el)
}
board.ondblclick=e=>{
  const source=e.target.closest('button')?.source
  if(mode==='spider' || !source || source.pile==='homes') return
  const card=cardsAt(state,source)[0]
  if(card!==undefined) move(source,{pile:'homes',index:suit(card)})
}
function endDrag(){
  const current=drag
  drag=null
  current?.preview?.remove()
  for(const card of current?.cards||[]) card.classList.remove('solitairePicked')
  current?.target?.classList.remove('solitaireDrop')
  if(current && board.hasPointerCapture(current.id)) board.releasePointerCapture(current.id)
}
board.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0) return
  suppressClick=false
  const card=e.target.closest('.solitaireFace')
  if(!card?.source) return
  if(mode==='spider' && !cardsAt(state,card.source).length) return
  const rect=card.getBoundingClientRect()
  drag={id:e.pointerId,card,source:card.source,x:e.clientX,y:e.clientY,
    offsetX:e.clientX-rect.left,offsetY:e.clientY-rect.top,width:rect.width}
}
board.onpointermove=e=>{
  if(drag?.id!==e.pointerId) return
  if(!drag.preview){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4) return
    board.setPointerCapture(e.pointerId)
    clearHint()
    select(null)
    const preview=document.createElement('div')
    preview.className='solitaireDragPreview'
    preview.setAttribute('aria-hidden','true')
    preview.style.width=drag.width+'px'
    const step=getComputedStyle(board).getPropertyValue('--stack-step')
    preview.style.setProperty('--stack-step',step)
    const cards=cardsAt(state,drag.source)
    for(const card of cards) preview.append(face(card))
    document.body.append(preview)
    drag.preview=preview
    const siblings=[...drag.card.parentElement.querySelectorAll('.solitaireFace')]
    drag.cards=siblings.slice(siblings.indexOf(drag.card))
    for(const card of drag.cards) card.classList.add('solitairePicked')
  }
  drag.preview.style.transform='translate3d('+(e.clientX-drag.offsetX)+'px,'+(e.clientY-drag.offsetY)+'px,0)'
  const pile=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-pile]')
  const target=pile && legal(state,drag.source,targetAt(pile))?pile:null
  if(target===drag.target) return
  drag.target?.classList.remove('solitaireDrop')
  target?.classList.add('solitaireDrop')
  drag.target=target
}
board.onpointerup=e=>{
  if(drag?.id!==e.pointerId) return
  const current=drag
  endDrag()
  if(!current.preview) return
  suppressClick=true
  const hit=document.elementFromPoint(e.clientX,e.clientY)
  const target=hit && targetAt(hit)
  if(move(current.source,target)) return
  const card=cardsAt(state,current.source)[0]
  if(mode==='spider'){
    $('solitaireStatus').textContent='Перенесите карту на следующую по старшинству или в пустой столбец.'
  } else if(target?.pile==='homes'){
    $('solitaireStatus').textContent='В дом кладите одну карту нужной масти, по порядку от туза.'
  } else if(target?.pile==='columns' && !state.columns[target.index].length && rank(card)!==13){
    $('solitaireStatus').textContent='В пустой столбец можно положить только короля или стопку с королём.'
  } else if(target?.pile==='columns' && target.index!==current.source.index){
    $('solitaireStatus').textContent='Выберите карту другого цвета и на один ранг старше переносимой.'
  }
}
board.onpointercancel=e=>{
  if(drag?.id===e.pointerId) endDrag()
}
board.onlostpointercapture=e=>{
  if(e.target===board && drag?.id===e.pointerId) endDrag()
}
board.onpointerleave=()=>{
  if(drag && !drag.preview) endDrag()
}
board.oncontextmenu=e=>{
  if(e.target.closest('.solitaireFace')) e.preventDefault()
}
function restart(){
  endDrag()
  state=deal()
  history=[]
  moves=0
  elapsed=0
  clockStart=null
  selected=null
  render()
}
$('solitaireUndo').onclick=()=>{
  if(!history.length) return
  state=history.pop()
  moves--
  selected=null
  render()
  if(!history.length) focusPile({pile:'stock',index:0})
}
$('solitaireNew').onclick=()=>{
  if(history.length && !won() && !confirm('Начать новую раздачу? Текущая партия завершится.')) return
  restart()
  focusPile({pile:'stock',index:0})
}
$('solitaireHint').onclick=()=>{
  clearHint()
  const suggestion=hint(state)
  const outline=(target,card=false)=>{
    const pile=board.querySelector('[data-pile="'+target.pile+'"][data-index="'+target.index+'"]')
    const el=card?[...pile.querySelectorAll('button')].find(button=>button.source?.offset===target.offset):pile
    el?.classList.add('solitaireHint')
  }
  if(suggestion){
    outline(suggestion.source,true)
    outline(suggestion.target)
    $('solitaireStatus').textContent='Перенесите выделенную карту или стопку на подсвеченное место.'
  } else if(mode==='spider' && state.stock.length && state.columns.some(column=>!column.length)){
    $('solitaireStatus').textContent='Перенесите карту в пустой столбец, чтобы открыть следующий ряд.'
  } else if(state.stock.length || state.waste.length){
    outline({pile:'stock',index:0})
    $('solitaireStatus').textContent=mode==='spider'?'Раздайте новый ряд карт.':state.stock.length?'Возьмите карту из колоды.':'Переверните сброс, чтобы снова пройти колоду.'
  } else $('solitaireStatus').textContent='Среди открытых карт очевидного хода нет. Попробуйте отменить ход.'
}
$('solitaireFinish').onclick=()=>{
  if(!finishPlan) return
  remember()
  for(const {source,target} of finishPlan) transfer(state,source,target)
  selected=null
  render()
  $('solitaireNew').focus()
}
function storeChoices(){
  board.dataset.back=backPicker.value
  preferences.write({mode,back:backPicker.value})
}
backPicker.onchange=storeChoices
modePicker.onchange=()=>{
  save()
  endDrag()
  selected=null
  clockStart=null
  mode=modePicker.value
  storeChoices()
  if(restore()) render()
  else restart()
}
$('solitaireRules').onclick=()=>{
  const rules=mode==='spider'?
    '<p>Соберите восемь серий от короля до туза. Все 104 карты одной масти. Готовая серия уходит с поля автоматически.</p><p>На девятку кладите восьмёрку. Можно переносить целую последовательность по убыванию. В пустой столбец можно положить любую карту или последовательность. Чтобы раздать ещё по карте в каждый столбец, заполните пустые места и нажмите на колоду.</p>':
    '<p>Соберите каждую масть в своём доме от туза до короля. В столбцах чередуйте цвета по убыванию, например положите красную семёрку на чёрную восьмёрку. В пустом столбце начните с короля.</p><p>Открывайте '+(mode==='three'?'по три карты':'по одной карте')+'. Доступна верхняя карта сброса. Когда колода закончится, нажмите на неё ещё раз, чтобы перевернуть сброс.</p>'
  dialog('<h2>Правила игры</h2>'+rules+'<p>Перетащите карту или стопку на место назначения либо выберите их двумя нажатиями.</p>')
}
function start(){
  const prefs=preferences.read()
  if(Object.hasOwn(saves,prefs?.mode)) mode=prefs.mode
  modePicker.value=mode
  if(['night','sea','ruby'].includes(prefs?.back)) backPicker.value=prefs.back
  storeChoices()
  $('exit').onclick=()=>{save();location.assign(gameUrl())}
  if(restore()) render()
  else restart()
  clearInterval(timer)
  timer=setInterval(updateTime,1000)
}
document.addEventListener('visibilitychange',()=>{
  if(!state) return
  syncClock()
  save()
})
window.addEventListener('pagehide',save)
registerGame('S',{title:'Косынка',route:'solitaire',panel:'solitaireGame',start})
}

{
const title='Караваны',storage='caravan-',rounds=12,basePrice=2
const goods=['Соль','Ткань','Пряности']
const cities=[
  {name:'Лазурь',x:17,y:16,stock:0},
  {name:'Ворота',x:50,y:16,market:true},
  {name:'Шатры',x:83,y:16,stock:1},
  {name:'Вереск',x:17,y:54,stock:2},
  {name:'Барханы',x:83,y:54,stock:2},
  {name:'Оазис',x:50,y:53,market:true},
  {name:'Рубеж',x:50,y:87,market:true}
]
const roads=[[0,1],[1,2],[0,3],[2,4],[1,5],[3,5],[4,5],[3,6],[4,6],[5,6]]
const near=cities.map((_,city)=>roads.flatMap(([a,b])=>a===city?[b]:b===city?[a]:[]))
const orderBook=[
  {city:5,good:2,value:5},{city:1,good:0,value:5},{city:1,good:1,value:5},
  {city:6,good:0,value:7},{city:5,good:1,value:6},{city:5,good:0,value:6},
  {city:6,good:2,value:5},{city:6,good:1,value:7},{city:1,good:2,value:6}
]
const load=7,sell=8,stride=16
function empty(first=0,round=1){
  const firstOrder=((round-1)*3)%orderBook.length
  return {first,turn:first,moves:[],coins:[0,0],routes:[
    [{city:0,cargo:null},{city:3,cargo:null}],
    [{city:2,cargo:null},{city:4,cargo:null}]
  ],orders:Array.from({length:3},(_,i)=>(firstOrder+i)%orderBook.length),next:(firstOrder+3)%orderBook.length}
}
function orderSlot(game,caravan){
  return game.orders.findIndex(id=>{
    const order=orderBook[id]
    return order.city===caravan.city && order.good===caravan.cargo
  })
}
function canPlay(game,action){
  if(game.moves.length>=rounds*2 || !Number.isInteger(action) || action<0) return false
  const caravan=game.routes[game.turn][Math.floor(action/stride)]
  if(!caravan) return false
  const step=action%stride
  if(step===load) return caravan.cargo===null && cities[caravan.city].stock!==undefined
  if(step===sell) return caravan.cargo!==null && cities[caravan.city].market===true
  return near[caravan.city].includes(step)
}
function play(game,action){
  if(!canPlay(game,action)) return false
  const player=game.turn,number=Math.floor(action/stride)
  const caravan=game.routes[player][number]
  const step=action%stride
  let description
  if(step===load){
    caravan.cargo=cities[caravan.city].stock
    description='загрузил товар «'+goods[caravan.cargo]+'».'
  } else if(step===sell){
    const slot=orderSlot(game,caravan)
    const value=slot<0?basePrice:orderBook[game.orders[slot]].value
    game.coins[player]+=value
    description=(slot<0?'продал товар':'выполнил заказ')+' за '+value+' мон.'
    if(slot>=0){
      while(game.orders.includes(game.next)) game.next=(game.next+1)%orderBook.length
      game.orders[slot]=game.next
      game.next=(game.next+1)%orderBook.length
    }
    caravan.cargo=null
  } else {
    caravan.city=step
    description='прибыл в город «'+cities[step].name+'».'
  }
  game.last='Игрок '+(player+1)+', караван '+(number+1)+': '+description
  game.moves.push(action)
  game.turn=1-game.turn
  return true
}
function replay(first,moves,round){
  if((first!==0 && first!==1) || !Array.isArray(moves) || moves.length>rounds*2) return null
  const game=empty(first,round)
  for(const action of moves) if(!play(game,action)) return null
  return game
}
function winner(game){
  if(game.moves.length<rounds*2) return undefined
  if(game.coins[0]===game.coins[1]) return null
  return game.coins[0]>game.coins[1]?0:1
}
const map=$('caravanMap'),fleet=$('caravanFleet'),orders=$('caravanOrders')
const pins=[],markers=[],fleetButtons=[]
let current,enabled=false,selected=0,lastMoves=-1
function create(tag,classes,text){
  const node=document.createElement(tag)
  node.className=classes
  if(text!==undefined) node.textContent=text
  return node
}
for(const [a,b] of roads){
  const from=cities[a],to=cities[b]
  const line=create('span','caravanRoad')
  line.style.left=from.x+'%'
  line.style.top=from.y+'%'
  line.style.width=Math.hypot(to.x-from.x,to.y-from.y)+'%'
  line.style.transform='rotate('+Math.atan2(to.y-from.y,to.x-from.x)+'rad)'
  line.setAttribute('aria-hidden','true')
  map.append(line)
}
for(const [i,city] of cities.entries()){
  const pin=create('button','caravanCity')
  pin.type='button'
  pin.style.left=city.x+'%'
  pin.style.top=city.y+'%'
  const tokens=create('span','caravanTokens')
  pin.append(create('strong','',city.name),create('small','',city.market?'Рынок':goods[city.stock]),tokens)
  pin.onclick=()=>room.choose(stride*selected+i)
  map.append(pin)
  pins.push(pin)
  markers.push(tokens)
}
for(let i=0;i<2;i++){
  const button=create('button','caravanSelect')
  button.type='button'
  button.onclick=()=>{selected=i;paint()}
  fleet.append(button)
  fleetButtons.push(button)
}
$('caravanLoad').onclick=()=>room.choose(stride*selected+load)
$('caravanSell').onclick=()=>room.choose(stride*selected+sell)

function paint(){
  const game=current
  const active=game.routes[game.turn][selected]
  for(const [i,pin] of pins.entries()){
    pin.setAttribute('aria-disabled',String(!enabled || !canPlay(game,stride*selected+i)))
    pin.classList.toggle('current',active.city===i)
    markers[i].replaceChildren()
  }
  game.routes.forEach((caravans,player)=>caravans.forEach((caravan,i)=>{
    const token=create('span','caravanToken player'+player,String(i+1))
    token.title='Игрок '+(player+1)+', караван '+(i+1)+(caravan.cargo===null?'':', груз: '+goods[caravan.cargo])
    token.setAttribute('aria-label',token.title)
    markers[caravan.city].append(token)
  }))
  for(const [i,button] of fleetButtons.entries()){
    const caravan=game.routes[game.turn][i]
    button.setAttribute('aria-pressed',String(i===selected))
    button.disabled=!enabled
    button.replaceChildren(create('strong','', 'Караван '+(i+1)),
      create('small','',cities[caravan.city].name+' · '+(caravan.cargo===null?'пустой':goods[caravan.cargo])))
  }
  const slot=orderSlot(game,active)
  $('caravanLoad').disabled=!enabled || !canPlay(game,stride*selected+load)
  $('caravanLoad').textContent=cities[active.city].stock===undefined?'Загрузить товар':'Загрузить: '+goods[cities[active.city].stock]
  $('caravanSell').disabled=!enabled || !canPlay(game,stride*selected+sell)
  $('caravanSell').textContent=slot<0?'Продать за '+basePrice:'Сдать заказ за '+orderBook[game.orders[slot]].value
  orders.replaceChildren(...game.orders.map(id=>{
    const order=orderBook[id]
    const item=create('li','caravanOrder')
    const details=create('span','')
    details.append(create('strong','',goods[order.good]),create('small','',cities[order.city].name))
    item.append(details,create('b','caravanValue',String(order.value)))
    return item
  }))
}
const chat=createRoomChat({
  form:$('caravanChatForm'),input:$('caravanMessage'),button:$('caravanSend'),messages:$('caravanMessages')
})
const room=createTurnRoom({
  prefix:'caravan',title,storage,empty,play,canPlay,replay,winner,chat,
  renderBoard(game,active,local){
    if(game.moves.length!==lastMoves) selected=0
    lastMoves=game.moves.length
    current=game
    enabled=active
    $('caravanChat').hidden=local
    const activity=$('caravanActivity')
    if(activity.textContent!==(game.last||'')) activity.textContent=game.last||''
    $('caravanRound').textContent='Раунд '+Math.min(rounds,Math.floor(game.moves.length/2)+1)+' / '+rounds
    for(const i of [0,1]){
      const score=$('caravanScore'+i)
      score.textContent=game.coins[i]+' мон.'
      score.parentElement.classList.toggle('active',winner(game)===undefined && game.turn===i)
    }
    paint()
  }
})
$('caravanRules').onclick=()=>dialog('<h2>Правила игры</h2><p>Выберите один из своих двух караванов. За ход можно проехать по одной дороге, загрузить товар на складе или продать груз на рынке. В караван помещается один товар.</p><p>Обычная продажа приносит 2 монеты. Доставьте товар на рынок, указанный в общем заказе, чтобы получить больше. Выполненный заказ заменяется новым.</p><p>После 12 раундов побеждает тот, кто заработал больше монет.</p>')
registerGame('C',{title,route:'caravan',rooms:true,panel:'caravanGame',localMode:'local',roomStorage:storage,start:room.start})
}

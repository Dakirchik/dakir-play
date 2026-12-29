const Durak = (() => {
  const modes={
    standard:'Подкидной',
    neighbors:'Подкидной соседями',
    transfer:'Переводной'
  }
  const ranks=['6','7','8','9','10','В','Д','К','Т']
  const suits=['♠','♥','♣','♦']
  const suit=card=>Math.floor(card/9)
  const rank=card=>card%9
  const label=card=>ranks[rank(card)]+suits[suit(card)]
  const beats=(card,attack,trump)=>suit(card)===suit(attack)?rank(card)>rank(attack):suit(card)===trump

  function shuffle(){
    const deck=Array.from({length:36},(_,card)=>card)
    for(let i=deck.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
    return deck
  }
  const step=(ids,seat,delta=1)=>ids[(ids.indexOf(seat)+delta+ids.length)%ids.length]
  function circle(ids,start){
    if(ids.includes(start)){
      const i=ids.indexOf(start)
      return ids.slice(i).concat(ids.slice(0,i))
    }
    const i=ids.findIndex(seat=>seat>start)
    return i<0?ids:ids.slice(i).concat(ids.slice(0,i))
  }
  function finish(state){
    const {seats,hands}=state
    state.live=seats.filter(id=>hands[id].length)
    if(state.live.length<=1){
      state.finished=true
      state.turn=null
      state.loser=state.live[0]??null
    }
  }
  function begin(state,attacker){
    state.attacker=attacker
    state.defender=step(state.live,attacker)
    state.limit=Math.min(6,state.hands[state.defender].length)
    state.table=[]
    state.taking=false
    state.passed=[]
    state.turn=attacker
  }
  function start(count,mode,deck=shuffle()){
    const stock=deck.slice(),trump=stock[0],seats=Array.from({length:count},(_,i)=>i)
    const hands=seats.map(()=>stock.splice(-6))
    const lowest=hands.map(hand=>Math.min(Infinity,...hand.filter(card=>suit(card)===suit(trump))))
    const attacker=lowest.indexOf(Math.min(...lowest))
    const state={mode,stock,trump,seats,live:seats,hands,finished:false,loser:null,discarded:0}
    begin(state,attacker)
    return state
  }
  function closeBout(state){
    const {attacker,defender,taking,table,stock,hands}=state
    if(taking) hands[defender].push(...table.flatMap(row=>[row.attack,row.defense].filter(card=>card!==null)))
    else state.discarded+=table.length*2
    const order=circle(state.live,attacker).filter(id=>id!==defender).concat(defender)
    for(const id of order) while(stock.length && hands[id].length<6) hands[id].push(stock.pop())
    if(!stock.length)finish(state)
    if(state.finished){
      state.table=[]
      return
    }
    const following=taking?step(state.live.includes(defender)?state.live:state.seats,defender):defender
    begin(state,circle(state.live,following)[0])
  }
  function throwers(state){
    const {live,attacker,defender,mode}=state
    const neighbors=[step(live,defender,-1),step(live,defender)]
    return circle(live,attacker).filter(id=>id!==defender&&(mode!=='neighbors'||neighbors.includes(id)))
  }
  function awaitThrow(state){
    const {table,limit,hands,passed}=state
    const next=table.length<limit && throwers(state).find(id=>hands[id].length&&!passed.includes(id))
    if(next===false||next===undefined) closeBout(state)
    else state.turn=next
  }
  function choices(state,id){
    if(state.finished||state.turn!==id)return {cards:{},pass:false,take:false}
    const {table,hands,attacker,defender,live,limit,mode,taking,trump}=state
    const cards={},targets={}
    const open=table.findIndex(row=>row.defense===null)
    if(id===defender){
      const next=step(live,defender)
      const attack=table[open].attack
      const transfer=mode==='transfer' && table.every(row=>row.defense===null&&rank(row.attack)===rank(attack)) &&
        table.length<6 && hands[next].length>table.length
      for(const card of hands[id]){
        const actions=[]
        const covered=table.flatMap((row,index)=>row.defense===null&&beats(card,row.attack,suit(trump))?[index]:[])
        if(covered.length){
          actions.push('cover')
          targets[card]=covered
        }
        if(transfer&&rank(card)===rank(attack))actions.push('transfer')
        if(actions.length)cards[card]=actions
      }
      return {cards,targets,pass:false,take:true}
    }
    const ranksOnTable=new Set(table.flatMap(row=>[row.attack,row.defense].filter(card=>card!==null).map(rank)))
    for(const card of hands[id]){
      if(table.length<limit && (!table.length&&id===attacker||ranksOnTable.has(rank(card))))cards[card]=['throw']
    }
    return {cards,pass:!!table.length,take:false,taking}
  }
  function play(state,id,action,card,target){
    const allowed=choices(state,id)
    if(action==='take'&&allowed.take){
      state.taking=true
      state.passed=[]
      awaitThrow(state)
      return true
    }
    if(action==='pass'&&allowed.pass){
      state.passed.push(id)
      awaitThrow(state)
      return true
    }
    if(!Number.isInteger(card)||!allowed.cards[card]?.includes(action))return false
    const cover=action==='cover'?(target??allowed.targets[card][0]):null
    if(action==='cover'&&!allowed.targets[card].includes(cover))return false
    const {hands,table}=state
    hands[id].splice(hands[id].indexOf(card),1)
    if(action==='cover'){
      table[cover].defense=card
      state.passed=[]
      if(table.every(row=>row.defense!==null)) awaitThrow(state)
      return true
    }
    table.push({attack:card,defense:null})
    state.passed=[]
    if(action==='transfer'){
      state.attacker=id
      state.defender=step(state.live,id)
      state.limit=Math.min(6,hands[state.defender].length)
    }
    if(state.taking)awaitThrow(state)
    else state.turn=state.defender
    return true
  }
  function view(state,id){
    const {mode,stock,trump,attacker,defender,table,turn,taking,finished,loser}=state
    return {mode,stock:stock.length,trump,attacker,defender,table:table.map(row=>({...row})),
      turn,taking,finished,loser,counts:state.hands.map(hand=>hand.length),retired:state.seats.filter(seat=>!state.live.includes(seat)),
      hand:state.hands[id].slice().sort((a,b)=>a-b),allowed:choices(state,id)}
  }
  return {modes,suits,suit,label,start,play,view}
})()

{
const letters='АБВГДЕЖЗИК'
const names=['','Катер','Эсминец','Крейсер','Линкор']
const sizes=[4,3,3,2,2,2,1,1,1,1]
const row=n=>Math.floor(n/10)
function touches(n,m){
  return Math.abs(n%10-m%10)<=1 && Math.abs(row(n)-row(m))<=1
}
function fits(fleet,ship) {
  const occupied=fleet.flat()
  return ship.every(n=>n<100 && !occupied.some(m=>touches(n,m)))
}
function place(n,size,vertical) {
  if(!vertical && n%10+size>10) return []
  return Array.from({length:size},(_,i)=>n+i*(vertical?10:1))
}
function randomFleet(){
  const ships=[]
  for(const size of sizes) {
    const choices=[]
    for(let n=0;n<100;n++) for(const vertical of [true,false]) {
      const ship=place(n,size,vertical)
      if(ship.length && fits(ships,ship)) choices.push(ship)
    }
    if(!choices.length) return randomFleet()
    ships.push(choices[Math.floor(Math.random()*choices.length)])
  }
  return ships
}
$('rules').onclick=()=>dialog(`<h2>Правила игры</h2>
<p>Расставьте 10 кораблей по вертикали или горизонтали. Между кораблями оставьте хотя бы одну клетку, даже по диагонали.</p>
<p>Нажмите на корабль, затем на новую клетку для его перемещения. Кнопка «Повернуть» меняет направление. Красные крестики показывают, где корабли соприкасаются. Чтобы снять его, выберите «Убрать».</p>
<p>Когда оба игрока готовы, первым стреляет создатель комнаты. В реванше первым ходит второй игрок. Попадание даёт ещё один выстрел. При промахе ход переходит сопернику.</p>
<p>В обычном режиме точки показывают промахи и пустые клетки вокруг потопленных кораблей. В сложном промахи исчезают, и повторный выстрел по пустой клетке снова передаёт ход сопернику.</p>
<p>Оранжевая клетка с крестом — повреждённая палуба. Потопленный корабль целиком покрывается диагональной штриховкой. Побеждает тот, кто первым потопит флот соперника.</p>
<p>На поле соперника можно пометить клетку правой кнопкой мыши или включить «Пометки» и нажать на клетку. Повторное нажатие снимает пометку.</p>`)
function beginPlacement(ship,length){
  selected=ship
  size=length
  vertical=ship?.[1]-ship?.[0]===10
  // Start with a visible example, even before a touch or mouse movement.
  anchor=ship?.[0] ?? 43
  if(!ship){
    const distance=n=>Math.abs(n%10-4)+Math.abs(row(n)-4)
    const free=mine.map((_,n)=>n).filter(n=>candidate(n).valid)
    if(free.length) anchor=free.sort((a,b)=>distance(a)-distance(b))[0]
  }
  render()
}

function candidate(n){
  const rest=fleet.filter(s=>s!==selected)
  const available=10-(vertical?row(n):n%10)
  const cells=place(n,Math.min(size,available),vertical)
  const blocked=new Set(),neighbors=new Set()
  const occupied=rest.flat()
  for(const cell of cells){
    for(const other of occupied){
      if(touches(cell,other)){
        blocked.add(cell)
        neighbors.add(other)
      }
    }
  }
  const overflow=cells.length<size
  return {cells,blocked,neighbors,overflow,valid:!overflow && !blocked.size}
}

function preview(n){
  for(const cell of $('mine').querySelectorAll('.ghost,.obstacle')){
    cell.classList.remove('ghost','blocked','obstacle','endRight','endBottom')
  }
  if(!size || local.ready) return
  anchor=n
  const draft=candidate(n)
  for(const i of draft.cells) mine[i].classList.add('ghost')
  for(const i of draft.blocked) mine[i].classList.add('blocked')
  for(const i of draft.neighbors) mine[i].classList.add('obstacle')
  if(draft.overflow) mine[draft.cells.at(-1)].classList.add(vertical?'endBottom':'endRight')
  const reason=draft.overflow?'Корабль выходит за край поля.':draft.blocked.size?'Корабли соприкасаются. Оставьте одну клетку между ними.':''
  $('feedback').textContent=reason
  $('feedback').hidden=!reason
}

function commitPlacement(n){
  const draft=candidate(n)
  if(!draft.valid) return preview(n)
  redistribute([...fleet.filter(s=>s!==selected),draft.cells])
}

function rotate(){
  vertical=!vertical
  if(selected && anchor===selected[0] && candidate(anchor).valid) {
    return commitPlacement(anchor)
  }
  updateRotation()
  preview(anchor)
}

function edit(n){
  if(local.ready) return
  if(!size){
    const ship=fleet.find(s=>s.includes(n))
    if(ship) beginPlacement(ship,ship.length)
    return
  }
  if(selected?.includes(n) && size>1){
    anchor=selected[0]
    rotate()
  } else commitPlacement(n)
}

function updateRotation(){
  const direction=vertical?'вертикально':'горизонтально'
  $('rotate').ariaLabel='Повернуть. Сейчас '+direction
  $('rotate').classList.toggle('vertical',vertical)
  $('direction').replaceChildren()
  for(let i=0;i<size;i++) $('direction').append(document.createElement('i'))
}

function placementControls(){
  const active=!!size && !local.ready
  $('placement').hidden=!active
  $('mine').classList.toggle('placing',active)
  $('feedback').hidden=true
  if(!active) return
  $('rotate').hidden=size===1
  $('remove').hidden=!selected
  updateRotation()
  preview(anchor)
}
$('rotate').onclick=rotate
$('cancelPlace').onclick=()=>redistribute(fleet)
$('remove').onclick=()=>redistribute(fleet.filter(ship=>ship!==selected))

function redistribute(ships){
  selected=null
  size=0
  fleet=ships
  render()
}
$('shuffle').onclick=()=>redistribute(randomFleet())
$('clear').onclick=()=>redistribute([])
function board(id){
  const cells=[]
  const container=$(id)
  for(let y=-1;y<10;y++) for(let x=-1;x<10;x++){
    const n=y*10+x
    if(x<0 || y<0){
      const label=document.createElement('span')
      label.textContent=x>=0?letters[x]:y>=0?y+1:''
      container.append(label)
    } else {
      const cell=document.createElement('button')
      cell.dataset.index=n
      cell.onclick=e=>{
        if(id==='enemy'){
          if(cell.getAttribute('aria-disabled')==='true') return
          if(marking || notes.has(n)) return toggleNote(n)
          return fire(n)
        }
        if(e.detail && performance.now()-dragEnd<300) return
        edit(n)
      }
      cells.push(cell)
      container.append(cell)
    }
  }
  return cells
}
const mine=board('mine'),enemy=board('enemy')
function alreadyMarked(board,n){
  return (mode==='hard'?board.hits:board.shots).includes(n)
}
function knownWater(board,n){
  return mode==='normal' && !board.hits.includes(n) &&
    board.sunk.some(ship=>ship.some(cell=>touches(cell,n)))
}
const notes=new Set()
let marking=false
function toggleNote(n){
  if(!playing() || pending===n || alreadyMarked(remote,n) || knownWater(remote,n)) return
  if(!notes.delete(n)) notes.add(n)
  render()
}
$('enemy').oncontextmenu=e=>{
  const cell=e.target.closest('.cell')
  if(!cell) return
  e.preventDefault()
  toggleNote(Number(cell.dataset.index))
}
$('markCells').onclick=()=>{
  marking=!marking
  render()
}
const resultLabel={miss:', промах',hit:', попадание',sunk:', потоплен',water:', пустая клетка вокруг потопленного корабля'}
function paint(cells,ships,board,disabled){
  const {hits}=board
  cells.forEach((cell,n)=>{
    const ship=ships.find(s=>s.includes(n))
    let cls='cell'+(n<10?' top':'')+(n%10===0?' start':'')
    if(ship){
      cls+=' deck'
      if(ship===selected) cls+=' selected'
      for(const [delta,side] of [[-1,'left'],[1,'right'],[-10,'above'],[10,'below']]) if(ship.includes(n+delta)) cls+=' '+side
    }
    const marked=alreadyMarked(board,n)
    let result=''
    if(marked){
      if(!hits.includes(n)) result='miss'
      else result=ship?.every(m=>hits.includes(m))?'sunk':'hit'
    } else if(knownWater(board,n)) result='water'
    const unavailable=marked || result==='water'
    const note=cells===enemy && !unavailable && !ship && notes.has(n)
    if(note) cls+=' note'
    if(result) cls+=' '+result
    if(result && last?.n===n && (cells===enemy)===last.mine) cls+=' last'
    cell.ariaLabel=letters[n%10]+(row(n)+1)+(resultLabel[result] || (note?', пометка':ship?', корабль':''))
    cell.className=cls
    if(cells===enemy){
      cell.setAttribute('aria-disabled',String(disabled || unavailable))
      cell.tabIndex=disabled || unavailable?-1:0
    } else cell.disabled=disabled || unavailable
  })
}
function followPointer(cell){
  if(!size || local.ready || !cell?.matches('#mine .cell')) return
  const n=Number(cell.dataset.index)
  const next=selected?.includes(n)?selected[0]:n
  if(anchor!==next) preview(next)
}
$('mine').onpointerover=e=>{
  if(e.pointerType!=='touch') followPointer(e.target)
}
$('mine').onfocusin=e=>followPointer(e.target)

// A tap uses the normal button action. A slide previews each cell before release.
let drag=null
$('mine').onpointerdown=e=>{
  if(!size || local.ready || e.pointerType!=='touch' || !e.isPrimary || !e.target.matches('.cell')) return
  dragEnd=-Infinity
  drag={id:e.pointerId,cell:e.target}
  followPointer(e.target)
}
$('mine').onpointermove=e=>{
  if(drag?.id!==e.pointerId) return
  const cell=document.elementFromPoint(e.clientX,e.clientY)
  if(cell!==drag.cell) drag.moved=true
  followPointer(cell)
}
$('mine').onpointercancel=()=>{drag=null}
$('mine').onpointerup=e=>{
  if(drag?.id!==e.pointerId) return
  const moved=drag.moved
  drag=null
  if(!moved) return
  const cell=document.elementFromPoint(e.clientX,e.clientY)
  if(cell?.matches('#mine .cell')) commitPlacement(Number(cell.dataset.index))
  // Touch browsers also generate a click after a drag.
  dragEnd=performance.now()
}
let dragEnd=-Infinity
let fleet,selected,size,vertical,last,anchor
let opponent=''
let mode='normal'
let code,host,bot,link,online,registered,problem,animating=false
let local,remote,round,seat,guest,pending,botFleet,revealedFleet
let effectTimer,botTimer
let countdownTimer,deadline=0
function stopCountdown(){
  clearTimeout(countdownTimer)
  deadline=0
  $('countdown').hidden=true
}

// Each player signals completion so even a delayed peer gets all three seconds.
function updateCountdown(){
  const both=local.ready && remote.ready
  if(!both || !online || local.started){
    stopCountdown()
    return
  }
  if(!deadline) deadline=performance.now()+3000
  tick()
}
function tick(){
  clearTimeout(countdownTimer)
  const left=deadline-performance.now()
  if(left<=0){
    stopCountdown()
    local.started=true
    sync()
    render()
    scheduleBot()
    return
  }
  const seconds=Math.ceil(left/1000)
  const first=$('countdown').hidden
  $('countdown').hidden=false
  if(first && matchMedia('(max-width:800px)').matches) $('mine').scrollIntoView({block:'center'})
  $('seconds').textContent=seconds
  $('status').textContent='До боя · '+seconds
  countdownTimer=setTimeout(tick,Math.ceil(left-(seconds-1)*1000))
}
function blank(ready=false){
  return {ready,started:ready,shots:[],hits:[],sunk:[],again:false}
}
const soloSave='play-battle-solo-v1'
function save(){
  if(!bot && !code) return
  const data={host,seat,guest,round,local,remote,fleet,pending,last,mode,revealedFleet}
  try {
    if(bot) localStorage.setItem(soloSave,JSON.stringify({...data,botFleet,notes:[...notes]}))
    else sessionStorage.setItem('fleet-'+code,JSON.stringify(data))
  } catch {}
}
function soloSaveValid(stored){
  const validBoard=board=>Array.isArray(board?.shots) && Array.isArray(board.hits) && Array.isArray(board.sunk)
  return Number.isSafeInteger(stored?.round) && stored.round>0 &&
    Array.isArray(stored.fleet) && stored.fleet.length<=10 &&
    stored.fleet.every(ship=>Array.isArray(ship) && ship.every(n=>Number.isInteger(n) && n>=0 && n<100)) &&
    validBoard(stored.local) && validBoard(stored.remote) && validReveal(stored.botFleet,stored.remote)
}
function fresh(number){
  stopCountdown()
  clearTimeout(effectTimer)
  animating=false
  notes.clear()
  marking=false
  local=blank()
  remote=blank(bot)
  revealedFleet=null
  round=number
  pending=null
  last=null
  if(bot) botFleet=randomFleet()
  redistribute(randomFleet())
}
function invite(){showInvite(code,'Морской бой')}
$('invite').onclick=invite
function start(room,creator,computer=false,offer=null){
  $('setup').insertBefore($('profile'),$('modes'))
  code=room
  host=creator
  bot=computer
  opponent=bot?'Компьютер':''
  online=registered=bot
  problem=''
  $('lobby').hidden=true
  $('game').hidden=false
  $('exit').hidden=false
  $('notice').textContent=''
  $('battleNew').hidden=!bot
  let stored
  try {stored=JSON.parse(bot?localStorage.getItem(soloSave):sessionStorage.getItem('fleet-'+code))} catch {}
  seat=generate(24)
  guest=null
  if(bot?soloSaveValid(stored):stored?.host===host){
    ;({seat,guest,round,local,remote,fleet,pending,last,revealedFleet}=stored)
    mode=stored.mode==='hard'?'hard':'normal'
    if(bot){
      botFleet=stored.botFleet
      notes.clear()
      if(Array.isArray(stored.notes)) for(const n of stored.notes) if(Number.isInteger(n) && n>=0 && n<100) notes.add(n)
    }
    if(local.ready && remote.ready && (local.shots.length || remote.shots.length)){
      local.started=remote.started=true
    }
    redistribute(fleet)
  } else fresh(1)
  if(bot) scheduleBot()
  if(!bot){
    connect(!!offer,offer)
  }
}
let showDirect
$('direct').onclick=()=>{
  if(online || bot) return
  if(showDirect) return showDirect()
  connect(true)
}
let reopenTimer
function connect(manual=false,incoming=null){
  clearTimeout(reopenTimer)
  link?.stop()
  showDirect=null
  online=registered=false
  problem=''
  render()
  const events={
    accept:token=>typeof token==='string' && (!guest || guest===token),
    registered(){
      registered=true
      render()
      if(host && !online && !guest && !$('modal').open) invite()
    },
    open(token){
      if(host) guest=token
      online=true
      closeConnectionDialog()
      showDirect=null
      sync()
      render()
    },
    offline(){
      online=false
      render()
    },
    reconnect(){
      reopenTimer=setTimeout(()=>connect(),1200)
    },
    error(reason){
      problem=reason
      online=false
      if($('url') || $('pairStatus')) $('modal').close()
      showDirect=null
      render()
    },
    receive
  }
  if(manual){
    try {link=directRoom(code,host,seat,events)}
    catch {return events.error('Не удалось запустить WebRTC. Откройте игру в Chrome или Safari.')}
    problem='Прямое соединение · '+code
    showDirect=directInvite(code,host,link,incoming)
    render()
  } else {
    link=connectRoom(code,host,seat,events)
  }
}
$('nickname').addEventListener('change',()=>{
  if(!local || local.ready) return
  sync()
  render()
})
function sync(){
  if(bot || !online) return
  const data={type:'state',round,board:local,pending,mode,nickname:playerName($('nickname').value)}
  if(remote.hits.length===20) data.reveal=fleet
  link.send(data)
}
function validReveal(ships,board){
  if(!Array.isArray(ships) || ships.length!==sizes.length) return false
  const placed=[]
  for(const ship of ships){
    if(!Array.isArray(ship) || !ship.length || ship.length>4 ||
        !ship.every(n=>Number.isInteger(n) && n>=0 && n<100)) return false
    const sorted=[...ship].sort((a,b)=>a-b)
    const contiguous=[false,true].some(vertical=>{
      const expected=place(sorted[0],ship.length,vertical)
      return expected.length===sorted.length && expected.every((n,i)=>n===sorted[i])
    })
    if(!contiguous || !fits(placed,sorted)) return false
    placed.push(sorted)
  }
  if(placed.map(ship=>ship.length).sort((a,b)=>b-a).some((length,i)=>length!==sizes[i])) return false
  const occupied=new Set(placed.flat())
  return board.shots.every(n=>occupied.has(n)===board.hits.includes(n))
}
function receive(data){
  if(data?.type!=='state' || !Number.isInteger(data.round)) return
  if(data.round===round+1 && local.again) fresh(data.round)
  if(data.round!==round) return
  const next=data.board
  const valid=n=>Number.isInteger(n) && n>=0 && n<100
  if(!next || !Array.isArray(next.shots) || !Array.isArray(next.hits) || !Array.isArray(next.sunk)) return
  if(!next.shots.every(valid) || !next.hits.every(n=>next.shots.includes(n)) ||
      !next.sunk.every(ship=>Array.isArray(ship) && ship.length && ship.every(n=>next.hits.includes(n)))) return
  opponent=playerName(data.nickname)
  if(!host && !(local.started && remote.started)){
    mode=data.mode==='hard'?'hard':'normal'
  }
  if(next.shots.length>remote.shots.length){
    if(next.shots.length!==remote.shots.length+1 || next.shots.at(-1)!==pending) return
    const n=pending
    pending=null
    remote=next
    if(remote.hits.length===20) sync()
    impact(n,true)
  } else if(next.shots.length===remote.shots.length) remote=next
  if(local.hits.length===20 && data.reveal && validReveal(data.reveal,remote)) revealedFleet=data.reveal
  if(local.again && remote.again){
    fresh(round+1)
    sync()
  } else if(valid(data.pending) && playing() && !mineTurn() && !alreadyMarked(local,data.pending)){
    resolve(local,fleet,data.pending)
    sync()
    impact(data.pending,false)
  } else {
    render()
  }
}
function playing(){return local.ready && remote.ready && local.started && remote.started && !finished()}
function finished(){return local.hits.length===20 || remote.hits.length===20}
function mineTurn(){
  const mine=remote.shots.length-remote.hits.length
  const theirs=local.shots.length-local.hits.length
  return mine===theirs?host===(round%2===1):mine<theirs
}
function resolve(board,ships,n){
  board.shots.push(n)
  const ship=ships.find(s=>s.includes(n))
  if(ship){
    board.hits.push(n)
    if(ship.every(x=>board.hits.includes(x))) board.sunk.push(ship)
  }
}
function fire(n){
  if(!online || !playing() || !mineTurn() || animating || pending!=null || alreadyMarked(remote,n) || knownWater(remote,n)) return
  if(bot){
    resolve(remote,botFleet,n)
    impact(n,true)
  } else {
    pending=n
    sync()
    render()
  }
}
function botTarget({shots,hits,sunk}){
  const wrecks=sunk.flat()
  const wounds=hits.filter(n=>!wrecks.includes(n))
  const open=Array.from({length:100},(_,n)=>n).filter(n=>!shots.includes(n))
  const available=open.filter(n=>!wrecks.some(m=>touches(n,m)) &&
    !wounds.some(m=>Math.abs(row(n)-row(m))===1 && Math.abs(n%10-m%10)===1))
  const adjacent=(n,m)=>Math.abs(row(n)-row(m))+Math.abs(n%10-m%10)===1
  const targets=available.filter(n=>wounds.some(m=>{
    if(!adjacent(n,m)) return false
    const neighbor=wounds.find(other=>adjacent(m,other))
    return neighbor===undefined || (row(n)===row(m))===(row(m)===row(neighbor))
  }))
  const choices=targets.length?targets:available.length?available:open
  return choices[Math.floor(Math.random()*choices.length)]
}
function scheduleBot(){
  clearTimeout(botTimer)
  if(!bot || !playing() || mineTurn()) return
  botTimer=setTimeout(()=>{
    const n=botTarget(local)
    resolve(local,fleet,n)
    impact(n,false)
  },700)
}
$('ready').onclick=()=>{
  if((local.ready && remote.ready) || fleet.length!==10) return
  selected=null
  size=0
  local.ready=!local.ready
  local.started=false
  sync()
  render()
  if(!local.ready && matchMedia('(max-width:800px)').matches) $('mine').scrollIntoView({block:'center'})
}
function again(){
  if(bot){fresh(round+1);scheduleBot();return}
  local.again=true
  if(remote.again) fresh(round+1)
  sync()
  render()
}
$('battleRestart').onclick=()=>{
  if(bot || !online || local.again || finished()) return
  const message=remote.again?'Соперник уже согласился. Текущая партия завершится.':'Текущая партия завершится после подтверждения соперника.'
  dialog('<h2>Начать новую игру?</h2><p>'+message+'</p><button class="primary" id="battleConfirmRestart">Подтвердить</button>')
  const requestedRound=round
  $('battleConfirmRestart').onclick=()=>{
    $('modal').close()
    if(round===requestedRound && online && !local.again && !finished()) again()
  }
}
$('battleNew').onclick=()=>{
  if(!bot) return
  dialog('<h2>Начать новую партию?</h2><p>Текущая партия с компьютером будет заменена.</p><button class="primary" id="battleConfirmNew">Новая партия</button>')
  $('battleConfirmNew').onclick=()=>{
    $('modal').close()
    clearTimeout(botTimer)
    fresh(1)
  }
}
$('retry').onclick=()=>connect()
$('exit').onclick=()=>{
  if(bot){
    save()
    clearTimeout(botTimer)
    location.assign(gameUrl())
    return
  }
  dialog('<h2>Вернуться к играм?</h2><p>Текущая партия завершится.</p><button class="primary" id="leave">К списку игр</button>')
  $('leave').onclick=()=>{
    clearTimeout(reopenTimer)
    link?.send({type:'leave'})
    if(code) sessionStorage.removeItem('fleet-'+code)
    location.assign(gameUrl())
  }
}

let audioContext
$('sound').innerHTML=icon('mute')
$('sound').onclick=()=>{
  if(audioContext){
    audioContext.close()
    audioContext=null
  } else {
    audioContext=new AudioContext()
    audioContext.resume()
  }
  $('sound').innerHTML=icon(audioContext?'volume':'mute')
  $('sound').ariaLabel=audioContext?'Выключить звук':'Включить звук'
}
function boom(hit){
  const ctx=audioContext
  if(!ctx) return
  const buffer=ctx.createBuffer(1,ctx.sampleRate*(hit?.58:.28),ctx.sampleRate)
  const samples=buffer.getChannelData(0)
  for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*Math.pow(1-i/samples.length,3)
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  source.buffer=buffer
  filter.frequency.value=hit?720:3100
  filter.frequency.exponentialRampToValueAtTime(hit?60:580,ctx.currentTime+buffer.duration)
  gain.gain.value=hit?.8:.2
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start()
}
function burst(cell,hit,sunk){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const layer=document.createElement('span')
  layer.className=hit?'blast':'spray'
  layer.ariaHidden=true
  cell.append(layer)
  const duration=sunk?750:520
  const colors=hit?['#ffb020','#ff7047','#fff2c2']:['#83cdff','#e1fcff','#71a8ff']
  const range=cell.clientWidth*(sunk?2.1:1.35)
  for(let i=0;i<(sunk?28:15);i++){
    const dot=document.createElement('i')
    const angle=Math.random()*2*Math.PI
    const radius=range*(.4+Math.random()*.6)
    dot.style.backgroundColor=colors[i%3]
    layer.append(dot)
    const x=Math.cos(angle)*radius, y=hit?Math.sin(angle)*radius:-Math.abs(Math.sin(angle)*radius)
    dot.animate([{transform:'scale(0)'},{transform:'translate('+x*.65+'px,'+y+'px)',opacity:1,offset:.46},{transform:'translate('+x+'px,'+(y+range*.77)+'px) scale(.3)',opacity:0}],{duration,easing:'ease-out'})
  }
  if(hit) cell.closest('.board').animate([0,-3,3,-2,1,0].map(x=>({transform:'translateX('+x+'px)'})),230)
  setTimeout(()=>layer.remove(),duration+30)
}
function impact(n,own){
  const board=own?remote:local
  const hit=board.hits.includes(n)
  const sunk=board.sunk.some(ship=>ship.includes(n))
  last={mine:own,n,result:sunk?'Потоплен!':hit?'Попадание!':'Мимо'}
  animating=true
  render()
  burst((own?enemy:mine)[n],hit,sunk)
  boom(hit)
  clearTimeout(effectTimer)
  effectTimer=setTimeout(()=>{
    animating=false
    render()
    scheduleBot()
  },matchMedia('(prefers-reduced-motion: reduce)').matches?80:520)
}
$('modes').onchange=e=>{
  if(!host || local.ready || !['normal','hard'].includes(e.target.value)) return
  mode=e.target.value
  sync()
  render()
}
function renderMode(fight){
  const hard=mode==='hard'
  $('modes').hidden=!host || local.ready
  $('normal').checked=!hard
  $('hard').checked=hard
  $('modeHint').hidden=fight
  $('modeHint').textContent=hard?'Промахи скрыты. Повторный промах тоже стоит хода.':'Промахи и попадания остаются на поле.'
  $('modeName').hidden=host && !local.ready
  $('modeName').textContent=hard?'Сложный режим':'Обычный режим'
  $('missKey').hidden=hard
}
function connectionLabel(rival,fight){
  if(problem) return problem
  if(bot) return 'Игра с компьютером'
  if(online){
    if(fight) return rival+' · в игре'
    return rival+(remote.ready?' · флот готов':' в комнате')
  }
  if(!registered) return 'Подключение…'
  if(guest) return 'Соперник вне сети'
  return host?'Комната '+code:'Входим в комнату…'
}
function fleetSummary(id,sunk){
  const items=[]
  for(let length=4;length>=1;length--){
    const total=5-length
    const left=total-sunk.filter(ship=>ship.length===length).length
    const item=document.createElement('li')
    item.classList.toggle('depleted',left===0)
    item.setAttribute('aria-label',names[length]+': '+left+' из '+total)
    item.title=names[length]+': '+left+' из '+total
    item.innerHTML='<span class="fleetHull" aria-hidden="true">'+'<i></i>'.repeat(length)+'</span><span>'+left+'/'+total+'</span>'
    items.push(item)
  }
  $(id).replaceChildren(...items)
}
function render(){
  save()
  const ready=local.ready
  const locked=ready && remote.ready
  const fight=locked && local.started && remote.started
  const ended=finished()
  const restart=$('battleRestart')
  const incoming=!bot && online && !local.again && remote.again
  showRestartPrompt(incoming?(ended?(opponent || 'Соперник')+' предлагает реванш.':(opponent || 'Соперник')+' предлагает начать новую игру.'):null,again)
  restart.hidden=bot || ended || !online || incoming
  restart.disabled=local.again
  restart.textContent=local.again?'Ждём подтверждения':remote.again?'Принять перезапуск':'Новая игра'
  const won=remote.hits.length===20
  const rival=opponent || 'Соперник'
  $('profile').hidden=ready
  $('myName').textContent=fight && $('nickname').value?$('nickname').value:'Мой флот'
  $('opponentName').textContent=opponent || 'Поле противника'
  $('status').textContent=ended?(won?'Победа!':'Поражение'):fight?(!online?'Пауза':pending!=null?'Выстрел…':mineTurn()?'Ваш ход':'Ходит '+rival):ready?'Ждём соперника':'Расстановка кораблей'
  $('connection').textContent=connectionLabel(rival,fight)
  $('connection').classList.toggle('on',online)
  $('invite').hidden=!host || online || !registered || !!problem || !!guest
  $('retry').hidden=!(problem || guest && !online)
  $('direct').hidden=bot || online || !problem
  $('direct').textContent=showDirect?'Открыть обмен':'Связь вручную'
  renderMode(fight)
  $('target').hidden=!fight
  $('ownFleet').hidden=!fight
  $('setup').hidden=fight
  $('controls').hidden=ready || !!size
  document.querySelector('.layout').classList.toggle('fight',fight)
  $('count').textContent=fight?'Осталось '+(10-local.sunk.length)+'/10':ready?'Готов':fleet.length+' / 10'
  $('total').textContent=fleet.flat().length+' / 20 палуб'
  $('remaining').textContent='Осталось '+(10-remote.sunk.length)+'/10'
  paint(mine,fleet,local,ready)
  placementControls()
  if(fight){
    stopCountdown()
    fleetSummary('ownFleet',local.sunk)
    fleetSummary('rivalFleet',remote.sunk)
    $('markCells').disabled=ended
    $('markCells').setAttribute('aria-pressed',String(marking && !ended))
    $('enemy').classList.toggle('marking',marking && !ended)
    const reveal=ended && !won?(bot?botFleet:revealedFleet):null
    $('revealKey').hidden=!reveal
    paint(enemy,reveal || remote.sunk,remote,ended || (!marking && (!online || !mineTurn() || animating || pending!=null)))
    if(pending!=null){
      enemy[pending].setAttribute('aria-disabled','true')
      enemy[pending].tabIndex=-1
      enemy[pending].classList.add('aiming')
    }
    if(last){
      const showPosition=mode==='normal' || last.result!=='Мимо'
      const position=showPosition?' · '+letters[last.n%10]+(row(last.n)+1):''
      $('report').textContent=(last.mine?'Вы':rival)+position+' — '+last.result
    } else $('report').textContent=mineTurn()?'Выберите цель':rival+' выбирает цель'
    if(ended){
      $('report').insertAdjacentHTML('beforeend','<button class="primary" id="again"></button>')
      $('again').textContent=local.again?'Ждём ответа':bot?'Сыграть ещё':remote.again?'Принять реванш':'Реванш'
      $('again').disabled=local.again || !online
      $('again').hidden=incoming
      $('again').onclick=again
    }
    return
  }
  updateCountdown()
  $('ready').disabled=fleet.length!==10 || locked
  $('ready').classList.toggle('primary',!ready)
  $('ready').innerHTML=locked?'Оба флота готовы':ready?'Изменить расстановку':icon('check')+'Готов к бою'
  $('list').replaceChildren()
  for(let length=4;length;length--){
    const total=5-length
    const left=total-fleet.filter(ship=>ship.length===length).length
    const button=document.createElement('button')
    button.className='row'+(size===length?' active':'')
    button.innerHTML='<span class="model">'+'<i></i>'.repeat(length)+'</span>'+names[length]+'<b>'+(total-left)+' / '+total+'</b>'
    button.disabled=ready
    button.onclick=()=>{
      beginPlacement(left?null:fleet.find(ship=>ship.length===length),length)
      if(matchMedia('(max-width:800px)').matches) $('mine').scrollIntoView({block:'center'})
    }
    $('list').append(button)
  }
  $('tip').innerHTML=icon('info')+'<span>'+(locked?'Флоты готовы. Занимаем позиции.':ready?'Ваш флот готов. '+(online?'Соперник расставляет корабли.':'Отправьте другу ссылку на комнату.'):(size?'Выберите клетку для размещения.':'Нажмите на корабль, чтобы переместить его. Нажмите ещё раз, чтобы повернуть.'))+'</span>'

}
registerGame('B',{title:'Морской бой',route:'battle',panel:'game',rooms:true,sound:true,start})

}

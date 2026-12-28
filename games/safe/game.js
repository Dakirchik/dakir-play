{
const title='Общий сейф',storage='safe-'
const glyphs=[
  ['●','Круг'],['▲','Треугольник'],['◆','Ромб'],['■','Квадрат'],
  ['✦','Звезда'],['＋','Крест'],['☾','Месяц'],['⬡','Шестиугольник']
]
const maxAttempts=5
let codeSeed=0,paintedPuzzle,paintedRole
const glyphList=$('safeGlyphs'),lookup=$('safeLookup'),messages=$('safeMessages')
function puzzle(round){
  let state=(codeSeed+round*7919)%2147483647 || 1
  const next=limit=>{
    state=state*48271%2147483647
    return state%limit
  }
  function shuffled(length){
    const values=Array.from({length},(_,i)=>i)
    for(let i=length-1;i>0;i--){
      const j=next(i+1)
      ;[values[i],values[j]]=[values[j],values[i]]
    }
    return values
  }
  const numbers=shuffled(10).slice(0,glyphs.length)
  const sequence=shuffled(glyphs.length).slice(0,4).map(id=>({id,step:next(2)?1:-1}))
  const solution=sequence.map(({id,step})=>(numbers[id]+step+10)%10).join('')
  return {numbers,sequence,solution}
}
function empty(first=0,round=1){
  return {first,turn:first,round,puzzle:puzzle(round),moves:[],won:false}
}
function canPlay(game,attempt){
  return typeof attempt==='string' && /^[0-9]{4}$/.test(attempt) && !game.won && game.moves.length<maxAttempts
}
function play(game,attempt){
  if(!canPlay(game,attempt)) return false
  game.moves.push(attempt)
  game.won=attempt===game.puzzle.solution
  return true
}
function replay(first,moves,round){
  if((first!==0 && first!==1) || !Array.isArray(moves) || moves.length>maxAttempts) return null
  const game=empty(first,round)
  for(const attempt of moves) if(!play(game,attempt)) return null
  return game
}
function winner(game){
  if(game.won) return game.first
  return game.moves.length>=maxAttempts?null:undefined
}
function renderPuzzle(game,operator){
  glyphList.replaceChildren()
  lookup.replaceChildren()
  if(operator){
    for(const {id,step} of game.puzzle.sequence){
      const tile=document.createElement('li')
      const symbol=document.createElement('span')
      const label=document.createElement('small')
      symbol.textContent=glyphs[id][0]+' '+(step>0?'↑':'↓')
      label.textContent=glyphs[id][1]
      tile.append(symbol,label)
      glyphList.append(tile)
    }
  } else {
    glyphs.forEach(([symbol,name],id)=>{
      const row=document.createElement('div')
      const term=document.createElement('dt'),value=document.createElement('dd')
      term.textContent=symbol+' '+name
      value.textContent=game.puzzle.numbers[id]
      row.append(term,value)
      lookup.append(row)
    })
  }
}
function renderBoard(game,enabled,local,player,{connected,pending}){
  const operator=game.turn===player
  const terminal=winner(game)!==undefined
  $('safeRole').textContent=operator?'Оператор':'Шифровальщик'
  $('safeRoleHelp').textContent=operator?'Назовите напарнику символы и направления стрелок слева направо. Затем введите четыре цифры.':'Используйте таблицу и стрелки, которые назовёт оператор. Передайте ему четыре цифры по порядку.'
  $('safeConsole').hidden=!operator
  $('safeManual').hidden=operator
  $('safeMessage').disabled=!connected
  $('safeSend').disabled=!connected
  $('safeSubmit').disabled=!enabled
  $('safeCode').disabled=!enabled
  $('safeAttempts').textContent=game.won?'Вы открыли сейф вместе.':terminal?'Код сейфа: '+game.puzzle.solution:
    pending?'Проверяем код…':(game.moves.length?'Сейф не открылся. ':'')+'Попыток осталось: '+(maxAttempts-game.moves.length)
  if(paintedPuzzle!==game.round || paintedRole!==operator){
    paintedPuzzle=game.round
    paintedRole=operator
    $('safeCode').value=''
    renderPuzzle(game,operator)
  }
}
function onChat(text,own){
  const message=document.createElement('li'),author=document.createElement('strong')
  author.textContent=own?'Вы':'Напарник'
  message.append(author,document.createTextNode(text))
  messages.append(message)
  while(messages.children.length>60) messages.firstElementChild.remove()
  messages.scrollTop=messages.scrollHeight
}
const room=createTurnRoom({
  prefix:'safe',title,storage,empty,play,canPlay,replay,winner,renderBoard,onChat,
  resultText:game=>game.won?'Сейф открыт!':'Попытки закончились'
})
$('safeUnlock').onsubmit=e=>{
  e.preventDefault()
  const input=$('safeCode')
  if(room.choose(input.value)) input.value=''
}
$('safeChatForm').onsubmit=e=>{
  e.preventDefault()
  const input=$('safeMessage')
  if(room.sendChat(input.value)) input.value=''
}
$('safeRules').onclick=()=>dialog('<h2>Правила игры</h2><p>Оператор видит четыре символа со стрелками. Шифровальщик видит таблицу цифр и пояснение к стрелкам. Обменивайтесь подсказками в чате и найдите код за пять попыток.</p><p>После окончания можно сыграть ещё раз и поменяться ролями.</p>')
function start(code,host,computer,offer){
  codeSeed=0
  for(const char of code) codeSeed=(codeSeed*37+char.charCodeAt(0))%2147483647
  paintedPuzzle=null
  messages.replaceChildren()
  room.start(code,host,false,offer)
}
registerGame('V',{title,route:'safe',rooms:true,panel:'safeGame',roomStorage:storage,start})
}

function showRestartPrompt(message,accept){
  const panel=$('restartPrompt')
  const text=$('restartPromptText')
  panel.hidden=!message
  if(text.textContent!==(message||'')) text.textContent=message||''
  $('restartPromptAccept').onclick=message?accept:null
}
function confirmGameRestart({local,accepting=false,confirm}){
  const message=local?'Текущая партия завершится.':accepting?'Соперник уже согласился. Текущая партия завершится.':'Текущая партия завершится после подтверждения соперника.'
  dialog('<h2>Начать новую игру?</h2><p>'+message+'</p><button class="primary" id="confirmGameRestart">Подтвердить</button>')
  $('confirmGameRestart').onclick=()=>{
    $('modal').close()
    confirm()
  }
}

// Show the outcome once per round, but keep the rematch controls in sync.
function gameResult({hasBoard=true,closable=false,caption='Партия окончена'}={}){
  const screen=$('gameResult'),action=$('resultAction')
  let shown=false
  return function update(done,title,detail,playAgain,disabled=false,label='Сыграть ещё',victory=false){
    if(!done){
      if(shown) screen.close()
      shown=false
      return
    }
    $('resultCaption').textContent=caption
    $('resultTitle').textContent=title
    $('resultDetail').textContent=detail
    $('resultClose').hidden=!(hasBoard || closable || disabled)
    $('resultClose').textContent=hasBoard?'Посмотреть поле':'Закрыть'
    action.textContent=label
    action.disabled=disabled
    action.onclick=()=>{
      if(!screen.open || disabled) return
      screen.close()
      playAgain()
    }
    if(shown) return
    shown=true
    for(const other of document.querySelectorAll('dialog[open]')) other.close()
    screen.showModal()
    if(disabled) $('resultClose').focus()
    else action.focus()
    if(!victory || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for(let i=0;i<5;i++){
      const burst=document.createElement('span')
      burst.className='firework'
      burst.setAttribute('aria-hidden','true')
      burst.style.left=[17,74,40,86,24][i]+'%'
      burst.style.top=[26,72,16,24,80][i]+'%'
      screen.append(burst)
      burst.animate([{transform:'scale(.05)',opacity:0},{opacity:1,offset:.24},{transform:'scale(1.35) translateY(20px)',opacity:0}],
        {duration:1150,delay:i*230,easing:'ease-out'}).finished.then(()=>burst.remove())
    }
  }
}
$('resultClose').onclick=()=>$('gameResult').close()

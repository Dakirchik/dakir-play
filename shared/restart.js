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

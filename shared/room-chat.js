function roomChatMessage(value){
  if(typeof value!=='string' || value.length>280) return ''
  return value.trim()
}
function createRoomChat(prefix,peerLabel='Соперник'){
  const panel=$('roomChat'),form=$('chatForm'),input=$('chatInput'),button=$('chatSend'),messages=$('chatMessages')
  const toggle=document.createElement('button'),badge=document.createElement('span')
  toggle.type='button'
  toggle.className='chatToggle'
  toggle.setAttribute('aria-controls',panel.id)
  toggle.setAttribute('aria-haspopup','dialog')
  badge.setAttribute('aria-live','polite')
  toggle.append('Чат',badge)
  const rules=prefix==='battle'?$('rules'):$(prefix+'Rules')
  rules.before(toggle)
  let unread=0
  function count(n){
    unread=n
    badge.hidden=!n
    badge.textContent=n>99?'99+':String(n)
    toggle.setAttribute('aria-label',n?'Чат, непрочитанных сообщений: '+n:'Чат')
  }
  toggle.onclick=()=>{
    panel.showModal()
    count(0)
    messages.scrollTop=messages.scrollHeight
    input.focus()
  }
  $('chatClose').onclick=()=>panel.close()
  let submit
  return {
    bind(send){
      submit=e=>{
        e.preventDefault()
        if(send(input.value)) input.value=''
      }
    },
    setConnected(connected){
      input.disabled=!connected
      button.disabled=!connected
    },
    reset(local){
      form.onsubmit=local?null:submit
      toggle.hidden=local
      input.disabled=button.disabled=true
      count(0)
      messages.replaceChildren()
      input.value=''
    },
    receive(text,own){
      const message=document.createElement('li'),author=document.createElement('strong')
      author.textContent=own?'Вы':peerLabel
      message.append(author,document.createTextNode(text))
      messages.append(message)
      while(messages.children.length>60) messages.firstElementChild.remove()
      if(!own && !panel.open) count(unread+1)
      messages.scrollTop=messages.scrollHeight
    }
  }
}

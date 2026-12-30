function roomChatMessage(value){
  if(typeof value!=='string' || value.length>280) return ''
  return value.trim()
}
function createRoomChat(prefix,peerLabel='Соперник',myName){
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
    if(!input.disabled) input.focus()
  }
  $('chatClose').onclick=()=>panel.close()
  let send,host,remoteName=''
  const ownName=()=>playerName($('nickname').value) || (host?'Игрок 1':'Игрок 2')
  const delivery=new Map()
  function mark(id,label){
    const pending=delivery.get(id)
    if(!pending) return
    clearTimeout(pending.timer)
    pending.status.textContent=label
    delivery.delete(id)
  }
  function append(text,own,id,sender){
    const bubble=document.createElement('li'),author=document.createElement('strong')
    // Use the same colour for each seat on both devices.
    bubble.dataset.player=own===host?'host':'guest'
    bubble.classList.toggle('mine',own)
    author.textContent=own?(myName?.()||ownName())+' · Вы':playerName(sender)||remoteName||peerLabel
    bubble.append(author,document.createTextNode(text))
    if(own){
      const status=document.createElement('small')
      status.textContent='Отправлено'
      bubble.append(status)
      const timer=setTimeout(()=>mark(id,'Нет подтверждения доставки'),10000)
      delivery.set(id,{status,timer})
    } else if(id) bubble.dataset.incoming=id
    messages.append(bubble)
    while(messages.children.length>60) messages.firstElementChild.remove()
    if(!own && !panel.open) count(unread+1)
    if(panel.open) messages.scrollTop=messages.scrollHeight
  }
  return {
    bind(creator,transmit){
      host=creator
      send=transmit
      form.onsubmit=e=>{
        e.preventDefault()
        const text=roomChatMessage(input.value)
        if(!text || input.disabled) return
        const id=generate(16)
        append(text,true,id)
        send({type:prefix+'-chat',text,id})
        input.value=''
        input.focus()
      }
    },
    setPeerName(value){
      remoteName=playerName(value)
    },
    setConnected(connected){
      input.disabled=button.disabled=!connected
      input.placeholder=connected?'Написать сообщение':'Ждём подключения…'
      if(!connected){
        for(const id of delivery.keys()) mark(id,'Нет подтверждения доставки')
      }
    },
    reset(local){
      toggle.hidden=local
      this.setConnected(false)
      remoteName=''
      count(0)
      messages.replaceChildren()
      input.value=''
    },
    receive(data,sender,source){
      if(data?.type==='chat-received'){
        if(typeof data.id==='string') mark(data.id,'Доставлено')
        return true
      }
      if(data?.type!==prefix+'-chat') return false
      const text=roomChatMessage(data.text)
      if(!text) return true
      const id=typeof data.id==='string' && /^[A-Z2-9]{16}$/.test(data.id)?data.id:null
      if(id) send({type:'chat-received',id},source)
      const key=id && Number.isInteger(source)?source+'-'+id:id
      if(!key || !messages.querySelector('[data-incoming="'+key+'"]')) append(text,false,key,sender)
      return true
    }
  }
}

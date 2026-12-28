function roomChatMessage(value){
  if(typeof value!=='string' || value.length>280) return ''
  return value.trim()
}
function createRoomChat({form,input,button,messages,peerLabel='Соперник'}){
  return {
    bind(send){
      form.onsubmit=e=>{
        e.preventDefault()
        if(send(input.value)) input.value=''
      }
    },
    setConnected(connected){
      input.disabled=!connected
      button.disabled=!connected
    },
    reset(){
      messages.replaceChildren()
      input.value=''
    },
    receive(text,own){
      const message=document.createElement('li'),author=document.createElement('strong')
      author.textContent=own?'Вы':peerLabel
      message.append(author,document.createTextNode(text))
      messages.append(message)
      while(messages.children.length>60) messages.firstElementChild.remove()
      messages.scrollTop=messages.scrollHeight
    }
  }
}

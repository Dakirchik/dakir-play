// One invitation and one response replace the signaling server.
// No shots or fleet coordinates are included in these connection messages.
function parseSignal(text){
  if(typeof text!=='string' || text.length>16000) return null
  const match=text.trim().split('#').at(-1).match(/^P1\.([A-HJ-NP-Z2-9]{8,9})\.(offer|answer)\.([A-HJ-NP-Z2-9]{24})\.([a-z0-9_-]+)$/i)
  if(!match) return null
  return {code:match[1].toUpperCase(),type:match[2].toLowerCase(),token:match[3],payload:match[4]}
}

async function encodeDescription(sdp){
  const bytes=new TextEncoder().encode(sdp)
  let prefix='u',data=bytes
  if(window.CompressionStream){
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))
    data=new Uint8Array(await new Response(stream).arrayBuffer())
    prefix='z'
  }
  return prefix+btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}

async function decodeDescription(payload){
  const data=atob(payload.slice(1).replaceAll('-','+').replaceAll('_','/'))
  if(payload[0]==='u') return new TextDecoder().decode(Uint8Array.from(data,c=>c.charCodeAt(0)))
  if(payload[0]!=='z' || !window.DecompressionStream) throw Error()
  const bytes=Uint8Array.from(data,c=>c.charCodeAt(0))
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
  const reader=stream.getReader()
  const decoder=new TextDecoder()
  let sdp=''
  while(true){
    const {value,done}=await reader.read()
    if(done) return sdp+decoder.decode()
    if(sdp.length+value.length>24000){
      await reader.cancel()
      throw Error()
    }
    sdp+=decoder.decode(value,{stream:true})
  }
}

function directRoom(code,host,seat,events,manualKey){
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
  let channel,closed=false,timeout,token,release
  function stop(){
    if(closed) return
    closed=true
    clearTimeout(timeout)
    release?.()
    pc.close()
  }
  function failed(){
    if(closed) return
    stop()
    events.error('Прямое соединение прервалось. Обменяйтесь новым приглашением или смените сеть.')
  }
  function attach(conn){
    channel=conn
    conn.onopen=()=>{
      if(closed) return
      clearTimeout(timeout)
      events.open(token)
    }
    conn.onmessage=e=>{
      if(closed || typeof e.data!=='string' || e.data.length>32000) return
      let data
      try {data=JSON.parse(e.data)} catch {return}
      if(data?.type==='leave'){
        stop()
        events.error('Соперник вышел из комнаты.')
      } else events.receive(data)
    }
    conn.onclose=failed
    conn.onerror=failed
  }
  if(host) attach(pc.createDataChannel('play'))
  else pc.ondatachannel=e=>{
    if(channel || e.channel.label!=='play') return e.channel.close()
    attach(e.channel)
  }
  pc.onconnectionstatechange=()=>{
    if(pc.connectionState==='failed') failed()
  }

  // The manual fallback must also require the key, even with a copied offer.
  async function protect(payload,type,token,decrypt=false){
    if(!manualKey) return payload
    const bytes=Uint8Array.from(manualKey.match(/../g),part=>parseInt(part,16))
    const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
    const encoder=new TextEncoder()
    const data=decrypt?Uint8Array.from(atob(payload.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)):encoder.encode(payload)
    const iv=decrypt?data.slice(0,12):crypto.getRandomValues(new Uint8Array(12))
    const params={name:'AES-GCM',iv,additionalData:encoder.encode([code,type,token].join('.'))}
    if(decrypt) return new TextDecoder().decode(await crypto.subtle.decrypt(params,key,data.slice(12)))
    const encrypted=await crypto.subtle.encrypt(params,key,data)
    return btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  }
  async function create(){
    await pc.setLocalDescription(host?await pc.createOffer():await pc.createAnswer())
    // Send all candidates in a single message even on networks which block STUN.
    if(pc.iceGatheringState!=='complete'){
      await new Promise(resolve=>{
        const finish=()=>{
          clearTimeout(timer)
          pc.onicegatheringstatechange=null
          resolve()
        }
        const timer=setTimeout(finish,3500)
        release=finish
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete') finish()}
      })
    }
    if(closed) return
    const {type,sdp}=pc.localDescription
    if(!sdp.includes('a=candidate:')) throw Error()
    const id=host?generate(24):seat
    const payload=await protect(await encodeDescription(sdp),type,id)
    return ['P1',code,type,id,payload].join('.')
  }
  async function apply(signal){
    if(signal?.code!==code || signal.type!==(host?'answer':'offer')) throw Error('room')
    if(host && !events.accept(signal.token)) throw Error('occupied')
    const sdp=await decodeDescription(await protect(signal.payload,signal.type,signal.token,true))
    if(closed) return
    await pc.setRemoteDescription({type:signal.type,sdp})
    token=signal.token
    if(host && channel.readyState!=='open') timeout=setTimeout(failed,25000)
  }
  return {create,apply,stop,send(data){
    if(channel?.readyState==='open') channel.send(JSON.stringify(data))
  }}
}

// Keep the room tab alive until the answer arrives; closing the dialog only hides it.
function directInvite(code,host,session,incoming){
  let outgoing='',busy=false
  const label=host?'Приглашение':'Ответ'
  const expected=host?'ответ':'приглашение'
  let waiting=false,preparing=false
  function show(){
    dialog(`<h2>Прямое соединение</h2>
      <p id="steps"></p>
      <div id="outputBox" hidden>
        <div id="pairQR"></div>
        <input id="pairValue" readonly aria-label="${label}">
        <button id="pairCopy" class="primary">Скопировать ${label.toLowerCase()}</button>
        <button id="pairShare">Поделиться</button>
      </div>
      <div id="inputBox">
        <label for="pairText">${host?'Ответ друга':'Приглашение друга'}</label>
        <textarea id="pairText" rows="2" maxlength="16000" spellcheck="false" placeholder="Вставьте ${expected}"></textarea>
        <div class="pairActions">
          <button id="pairApply">Подключиться</button>
          <button id="pairScan" aria-label="Сканировать QR-код">${icon('qr')}</button>
        </div>
      </div>
      <p id="pairStatus" role="status"></p>`)
    $('steps').textContent=host?'1. Отправьте другу приглашение или покажите QR-код. 2. Вставьте ответ друга внизу и нажмите «Подключиться». Оставьте вкладку открытой.':'Попросите создателя комнаты выбрать «Связь вручную». Вставьте его приглашение или отсканируйте QR-код.'
    $('pairApply').onclick=()=>apply(parseSignal($('pairText').value))
    $('pairScan').onclick=()=>scanner(value=>{
      show()
      if(outgoing) display()
      if(value) apply(parseSignal(value))
    })
    $('pairCopy').onclick=async()=>{
      $('pairValue').select()
      try {
        await navigator.clipboard.writeText(outgoing)
        $('pairCopy').textContent='Скопировано'
      } catch {
        $('pairStatus').textContent='Скопируйте выделенный текст вручную.'
      }
    }
    $('pairShare').hidden=!navigator.share
    $('pairShare').onclick=()=>navigator.share({text:outgoing}).catch(()=>{})
  }
  function display(){
    if(!$('pairValue')) return
    $('outputBox').hidden=false
    $('pairValue').value=outgoing
    $('inputBox').hidden=!host || waiting
    if(!host){
      $('steps').textContent='Отправьте ответ создателю комнаты. Он вставит его в свою игру. Оставьте эту вкладку открытой.'
    }
    try {$('pairQR').innerHTML=qr(outgoing)} catch { $('pairQR').hidden=true }
    $('pairStatus').textContent=waiting?'Соединяемся…':''
  }
  async function prepare(){
    preparing=true
    $('inputBox').hidden=true
    $('pairStatus').textContent=host?'Готовим приглашение…':'Готовим ответ…'
    try {
      const description=await session.create()
      if(!description) return
      const prefix=host && /^https?:$/.test(location.protocol)?gameUrl(games.get(code[0]).route).href+'#':''
      outgoing=prefix+description
      display()
    } catch {
      session.stop()
      if($('pairStatus')){
        $('pairStatus').textContent='Не удалось подготовить соединение. Смените сеть и повторите попытку.'
        $('pairStatus').insertAdjacentHTML('afterend','<button id="restartPair">Повторить попытку</button>')
        $('restartPair').onclick=()=>$('retry').click()
      }
    } finally {preparing=false}
  }
  async function apply(data){
    if(busy) return
    if(data?.code!==code || data.type!==(host?'answer':'offer')){
      $('pairStatus').textContent='Нужен '+expected+' для комнаты '+code+'. Проверьте текст целиком.'
      return
    }
    busy=true
    $('pairApply').disabled=true
    $('pairStatus').textContent='Устанавливаем соединение…'
    try {
      await session.apply(data)
      if(!host) await prepare()
      else if($('inputBox')){
        waiting=true
        $('inputBox').hidden=true
      }
    } catch (error) {
      if(!$('pairStatus')) return
      if(error.message==='occupied') return showFullRoom()
      $('pairStatus').textContent='Не удалось прочитать '+expected+'. Проверьте, что это последнее приглашение или ответ.'
      $('pairApply').disabled=false
    } finally {busy=false}
  }
  show()
  if(host) prepare()
  else if(incoming) apply(incoming)
  return ()=>{
    show()
    if(outgoing) display()
    else if(preparing || host) $('inputBox').hidden=true
  }
}




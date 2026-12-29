function railAudio(toggle){
  const directory=new URL('games/train/audio/',document.baseURI)
  const Audio=window.AudioContext||window.webkitAudioContext
  const label=toggle.querySelector('#trainSoundState')
  const glyph=toggle.querySelector('svg path')
  let context,bus,enabled=true,unavailable=!Audio,theme='',last=0
  const loading=new Set(),failed=new Set()
  const tracks={},clips={}
  const musicGain={day:2.35,night:1.75}
  const reports=['pistol','shotgun','rifle','carbine','machine-gun']
  try {enabled=localStorage.getItem('train-sound')!=='off'} catch {}
  function updateButton(){
    const state=!enabled?'off':unavailable?'unavailable':!theme?'ready':
      failed.has(theme)?'failed':!tracks[theme]?'loading':
      context.state!=='running'?'paused':'playing'
    const labels={
      off:'Звук выкл.',unavailable:'Нет звука',ready:'Звук вкл.',
      failed:'Нет музыки',loading:'Загрузка…',paused:'Пауза звука',playing:'Музыка играет'
    }
    const hints={
      off:'Включить звук',ready:'Выключить звук. Музыка играет во время задания.',
      unavailable:'Браузер не смог включить звук.',failed:'Музыка не загрузилась. Выключите и включите звук, чтобы повторить.',
      loading:'Загружается музыка',paused:'Браузер приостановил звук.',playing:'Выключить звук'
    }
    if(label.textContent!==labels[state]) label.textContent=labels[state]
    toggle.dataset.soundState=state
    toggle.setAttribute('aria-pressed',String(enabled))
    glyph?.setAttribute('d',enabled?icons.volume:icons.mute)
    toggle.title=hints[state]
  }
  function ramp(gain,value,seconds){
    const t=context.currentTime
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(value,t,seconds)
  }
  function mix(){
    for(const [name,node] of Object.entries(tracks)) ramp(node.gain,theme===name?musicGain[name]:0,.3)
  }
  async function load(name){
    const response=await fetch(new URL(name+'.mp3',directory))
    if(!response.ok) throw Error()
    return context.decodeAudioData(await response.arrayBuffer())
  }
  async function music(name){
    if(tracks[name] || loading.has(name)) return
    failed.delete(name)
    loading.add(name)
    try {
      const buffer=await load(name)
      const loop=context.createBufferSource(),gain=context.createGain()
      loop.buffer=buffer
      loop.loop=true
      gain.gain.value=0
      loop.connect(gain).connect(bus)
      loop.start()
      tracks[name]=gain
      mix()
    } catch {
      failed.add(name)
    } finally {
      loading.delete(name)
      updateButton()
    }
  }
  function unlock(){
    if(!enabled || !Audio) return
    if(!context){
      try {context=new Audio()} catch {
        unavailable=true
        updateButton()
        return
      }
      unavailable=false
      context.addEventListener('statechange',updateButton)
      bus=context.createGain()
      bus.gain.value=1
      const limiter=context.createDynamicsCompressor()
      limiter.threshold.value=-6
      limiter.knee.value=6
      limiter.ratio.value=12
      limiter.attack.value=.003
      limiter.release.value=.15
      bus.connect(limiter).connect(context.destination)
      for(const effect of [...reports,'flare','boom','take']){
        load(effect).then(buffer=>{clips[effect]=buffer}).catch(()=>{})
      }
    }
    if(context.state!=='running' && context.state!=='closed') context.resume().then(updateButton,updateButton)
    music('day')
    music('night')
    updateButton()
  }
  function effect(name,event,p,gain){
    if(!clips[name]) return
    const radius=Math.hypot(event.x-p.x,event.y-p.y)
    if(radius>800) return
    const source=context.createBufferSource(),volume=context.createGain()
    source.buffer=clips[name]
    if(event.type==='shot') source.playbackRate.value=.98+Math.random()*.04
    volume.gain.value=gain*(1-radius/950)
    source.connect(volume).connect(bus)
    source.start()
  }
  function silence(){
    if(!theme) return
    theme=''
    if(context) mix()
    updateButton()
  }
  toggle.onclick=()=>{
    enabled=!enabled
    try {localStorage.setItem('train-sound',enabled?'on':'off')} catch {}
    if(enabled) unlock()
    if(bus) ramp(bus.gain,enabled?1:0,.04)
    updateButton()
  }
  updateButton()
  return {
    unlock,silence,
    reset(){last=0;silence()},
    update(s,id){
      const next=Rail.night(s)?'night':'day'
      if(theme!==next){
        theme=next
        if(context) mix()
        updateButton()
      }
      if(!context) return
      for(const event of s.events){
        if(!Number.isSafeInteger(event.seq)||event.seq<=last) continue
        last=event.seq
        if(!enabled) continue
        const p=s.players[id]
        if(event.type==='shot' && event.gun!==undefined) effect(reports[event.gun],event,p,event.gun===2||event.gun===4?.44:.62)
        else if(event.type==='flare') effect('flare',event,p,.42)
        else if(event.type==='boom') effect('boom',event,p,.55)
        else if(event.type==='take') effect('take',event,p,.18)
      }
    }
  }
}

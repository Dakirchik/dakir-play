function railAudio(toggle){
  const directory=new URL('games/train/audio/',document.baseURI)
  let context,bus,enabled=true,started=false,theme='',last=0
  const tracks={},clips={}
  const musicGain={day:2.35,night:1.75}
  const reports=['pistol','shotgun','rifle','carbine','machine-gun']
  try {enabled=localStorage.getItem('train-sound')!=='off'} catch {}
  function updateButton(){
    toggle.setAttribute('aria-pressed',String(enabled))
    toggle.setAttribute('aria-label',enabled?'Выключить звук':'Включить звук')
    toggle.title=enabled?'Выключить звук':'Включить звук'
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
  function music(name){
    load(name).then(buffer=>{
      const loop=context.createBufferSource(),gain=context.createGain()
      loop.buffer=buffer
      loop.loop=true
      gain.gain.value=0
      loop.connect(gain).connect(bus)
      loop.start()
      tracks[name]=gain
      mix()
    }).catch(()=>{})
  }
  function unlock(){
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!Audio) return
    if(!started){
      try {context=new Audio()} catch {return}
      started=true
      bus=context.createGain()
      bus.gain.value=enabled?1:0
      const limiter=context.createDynamicsCompressor()
      limiter.threshold.value=-6
      limiter.knee.value=6
      limiter.ratio.value=12
      limiter.attack.value=.003
      limiter.release.value=.15
      bus.connect(limiter).connect(context.destination)
      music('day')
      music('night')
      for(const effect of [...reports,'flare','boom','take']){
        load(effect).then(buffer=>{clips[effect]=buffer}).catch(()=>{})
      }
    }
    if(context.state==='suspended') context.resume().catch(()=>{})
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
      if(!context) return
      const next=Rail.night(s)?'night':'day'
      if(theme!==next){theme=next;mix()}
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

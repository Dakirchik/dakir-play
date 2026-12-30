{
  const title='Последний рейс',storage='train-'
  const el=name=>$('train'+name)
  let peerName=''
  const partner=()=>peerName||'Игрок '+(2-id)
  const chat=createRoomChat('train','Второй игрок'),result=gameResult({hasBoard:false,closable:true,caption:'Итоги задания'})
  const canvas=el('Field')
  const idle=()=>({x:0,y:0,a:-Math.PI/2,fire:false,use:false})
  const keys=new Set()
  const once={KeyQ:'heal',KeyR:'reload',KeyG:'give',KeyF:'flare',Space:'bomb',KeyE:'tap'}
  const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
  const step=1/60
  let mission='station'
  const sound=railAudio(el('Sound'))
  let view,s,host,solo,id,session,online=false,ready=false,playing=false,paused=false,peerPaused=false
  let resuming=false,story=null,storyView
  const storyLength=15
  let votes=[false,false],round=1,cache={},remote=idle(),local=idle(),mouse,sendAt=0
  let stick=null,touchFire=null,quickShot=false,sneaking=false
  const coarse=matchMedia('(pointer:coarse)')
  let sent=false,previous=0,elapsed=0,serial=0,ack=0,pending=[],remoteAt=0,latest
  const ended=()=>s.phase==='won'||s.phase==='lost'
  const waiting=()=>!solo&&(!online||!ready)
  const running=()=>playing&&!story&&!ended()&&!paused&&!peerPaused&&!waiting()
  function reset(next=null){
    s=next||Rail.newRun(solo?1:2,mission)
    mission=s.mission
    sound.reset()
    view?.reset()
    story=null
    resuming=false
    playing=paused=peerPaused=false
    votes=[false,false]
    cache={}
    latest=null
    remote=idle()
    ack=serial=0
    sneaking=false
    pending=[]
    release()
    local.a=s.players[id].angle
  }
  function release(){
    keys.clear()
    stick=null
    local={...idle(),a:local.a}
    touchFire=null
    el('Fire').classList.remove('firing')
    mouse=null
    quickShot=false
    el('Move').hidden=true
  }
  function sendFrame(){
    if(!host||solo||!ready||!online) return
    // Keep frames small enough for both data channels, including manual connections.
    sent=true
    const packed=JSON.stringify(s,(_,v)=>typeof v==='number'?Math.round(v*100)/100:v)
    session.send({type:'train-frame',round,votes,playing,paused,resuming,story,ack,packed})
  }
  function begin(){
    const showIntro=ended()
      ? s.phase==='won' && s.mission==='station'
      : !resuming && s.mission==='stealth'
    if(ended()){
      round++
      reset(Rail.nextRun(s))
    }
    if(showIntro)story={time:0,waiting:!solo,skip:[false,false]}
    resuming=false
    playing=true
    votes=[false,false]
  }
  function finishStory(){
    story=null
    release()
    elapsed=0
    sendFrame()
    panel()
    canvas.focus({preventScroll:true})
  }
  function skipStory(i){
    if(!story||story.skip[i]||waiting())return
    story.skip[i]=true
    if(!host)session.send({type:'train-skip',round})
    else if(solo||story.skip.every(Boolean))return finishStory()
    else sendFrame()
    panel()
  }
  function vote(i){
    votes[i]=true
    if(votes.every(Boolean)) begin()
    sendFrame()
    panel()
  }
  function play(){
    if(waiting()) return
    sound.unlock()
    if(solo) begin()
    else if(host) return vote(0)
    else {
      votes[1]=true
      session.send({type:'train-ready',round})
    }
    panel()
  }
  function pause(value){
    if(story||!playing||ended()||waiting()) return
    release()
    paused=value
    if(!paused) sound.unlock()
    if(host) sendFrame()
    else session.send({type:'train-pause',round,value})
    panel()
  }
  function missions(){
    if(!host){
      if(!waiting())session.send({type:'train-missions',round})
      return
    }
    round++
    if(story||ended()) reset()
    else {
      // Keep the run intact until the leader chooses a different mission.
      release()
      playing=paused=peerPaused=false
      resuming=true
      votes=[false,false]
      remote=idle()
      ack=0
      s.events=[]
    }
    sendFrame()
    panel()
    el('Mission').focus()
  }
  function back(){
    if(playing && !waiting())return missions()
    sound.silence()
    session?.leave()
    returnToGameMenu()
  }
  function panel(){
    const done=ended(),blocked=waiting(),showStory=!!story&&!blocked,active=playing&&!story&&!done&&!blocked
    const wasHidden=el('Story').hidden
    el('Story').hidden=!showStory
    if(showStory){
      const skip=el('Skip')
      skip.disabled=story.skip[id]
      skip.textContent=story.skip[id]?'Ждём: '+partner():story.skip[1-id]?partner()+' предлагает пропустить':solo?'Пропустить':'Пропустить вдвоём'
      storyView.draw(story.time,s.players.length)
      if(wasHidden)skip.focus({preventScroll:true})
    }
    const quiet=s.mission==='stealth'
    const aboard=done && !quiet && s.phase==='won'
    const nextLabel=aboard?'Дальше: тихий маршрут':quiet && s.campaign && s.phase==='lost'?'Повторить тихий маршрут':
      quiet && s.campaign?'Начать новый рейс':s.phase==='lost'?'Повторить задание':'Начать задание заново'
    const asked=votes[id],label=asked?'Ждём: '+partner():done?nextLabel:resuming?(solo?'Продолжить':'Готов продолжить'):solo?'Начать вылазку':'Я готов'
    const backLabel=playing&&!blocked?'К заданиям':'К меню'
    $('exit').textContent=el('Quit').textContent=backLabel
    el('Game').classList.toggle('onRails',active)
    el('Game').classList.toggle('stealthRun',quiet)
    el('MissionPicker').hidden=!host || active || showStory
    el('Mission').value=s.mission || 'station'
    el('Mission').disabled=votes.some(Boolean)
    el('Full').hidden=!active||!document.fullscreenEnabled
    if(!active && document.fullscreenElement===el('Game')) document.exitFullscreen().catch(()=>{})
    el('Room').hidden=solo||online
    el('Pause').hidden=!active
    el('Pause').textContent=paused?'Продолжить':'Пауза'
    el('Pause').disabled=peerPaused&&!paused
    el('Start').disabled=blocked||asked
    el('Start').textContent=label
    el('Intro').hidden=active||showStory
    el('IntroTitle').textContent=done?s.phase==='won'?(aboard?'Поезд отправился':'Вы спаслись!'):'Вылазка сорвалась':
      blocked?playing?'Связь прервалась':'Ждём: '+partner():votes[1-id]?partner()+' · готовность подтверждена':quiet?'Тихий маршрут':'Станция «Северная»'
    el('Curtain').hidden=!active||(!paused&&!peerPaused)
    el('Resume').hidden=!paused
    el('Reason').textContent=paused?'Пауза':'Пауза · '+partner()
    const detail=!done?'':aboard?'Все на борту. В кабине ожила рация. '+summary():summary()
    el('IntroText').textContent=done?detail:blocked?'Когда оба игрока подключатся, подтвердите готовность.':
      quiet?'В служебном крыле остался журнал диспетчера. Найдите вход, достаньте реле и восстановите питание, затем заберите журнал, чтобы пройти через шлюз.':
      'Зомби уже на станции. Чтобы вызвать поезд, восстановите питание. Сначала подберите светящийся предохранитель слева от вас.'
    if(resuming&&!blocked){
      el('IntroText').textContent=host?'Можно продолжить с места остановки. Выбор другого задания начнёт его заново.':
        'Ведущий выбирает задание. Чтобы продолжить текущую вылазку, подтвердите готовность.'
    }
    if(!running()) sound.silence()
    result(done,s.phase==='won'?(aboard?'Поезд отправился':'Вы спаслись!'):'Вылазка сорвалась',detail,play,blocked||asked,label,s.phase==='won')
  }
  function summary(){
    if(s.mission==='stealth') return 'Тихий маршрут · '+(s.campaign?'Общее время '+clock(s.campaign.time+s.time):'Время '+clock(s.time))+' · Обнаружений: '+s.yard.alarms
    return 'Время '+clock(s.time)+' · Уничтожено зомби: '+s.players.reduce((n,p)=>n+p.kills,0)+' · Предохранители: '+s.installed+'/3'
  }
  function readFrame(data){
    if(typeof data.packed!=='string'||data.packed.length>30000||!Number.isSafeInteger(data.round)||data.round<round) return
    let world
    try {world=JSON.parse(data.packed)} catch {return}
    if(world && world.mission===undefined) world.mission='station'
    if(!world||!['station','stealth'].includes(world.mission)||!Array.isArray(world.players)||world.players.length!==2||!Array.isArray(data.votes)||data.votes.length!==2) return
    for(const k of ['foes','shots','events','drops','lights','boxes','fences']){
      if(!Array.isArray(world[k])||world[k].length>100) return
    }
    if(!['search','charge','hold','board','won','lost'].includes(world.phase)||!Number.isFinite(world.time)||
      !Number.isInteger(world.installed)||world.installed<0||world.installed>3) return
    for(const p of [...world.players,...world.foes,...world.drops,...world.shots,...world.lights,...world.events]){
      if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y)) return
    }
    if(world.players.some(q=>!Rail.guns[q.gun]||!Number.isFinite(q.angle)) ||
      world.drops.some(d=>d.kind==='gun'&&!Rail.guns[d.gun])) return
    if(world.mission==='stealth' && (!world.yard || !Array.isArray(world.yard.noises) ||
      world.yard.noises.length>16 || !Number.isSafeInteger(world.yard.alarms))) return
    if(world.lights.some(q=>q.air>0 && (![q.flight,q.fromX,q.fromY,q.air].every(Number.isFinite)||
      q.air>q.flight||q.flight>1)))return
    const clip=data.story
    if(clip!=null && (!Number.isFinite(clip.time)||clip.time<0||clip.time>storyLength||
      !Array.isArray(clip.skip)||clip.skip.length!==2||clip.skip.some(v=>typeof v!=='boolean')||
      world.mission!=='stealth'||!data.playing))return
    const changed=!!story!==!!clip||story?.skip.some((v,i)=>v!==clip?.skip[i])||!ready||playing!==data.playing||peerPaused!==data.paused||round!==data.round||
      votes.some((v,i)=>v!==data.votes[i])||s.phase!==world.phase||s.mission!==world.mission
    if(round!==data.round){round=data.round;mission=world.mission;reset()}
    mission=world.mission
    ready=true
    if(clip && story?.skip[id])clip.skip[id]=true
    story=clip||null
    if(story?.waiting)session.send({type:'train-story-ready',round})
    resuming=!!data.resuming
    playing=!!data.playing
    peerPaused=!!data.paused
    votes=data.votes.map(Boolean)
    const p=world.players[1]
    // Rooms already open in another tab can still send the previous player format.
    p.stamina??=100
    pending=pending.filter(m=>m.seq>data.ack)
    if(running()) for(const m of pending) Rail.drive(world,p,m.input,m.dt)
    // Correct small errors gradually so input remains responsive on a slow link.
    const old=s.players[1]
    const events=s.events.concat(world.events).slice(-80)
    latest=world
    s={...world,events,lights:world.lights.map(q=>({...q})),players:world.players.map(q=>({...q})),foes:world.foes.map(z=>({...z}))}
    if(Rail.dist(p,old)<65){s.players[1].x=old.x;s.players[1].y=old.y}
    const byId=new Map(cache.visible?.map(z=>[z.id,z]))
    for(const z of s.foes){
      const o=byId.get(z.id)
      if(o){z.x=o.x;z.y=o.y}
    }
    cache.visible=s.foes
    if(changed) panel()
  }
  function receive(data){
    if(!online||!data) return
    if(!host){
      if(data.type==='train-frame') readFrame(data)
      return
    }
    if(data.type==='train-hello'){
      if(!ready){ack=0;ready=true;sendFrame();panel()}
      return
    }
    if(!ready||data.round!==round) return
    if(data.type==='train-missions' && playing)return missions()
    if(story){
      if(data.type==='train-story-ready' && story.waiting){
        story.waiting=false
        sendFrame()
      }
      if(data.type==='train-skip')skipStory(1)
      return
    }
    if(data.type==='train-ready'&&(!playing||ended())) vote(1)
    if(data.type==='train-pause'&&typeof data.value==='boolean'){
      peerPaused=data.value
      remote=idle()
      sendFrame()
      panel()
    }
    if(data.type==='train-input'&&running()&&Number.isSafeInteger(data.seq)&&data.seq>ack){
      const v=data.input
      if(!v||![v.x,v.y,v.a].every(Number.isFinite)||Math.abs(v.x)>1||Math.abs(v.y)>1) return
      remoteAt=performance.now()
      remote.x=v.x;remote.y=v.y;remote.a=v.a
      remote.use=!!v.use;remote.fire=!!v.fire;remote.sneak=!!v.sneak;remote.sprint=!!v.sprint
      for(const k of Object.values(once)) if(v[k]) remote[k]=true
      ack=data.seq
    }
  }
  function connect(code,offer){
    const save=gameSave(storage+code,'session'),old=save.read()
    const saved=old?.host===host?old:{seat:generate(24),guest:null}
    session=createRoomSession({chat,code,title,host,seat:saved.seat,guest:saved.guest,onMessage:receive,
      onPeerName(name){
        if(name===peerName)return
        peerName=name
        panel()
      },
      onState(next){
        online=next.online
        if(!online){
          ready=false
          peerPaused=paused=false
          remote=idle()
          ack=0
          pending=[]
          release()
        }
        chat.setConnected(online)
        save.write({host,seat:saved.seat,guest:next.guest})
        el('Connection').textContent=next.error||(online?'Синхронизация…':next.guest?partner()+' · вне сети':
          next.registered?'Комната '+code:'Подключение…')
        el('Invite').hidden=!host||online||!next.registered||!!next.guest
        el('Retry').hidden=online||!(next.error||next.guest)
        el('Direct').hidden=online||!(next.error||next.manual)
        panel()
      },
      onOpen(){
        if(!host) session.send({type:'train-hello'})
      }
    })
    session.connect(!!offer,offer)
  }
  function input(dt){
    const axis=(positive,negative)=>Number(keys.has(positive))-Number(keys.has(negative))
    const p=s.players[id]
    let x=axis('KeyD','KeyA'),y=axis('KeyS','KeyW')
    const dx=axis('ArrowRight','ArrowLeft'),dy=axis('ArrowDown','ArrowUp')
    const fire=s.mission!=='stealth'&&(touchFire!==null||quickShot||!!mouse?.fire||!!(dx||dy))
    if(mouse) local.a=view.aim(mouse.x,mouse.y,p)
    if(dx||dy) local.a=Math.atan2(dy,dx)
    if(stick){
      const speed=1-Math.exp(-dt*17)
      x=local.x+(stick.x-local.x)*speed
      y=local.y+(stick.y-local.y)*speed
      if(Math.hypot(stick.x,stick.y)>.055){
        const angle=Math.atan2(stick.y,stick.x)
        const delta=Math.atan2(Math.sin(angle-local.a),Math.cos(angle-local.a))
        local.a+=delta*(1-Math.exp(-dt*13))
      }
    }
    Object.assign(local,{x,y,fire,sprint:keys.has('ShiftLeft')||keys.has('ShiftRight'),sneak:sneaking,use:keys.has('KeyE')})
  }
  function consume(v){
    for(const k of Object.values(once)) v[k]=false
    if(v===local) quickShot=false
  }
  function predict(dt){
    if(!latest) return
    // Interpolate poses only. Collisions and landing events stay authoritative.
    for(const avatar of s.players)for(const key of ['toss','recoil'])avatar[key]=Math.max(0,(avatar[key]||0)-dt)
    for(const q of s.lights)if(q.air>0)q.air=Math.max(.001,q.air-dt)
    const p=s.players[1]
    for(const key of ['x','y']) p[key]+=(latest.players[1][key]-p[key])*Math.min(1,dt*9)
    Rail.drive(s,p,local,dt)
    Rail.drive(latest,latest.players[1],local,dt)
    s.foes.forEach((z,i)=>{
      const q=latest.foes[i]
      z.x+=(q.x-z.x)*Math.min(1,dt*17)
      z.y+=(q.y-z.y)*Math.min(1,dt*17)
    })
  }
  function frame(now){
    const delta=Math.max(0,(now-previous)/1000)
    const dt=Math.min(.1,delta)
    previous=now
    if(story && !waiting()){
      elapsed=0
      if(!story.waiting)story.time=Math.min(storyLength,story.time+delta)
      if(host && story.time>=storyLength)finishStory()
      else {
        storyView.draw(story.time,s.players.length)
        if(host && !solo && now>=sendAt){sendFrame();sendAt=now+300}
      }
    } else if(running()){
      input(dt)
      elapsed+=dt
      if(host){
        if(now-remoteAt>650) remote=idle()
        while(elapsed>=step && !ended()){
          Rail.tick(s,[local,remote],step,cache)
          consume(local);consume(remote)
          elapsed-=step
        }
        if(!solo && (now>=sendAt||ended())){
          sendFrame()
          sendAt=now+49
        }
      } else {
        predict(dt)
        if(now>=sendAt){
          const packet={type:'train-input',input:{...local},seq:++serial,round}
          session.send(packet)
          pending.push({...packet,dt:Math.min(.1,elapsed)})
          if(pending.length>10) pending.shift()
          elapsed=0
          consume(local)
          sendAt=now+32
        }
      }
      view.draw(s,id,dt,partner())
      sound.update(s,id)
      if(!host||solo||sent) s.events=[]
      sent=false
      hud()
      if(ended()) panel()
    } else {
      sound.silence()
      elapsed=0
      if(playing&&!ended()&&!waiting()) view.draw(s,id,0,partner())
    }
    requestAnimationFrame(frame)
  }
  function pace(p){
    const button=el('Sprint'),energy=el('Energy')
    const value=Math.ceil(p.stamina)
    button.disabled=!p.hp||p.hidden>=0
    button.classList.toggle('running',p.sprinting)
    button.classList.toggle('winded',p.winded)
    if(energy.getAttribute('aria-valuenow')!==String(value)){
      energy.setAttribute('aria-valuenow',value)
      energy.style.setProperty('--energy',value+'%')
    }
    for(const kind in Rail.boosts){
      const badge=el(kind)
      const left=Math.ceil((p[kind]||0)-s.time)
      badge.hidden=left<=0
      if(left>0){
        const title=Rail.boosts[kind].title+' · '+left+' с'
        if(badge.textContent!==title)badge.textContent=title
      }
    }
  }
  function hud(){
    const p=s.players[id],mate=s.players[1-id],goal=Rail.goal(s,p,partner()),act=Rail.action(s,p)
    const text=(key,msg)=>{if(el(key).textContent!==msg) el(key).textContent=msg}
    for(const [key,count,label] of [['Heal',p.heal,'Аптечка'],['Bomb',p.bomb,'Граната'],['Flare',p.flare,'Приманка']]){
      text(key+'Count',String(count))
      const name=label+' · '+count
      const button=el(key)
      if(button.getAttribute('aria-label')!==name) button.setAttribute('aria-label',name)
    }
    pace(p)
    text('Hp','♥ '+p.hp+(mate?' · '+partner()+' '+mate.hp:''))
    const stealth=s.mission==='stealth'
    el('StealthStatus').hidden=!stealth
    if(stealth){
      const y=s.yard
      const danger=s.foes.filter(z=>Rail.dist(z,p)<265)
      const spotted=danger.some(z=>z.alert>0)
      const suspicious=danger.some(z=>z.suspicion>.1)
      const investigating=danger.some(z=>z.investigate>0)
      text('Task',goal.label)
      text('Count','Стелс')
      const tip=act?.blocked?act.text:spotted?'За вами идут. Скройтесь за стеной или в шкафу.':
        p.hidden>=0?'Вы в укрытии':suspicious?'Часовой насторожился. Уйдите из сектора.':
        investigating?'Часовой проверяет шум':y.signal?(solo?'Выход открыт':'Подойдите к выходу вдвоём'):
        act?.station?.hold?(coarse.matches?'Удерживайте кнопку действия':'Удерживайте E'):
        p.quiet?'Тихий шаг · В тени заметность ниже':
        coarse.matches?'На бегу слышны шаги · Используйте «Тихий шаг»':'На бегу слышны шаги · Тихий шаг: C'
      text('Tip',tip)
      text('StealthStatus',[
        y.north||y.south?'Вход открыт':y.pass?'Пропуск есть':'Вход закрыт',
        y.power?'Питание есть':y.relay?'Реле взято':'Без реле',
        y.log?'Журнал взят':'Без журнала'
      ].join(' · '))
      el('Tip').classList.toggle('trainAlert',spotted||suspicious)
      text('Time','Время · '+clock(s.time))
      el('Hp').style.color=p.hp<32?'#ff8088':'#78f6ca'
      text('Use',act?.station?.hold&&p.work>0?act.text+' · '+Math.floor(100*p.work/act.station.hold)+'%':act?.text||'Действие')
      el('Use').disabled=!act||!!act.blocked
      text('LureCount',String(p.bolts))
      el('Lure').disabled=!p.hp||!p.bolts||p.hidden>=0
      el('Sneak').disabled=!p.hp
      const quietIcon=el('Sneak'),pressed=String(sneaking)
      if(quietIcon.getAttribute('aria-pressed')!==pressed) quietIcon.setAttribute('aria-pressed',pressed)
      el('Heal').disabled=!p.hp||p.hp>=100||!p.heal
      el('Lesson').hidden=true
      return
    }
    el('Tip').classList.remove('trainAlert')
    const objective=!p.hp?'Ждите помощи · '+partner():mate?.carry&&!p.carry&&mate.hp?'Прикройте игрока «'+partner()+'»':
      s.phase==='board'&&s.left>-4?'Поезд прибывает':goal.label
    const timer=s.phase==='charge'||s.phase==='hold'?' · '+clock(Math.max(0,Math.ceil(s.left))):''
    const touch=coarse.matches
    const here=Rail.dist(p,goal)<75
    const first=s.phase==='search'&&!s.installed&&!s.players.some(q=>q.carry)
    const cue=touch?'Нажмите «'+act?.text+'»':'Нажмите E'
    const hint=!p.hp?partner()+' может вас поднять':act?.buddy?'Удерживайте '+(touch?'«Поднять»':'E')+' две секунды':
      s.phase==='hold'?'Выживайте до прибытия поезда':s.phase==='charge'?'Убийства ускоряют зарядку':
      s.phase==='board'?(solo?'Встаньте у двери поезда':'Встаньте у двери вдвоём'):
      mate?.carry&&!p.carry?'Вместе вернитесь к генератору':
      here&&act?cue:p.carry?'Отнесите его к генератору':s.installed===3?'Подойдите к генератору':
      first?'Идите к жёлтой метке':'Следуйте по жёлтым стрелкам'
    text('Task',(first&&act?.fuse?'Возьмите предохранитель':objective)+timer)
    text('Count',s.installed+'/3')
    text('Tip',hint)
    text('Time',(Rail.night(s)?'Ночь':'День')+'  '+clock(s.time))
    const lesson=act&&(act.fuse||act.power||act.buddy||act.item)?
      (touch?'':act.buddy?'Удерживайте E':'E  ·  '+act.text):
      first&&s.time<10&&Rail.dist(p,Rail.depots[0])>90?(touch?'Слева двигайтесь и поворачивайтесь':'WASD — движение · Shift — бег'):
      s.foes.length&&!p.kills&&s.time<45?(touch?'Повернитесь к зомби и удерживайте «Огонь» справа':'Наведите мышь на зомби и зажмите левую кнопку'):''
    el('Lesson').hidden=!lesson
    text('Lesson',lesson)
    el('Hp').style.color=p.hp<32?'#ff8088':'#78f6ca'
    text('Weapon',Rail.guns[p.gun].name)
    text('Rounds',String(p.rounds))
    text('Reserve',String(p.ammo))
    el('Reload').hidden=!(p.reload>0)
    el('Loadout').classList.toggle('emptyMagazine',!p.rounds)
    text('Use',p.revive?'Помощь '+Math.floor(50*p.revive)+'%':act?act.text:'Действие')
    el('Use').disabled=!act
    el('Give').hidden=solo||!p.gun
    el('Heal').disabled=!p.hp||p.hp>=100||!p.heal
    el('Bomb').disabled=!p.hp||!p.bomb
    el('Flare').disabled=!p.hp||!p.flare
  }
  const shortcuts={Sprint:'ShiftLeft',Heal:'KeyQ',Use:'KeyE',Give:'KeyG',Bomb:'Space',Flare:'KeyF',Ammo:'KeyR',Sneak:'KeyC',Lure:'KeyF'}
  function press(key){
    keys.add(key)
    if(key==='KeyC' && s.mission==='stealth') sneaking=!sneaking
    if(once[key]) local[once[key]]=true
  }
  function controls(){
    for(const [name,key] of Object.entries(shortcuts)){
      const b=el(name)
      b.onpointerdown=e=>{
        if(!running()) return
        b.setPointerCapture(e.pointerId)
        press(key)
      }
      b.onlostpointercapture=()=>keys.delete(key)
      b.onclick=e=>{if(!e.detail && running()){press(key);keys.delete(key)}}
    }
    window.addEventListener('keydown',e=>{
      if(document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey) return
      if(e.code==='Escape' && !e.repeat && story){skipStory(id);return}
      if(e.code==='Escape' && !e.repeat && playing && !ended()){pause(!paused);return}
      if(!running()||!['ShiftRight','KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft',...Object.values(shortcuts)].includes(e.code)) return
      e.preventDefault()
      if(!e.repeat) press(e.code)
    })
    window.addEventListener('keyup',e=>keys.delete(e.code))
    window.addEventListener('blur',release)
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&running()) pause(true)
    })
    const follow=e=>{
      if(e.pointerType==='mouse'){mouse={x:e.clientX,y:e.clientY,fire:!!(e.buttons&1)};return}
      if(stick?.id!==e.pointerId) return
      const q=stick
      const x=e.clientX-q.ox,y=e.clientY-q.oy
      const amplitude=Math.hypot(x,y)
      ;({x:q.x,y:q.y}=Rail.stickVector(x,y))
      const scale=27/Math.max(52,amplitude)
      q.node.style.transform='translate('+x*scale+'px,'+y*scale+'px)'
    }
    canvas.onpointerdown=e=>{
      if(!running()) return
      if(e.pointerType==='mouse'){
        if(e.button!==0) return
        quickShot=true
      } else {
        const b=canvas.getBoundingClientRect()
        if(stick || e.clientX-b.left>b.width/2) return
        mouse=null
        const base=el('Move')
        base.style.left=e.clientX-b.left+'px'
        base.style.top=e.clientY-b.top+'px'
        base.hidden=false
        stick={id:e.pointerId,ox:e.clientX,oy:e.clientY,node:base.firstChild,x:0,y:0}
      }
      canvas.setPointerCapture(e.pointerId)
      follow(e)
    }
    canvas.onpointermove=follow
    canvas.onlostpointercapture=e=>{
      if(stick?.id===e.pointerId){
        el('Move').hidden=true
        stick=null
        local.x=local.y=0
      }
      else if(touchFire===e.pointerId) touchFire=null
      else if(e.pointerType==='mouse') mouse=null
    }
    const fire=el('Fire')
    fire.onpointerdown=e=>{
      if(!running() || touchFire!==null || e.button!==0) return
      touchFire=e.pointerId
      quickShot=true
      fire.setPointerCapture(e.pointerId)
      fire.classList.add('firing')
    }
    const stopFire=e=>{
      if(touchFire!==e.pointerId) return
      touchFire=null
      fire.classList.remove('firing')
    }
    fire.onpointerup=fire.onpointercancel=fire.onlostpointercapture=stopFire
    fire.onclick=e=>{if(!e.detail && running()) quickShot=true}
    canvas.oncontextmenu=e=>e.preventDefault()
    for(const d of [$('modal'),$('roomChat')]) new MutationObserver(()=>{
      if(d.open&&running()) pause(true)
    }).observe(d,{attributes:true,attributeFilter:['open']})
  }
  el('Rules').onclick=()=>dialog(`<h2>Последний рейс</h2>
    <p>Спаситесь со станции, пока её захватывают зомби. Золотая стрелка ведёт к цели, голубая или жёлтая — ко второму игроку. На карте красные точки отмечают врагов.</p>
    <h3>Как вызвать поезд</h3>
    <ol><li>Идите к золотому кругу. Рядом с предохранителем нажмите E или «Взять». Вернитесь к генератору в центре, нажмите E и переживите зарядку. Каждый убитый зомби ускоряет её. Повторите это на двух других складах.</li>
    <li>Запустите генератор ещё одним нажатием E. Продержитесь три минуты. Можно бегать по всей станции. Путь к платформе ведёт на север.</li>
    <li>Когда поезд остановится, подойдите к светящейся двери. Вдвоём нужно стоять у двери одновременно.</li></ol>
    <h3>Бег и усиления</h3>
    <p>Удерживайте Shift или «Бег» во время движения. Полной шкалы хватает на 4 секунды. Выносливость восстанавливается, пока вы стоите или идёте шагом. В задании «Тихий маршрут» бег слышно вдвое дальше.</p>
    <p>На станции подбирайте цветные жетоны из ящиков и с убитых зомби. На 20 секунд «Скорость» ускоряет движение на 25%, «Урон» усиливает попадания на 60%, «Защита» вдвое снижает получаемый урон. Разные усиления действуют вместе. Повторный жетон обновляет время.</p>
    <h3>Особые зомби</h3>
    <p>Красный круг заполняется перед ударом громилы. Выйдите за его край или спрячьтесь за стеной. Фиолетовый бегун бросается вдоль стрелок — шагните в сторону. Если плевальщик промахнулся, обходите зелёную лужу ещё три секунды.</p>
    <h3>Управление</h3><p>Ходите на WASD. Цельтесь мышью и удерживайте левую кнопку для стрельбы. Стрелки тоже стреляют. На телефоне ведите пальцем слева, чтобы идти и поворачиваться. Отпустите палец, чтобы остановиться и сохранить направление. Удерживайте справа «Огонь», чтобы стрелять прямо перед собой.</p>
    <p>E — взять предмет или открыть ящик со знаком «+». R — перезарядить. После последнего патрона вы достанете запасной пистолет. Q — аптечка (+60 здоровья). Пробел — бросить гранату по прицелу. F — отвлечь орду огнём на 10 секунд. Esc — пауза.</p>
    <h3>Как выжить</h3><p>Ночью враги быстрее. Уклоняйтесь от зелёной кислоты плевальщиков. Громилы в красном ломают баррикады. Пули через стены и целые баррикады не проходят.</p>
    <p>Припасы подбираются на ходу. Меняйте пистолет на дробовик, автомат, карабин или пулемёт кнопкой E. Клавиша G оставляет оружие второму игроку. Если друг упал, подойдите и удерживайте E или «Поднять» две секунды. Если все упали, вылазка окончена.</p>
    <h3>Тихий маршрут</h3>
    <p>Возьмите пропуск и откройте северную дверь или поднимите южную створку ручным приводом. Найдите реле, подайте питание в щитовой и заберите журнал диспетчера. Для привода, щита, шлюза и пульта удерживайте кнопку действия. С журналом откройте шлюз. Пульт платформы разблокирует выход. Вдвоём можно разделить задачи, а выйти нужно вместе.</p>
    <p>C или «Тихий шаг» убирает шум движения и уменьшает заметность. Во время спринта тихий шаг приостанавливается. В освещённых местах вас видно дальше. F или «Болт» отвлекает часового звуком в направлении взгляда. Следите за шкалой обнаружения и прячьтесь в шкафах. Обычного часового можно оглушить со спины клавишей E. Громил обходите.</p>
    <p>Чат и правила ставят игру на паузу для обоих. Ведущий должен держать вкладку открытой до конца рейса.</p>`)
  function start(code,owner,localMode,offer){
    solo=localMode
    mission='station'
    host=owner
    id=host?0:1
    chat.reset(solo)
    reset()
    el('Boosts').replaceChildren()
    for(const [kind,boost] of Object.entries(Rail.boosts)){
      const badge=document.createElement('span')
      badge.id='train'+kind
      badge.style.color=boost.color
      badge.hidden=true
      el('Boosts').append(badge)
    }
    view=railView(canvas)
    storyView=railStory(el('StoryCanvas'),el('Speaker'),el('Subtitle'),el('Progress'),storyLength)
    el('Skip').onclick=()=>skipStory(id)
    controls()
    if(!solo){
      // A guest following an invitation can bypass the catalog profile entirely.
      el('Start').before($('profile'))
      connect(code,offer)
    }
    $('exit').onclick=el('Quit').onclick=back
    panel()
    requestAnimationFrame(frame)
  }
  el('Create').onclick=()=>configureRoom('T')
  el('Solo').onclick=()=>openGame('T',true,true)
  el('Full').onclick=async()=>{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await el('Game').requestFullscreen().catch(()=>{})
  }
  el('Mission').onchange=e=>{
    if(!host || playing && !ended() || votes.some(Boolean)) return
    mission=e.target.value==='stealth'?'stealth':'station'
    round++
    reset()
    if(!solo) sendFrame()
    panel()
  }
  el('Start').onclick=play
  el('Pause').onclick=()=>pause(!paused)
  el('Resume').onclick=()=>pause(false)
  el('Invite').onclick=()=>session.invite()
  el('Retry').onclick=()=>session.connect()
  el('Direct').onclick=()=>session.openDirect()
  registerGame('T',{title,route:'train',rooms:true,localLabel:'Одиночный режим',panel:'trainGame',roomStorage:storage,start})
}

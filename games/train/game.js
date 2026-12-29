{
  const title='Последний рейс',storage='train-'
  const el=name=>$('train'+name)
  const chat=createRoomChat('train','Напарник'),result=gameResult({hasBoard:false})
  const canvas=el('Field')
  const idle=()=>({x:0,y:0,a:-Math.PI/2,fire:false,use:false})
  const keys=new Set()
  const once={KeyQ:'heal',KeyR:'reload',KeyG:'give',KeyF:'flare',Space:'bomb',KeyE:'tap'}
  const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
  const step=1/60
  let view,s,host,solo,id,session,online=false,ready=false,playing=false,paused=false,peerPaused=false
  let votes=[false,false],round=1,cache={},remote=idle(),local=idle(),mouse,sendAt=0
  let stick=null,touchFire=null,quickShot=false
  let sent=false,previous=0,elapsed=0,serial=0,ack=0,pending=[],remoteAt=0,latest
  const ended=()=>s.phase==='won'||s.phase==='lost'
  const waiting=()=>!solo&&(!online||!ready)
  const running=()=>playing&&!ended()&&!paused&&!peerPaused&&!waiting()
  function reset(){
    s=Rail.newRun(solo?1:2)
    playing=paused=peerPaused=false
    votes=[false,false]
    cache={}
    latest=null
    remote=idle()
    ack=serial=0
    pending=[]
    release()
    local.a=s.players[id].angle
  }
  function release(){
    keys.clear()
    stick=null
    local={...idle(),a:local.a}
    touchFire=null
    mouse=null
    quickShot=false
    el('Move').hidden=true
  }
  function sendFrame(){
    if(!host||solo||!ready||!online) return
    // Keep frames small enough for both data channels, including manual connections.
    sent=true
    const packed=JSON.stringify(s,(_,v)=>typeof v==='number'?Math.round(v*100)/100:v)
    session.send({type:'train-frame',round,votes,playing,paused,ack,packed})
  }
  function vote(i){
    votes[i]=true
    if(votes.every(Boolean)){
      if(ended()){round++;reset()}
      playing=true
      votes=[false,false]
    }
    sendFrame()
    panel()
  }
  function play(){
    if(waiting()) return
    if(solo){
      if(ended()) reset()
      playing=true
    } else if(host) return vote(0)
    else {
      votes[1]=true
      session.send({type:'train-ready',round})
    }
    panel()
  }
  function pause(value){
    if(!playing||ended()||waiting()) return
    release()
    paused=value
    if(host) sendFrame()
    else session.send({type:'train-pause',round,value})
    panel()
  }
  function panel(){
    const done=ended(),blocked=waiting(),active=playing&&!done&&!blocked
    const asked=votes[id],label=asked?'Ждём напарника':done?'Сыграть ещё':solo?'Начать вылазку':'Я готов'
    el('Game').classList.toggle('onRails',active)
    el('Full').hidden=!active||!document.fullscreenEnabled
    if(!active && document.fullscreenElement===el('Game')) document.exitFullscreen().catch(()=>{})
    el('Room').hidden=solo||online
    el('Pause').hidden=!active
    el('Pause').textContent=paused?'Продолжить':'Пауза'
    el('Pause').disabled=peerPaused&&!paused
    el('Start').disabled=blocked||asked
    el('Start').textContent=label
    el('Intro').hidden=active
    el('IntroTitle').textContent=done?s.phase==='won'?'Поезд отправился':'Станция захвачена':
      blocked?playing?'Связь прервалась':'Ждём напарника':votes[1-id]?'Напарник готов':'Станция «Северная»'
    el('Curtain').hidden=!active||(!paused&&!peerPaused)
    el('Resume').hidden=!paused
    el('Reason').textContent=paused?'Пауза':'Напарник взял паузу'
    el('IntroText').textContent=done?summary():blocked?'Когда оба игрока подключатся, подтвердите готовность.':
      'Зомби уже на станции. Чтобы вызвать поезд, восстановите питание. Сначала подберите светящийся предохранитель слева от вас.'
    const detail=done?summary():''
    result(done,s.phase==='won'?'Вы спаслись!':'Станция захвачена',detail,play,blocked||asked,asked?label:'Сыграть ещё',s.phase==='won')
  }
  function summary(){
    return 'Время '+clock(s.time)+' · Уничтожено зомби: '+s.players.reduce((n,p)=>n+p.kills,0)+' · Предохранители: '+s.installed+'/3'
  }
  function readFrame(data){
    if(typeof data.packed!=='string'||data.packed.length>30000||!Number.isSafeInteger(data.round)||data.round<round) return
    let world
    try {world=JSON.parse(data.packed)} catch {return}
    if(!world||!Array.isArray(world.players)||world.players.length!==2||!Array.isArray(data.votes)||data.votes.length!==2) return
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
    const changed=!ready||playing!==data.playing||peerPaused!==data.paused||round!==data.round||
      votes.some((v,i)=>v!==data.votes[i])||s.phase!==world.phase
    if(round!==data.round){round=data.round;reset()}
    ready=true
    playing=!!data.playing
    peerPaused=!!data.paused
    votes=data.votes.map(Boolean)
    const p=world.players[1]
    pending=pending.filter(m=>m.seq>data.ack)
    if(running()) for(const m of pending) Rail.drive(world,p,m.input,m.dt)
    // Correct small errors gradually so input remains responsive on a slow link.
    const old=s.players[1]
    const events=s.events.concat(world.events).slice(-80)
    latest=world
    s={...world,events,players:world.players.map(q=>({...q})),foes:world.foes.map(z=>({...z}))}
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
      remote.use=!!v.use;remote.fire=!!v.fire
      for(const k of Object.values(once)) if(v[k]) remote[k]=true
      ack=data.seq
    }
  }
  function connect(code,offer){
    const save=gameSave(storage+code,'session'),old=save.read()
    const saved=old?.host===host?old:{seat:generate(24),guest:null}
    session=createRoomSession({chat,code,title,host,seat:saved.seat,guest:saved.guest,onMessage:receive,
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
        el('Connection').textContent=next.error||(online?'Синхронизация…':next.guest?'Напарник вне сети':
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
  function input(){
    const axis=(positive,negative)=>Number(keys.has(positive))-Number(keys.has(negative))
    const p=s.players[id]
    let x=axis('KeyD','KeyA'),y=axis('KeyS','KeyW')
    const dx=axis('ArrowRight','ArrowLeft'),dy=axis('ArrowDown','ArrowUp')
    const fire=touchFire!==null||quickShot||!!mouse?.fire||!!(dx||dy)
    if(mouse) local.a=view.aim(mouse.x,mouse.y,p)
    if(dx||dy) local.a=Math.atan2(dy,dx)
    if(stick){
      x=stick.x
      y=stick.y
      if(Math.hypot(x,y)>.12) local.a=Math.atan2(y,x)
      else x=y=0
    }
    Object.assign(local,{x,y,fire,use:keys.has('KeyE')})
  }
  function consume(v){
    for(const k of Object.values(once)) v[k]=false
    if(v===local) quickShot=false
  }
  function predict(dt){
    if(!latest) return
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
    const dt=Rail.clamp((now-previous)/1000,0,.1)
    previous=now
    if(running()){
      input()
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
      view.draw(s,id,dt,touchFire!==null)
      if(!host||solo||sent) s.events=[]
      sent=false
      hud()
      if(ended()) panel()
    } else {
      elapsed=0
      if(playing&&!ended()&&!waiting()) view.draw(s,id,0)
    }
    requestAnimationFrame(frame)
  }
  function hud(){
    const p=s.players[id],mate=s.players[1-id],goal=Rail.goal(s,p),act=Rail.action(s,p)
    const text=(key,msg)=>{if(el(key).textContent!==msg) el(key).textContent=msg}
    const objective=!p.hp?'Ждите помощи напарника':mate?.carry&&!p.carry&&mate.hp?'Прикройте напарника':
      s.phase==='board'&&s.left>-4?'Поезд прибывает':goal.label
    const timer=s.phase==='charge'||s.phase==='hold'?' · '+clock(Math.max(0,Math.ceil(s.left))):''
    const touch=matchMedia('(pointer:coarse)').matches
    const here=Rail.dist(p,goal)<75
    const first=s.phase==='search'&&!s.installed&&!s.players.some(q=>q.carry)
    const cue=touch?'Нажмите «'+act?.text+'»':'Нажмите E'
    const hint=!p.hp?'Напарник может вас поднять':act?.buddy?'Удерживайте '+(touch?'«Поднять»':'E')+' две секунды':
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
      first&&s.time<10&&Rail.dist(p,Rail.depots[0])>90?(touch?'Слева двигайтесь и поворачивайтесь':'Двигайтесь клавишами W A S D'):
      s.foes.length&&!p.kills&&s.time<45?(touch?'Повернитесь к зомби и удерживайте «Огонь» справа':'Наведите мышь на зомби и зажмите левую кнопку'):''
    el('Lesson').hidden=!lesson
    text('Lesson',lesson)
    text('Hp','♥ '+p.hp+(mate?'  ·  Напарник '+mate.hp:''))
    el('Hp').style.color=p.hp<32?'#ff8088':'#78f6ca'
    text('Ammo',Rail.guns[p.gun].name+'  '+(p.reload>0?'Перезарядка':p.rounds+' / '+p.ammo))
    text('Use',p.revive?'Помощь '+Math.floor(50*p.revive)+'%':act?act.text:'Действие')
    el('Use').disabled=!act
    text('Heal','Лечить · '+p.heal)
    text('Bomb','Граната · '+p.bomb)
    text('Flare','Приманка · '+p.flare)
    el('Give').hidden=solo||!p.gun
    el('Heal').disabled=!p.hp||p.hp>=100||!p.heal
    el('Bomb').disabled=!p.hp||!p.bomb
    el('Flare').disabled=!p.hp||!p.flare
  }
  const shortcuts={Heal:'KeyQ',Use:'KeyE',Give:'KeyG',Bomb:'Space',Flare:'KeyF',Ammo:'KeyR'}
  function press(key){
    keys.add(key)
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
      if(e.code==='Escape' && !e.repeat && playing){pause(!paused);return}
      if(!running()||!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft',...Object.values(shortcuts)].includes(e.code)) return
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
      const x=e.clientX-q.ox,y=e.clientY-q.oy,r=Math.max(42,Math.hypot(x,y))
      q.x=x/r;q.y=y/r
      q.node.style.transform='translate('+q.x*30+'px,'+q.y*30+'px)'
    }
    canvas.onpointerdown=e=>{
      if(!running()) return
      if(e.pointerType==='mouse'&&e.button===0) quickShot=true
      canvas.setPointerCapture(e.pointerId)
      if(e.pointerType!=='mouse'){
        const b=canvas.getBoundingClientRect(),left=e.clientX-b.left<b.width/2
        mouse=null
        if(!left){
          if(touchFire!==null) return
          touchFire=e.pointerId
          quickShot=true
          return
        }
        if(stick) return
        const base=el('Move')
        base.style.left=e.clientX-b.left+'px'
        base.style.top=e.clientY-b.top+'px'
        base.hidden=false
        stick={id:e.pointerId,ox:e.clientX,oy:e.clientY,node:base.firstChild}
      }
      follow(e)
    }
    canvas.onpointermove=follow
    canvas.onlostpointercapture=e=>{
      if(stick?.id===e.pointerId){
        el('Move').hidden=true
        stick=null
      }
      else if(touchFire===e.pointerId) touchFire=null
      else if(e.pointerType==='mouse') mouse=null
    }
    canvas.oncontextmenu=e=>e.preventDefault()
    for(const d of [$('modal'),$('roomChat')]) new MutationObserver(()=>{
      if(d.open&&running()) pause(true)
    }).observe(d,{attributes:true,attributeFilter:['open']})
  }
  el('Rules').onclick=()=>dialog(`<h2>Последний рейс</h2>
    <p>Спаситесь со станции, пока её захватывают зомби. Золотая стрелка ведёт к цели, голубая или жёлтая — к напарнику. На карте красные точки отмечают врагов.</p>
    <h3>Как вызвать поезд</h3>
    <ol><li>Идите к золотому кругу. Рядом с предохранителем нажмите E или «Взять». Вернитесь к генератору в центре, нажмите E и переживите зарядку. Каждый убитый зомби ускоряет её. Повторите это на двух других складах.</li>
    <li>Запустите генератор ещё одним нажатием E. Продержитесь три минуты. Можно бегать по всей станции. Путь к платформе ведёт на север.</li>
    <li>Когда поезд остановится, подойдите к светящейся двери. Вдвоём нужно стоять у двери одновременно.</li></ol>
    <h3>Управление</h3><p>Ходите на WASD. Цельтесь мышью и удерживайте левую кнопку для стрельбы. Стрелки тоже стреляют. На телефоне ведите пальцем слева, чтобы идти и поворачиваться. Отпустите палец, чтобы остановиться и сохранить направление. Удерживайте справа «Огонь», чтобы стрелять прямо перед собой.</p>
    <p>E — взять предмет или открыть ящик со знаком «+». R — перезарядить. После последнего патрона вы достанете запасной пистолет. Q — аптечка (+60 здоровья). Пробел — бросить гранату по прицелу. F — отвлечь орду огнём на 10 секунд. Esc — пауза.</p>
    <h3>Как выжить</h3><p>Ночью враги быстрее. Уклоняйтесь от зелёной кислоты плевальщиков. Громилы в красном ломают баррикады. Пули через стены и целые баррикады не проходят.</p>
    <p>Припасы подбираются на ходу. Меняйте пистолет на дробовик, автомат, карабин или пулемёт кнопкой E. Клавиша G оставляет оружие напарнику. Если друг упал, подойдите и удерживайте E или «Поднять» две секунды. Если все упали, вылазка окончена.</p>
    <p>Чат и правила ставят игру на паузу для обоих. Ведущий должен держать вкладку открытой до конца рейса.</p>`)
  function start(code,owner,localMode,offer){
    solo=localMode
    host=owner
    id=host?0:1
    chat.reset(solo)
    reset()
    view=railView(canvas)
    controls()
    if(!solo) connect(code,offer)
    $('exit').onclick=()=>{
      session?.leave()
      location.assign(gameUrl())
    }
    panel()
    requestAnimationFrame(frame)
  }
  el('Create').onclick=()=>configureRoom('T')
  el('Solo').onclick=()=>openGame('T',true,true)
  el('Full').onclick=async()=>{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await el('Game').requestFullscreen().catch(()=>{})
  }
  el('Start').onclick=play
  el('Pause').onclick=()=>pause(!paused)
  el('Resume').onclick=()=>pause(false)
  el('Invite').onclick=()=>session.invite()
  el('Retry').onclick=()=>session.connect()
  el('Direct').onclick=()=>session.openDirect()
  el('Quit').onclick=()=>$('exit').click()
  registerGame('T',{title,route:'train',rooms:true,panel:'trainGame',roomStorage:storage,start})
}

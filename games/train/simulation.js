// Coordinates are in station pixels. Only the room owner advances the world.
const Rail = (() => {
  const width=2240, height=1472, cell=32, cols=width/cell, rows=height/cell
  const generator={x:1120,y:672}, door={x:1120,y:188}
  const depots=[{x:950,y:784},{x:2016,y:1152},{x:304,y:1248}]
  const buildings=[
    [64,176,384,112],[1760,192,384,128],[1728,1248,448,128],
    [64,1008,448,128],[736,992,288,112],[1280,992,240,112],
    [672,432,192,96],[1376,432,192,96],[1056,560,128,64],
    [160,592,128,192],[1952,608,128,208],[544,736,96,272],[1600,656,96,272]
  ]
  const fences=[[864,460,128,28],[1248,460,128,28],[960,832,320,28],[816,656,28,144],[1396,656,28,144]]
  const crates=[[416,400],[784,592],[1088,912],[1312,736],[1648,384],[2000,464],[1488,896],
    [1824,1024],[2112,1152],[1296,1200],[848,1328],[144,1248],[416,912],[112,480],[1168,304]]
  const stealth={
    exit:{x:2020,y:474},
    walls:[
      [128,128,1984,32],[128,1312,1984,32],[128,128,32,1216],[2080,128,32,1216],
      [640,160,32,180],[640,468,32,540],[640,1136,32,176],
      [1264,160,32,360],[1264,648,32,340],[1264,1100,32,212],
      [1728,160,32,514],[1728,806,32,506],
      [280,425,180,28],[380,660,28,232],[178,950,132,28],
      [780,340,270,28],[945,565,28,305],[754,886,145,30],[1045,1110,145,28],
      [1380,430,208,28],[1485,698,28,210],[1580,1045,124,28],
      [1760,590,154,32],[2022,590,58,32],[1850,823,28,212]
    ],
    doors:[
      {flag:'north',rect:[640,340,32,128]},
      {flag:'south',rect:[640,1008,32,128]},
      {flag:'power',rect:[1264,520,32,128]},
      {flag:'gate',rect:[1728,674,32,132]},
      {flag:'signal',rect:[1914,590,108,32]}
    ],
    lockers:[[240,865],[486,360],[480,1180],[870,630],[1118,980],[1371,1105],[1614,475],[1926,830]],
    lamps:[[483,540,132],[1120,630,166],[825,1055,125],[1580,565,157],[1430,250,140],[1940,500,165]],
    stations:[
      {key:'pass',x:345,y:292,title:'Пропуск',text:'Забрать пропуск'},
      {key:'north',x:596,y:404,title:'Дверь по пропуску',text:'Открыть дверь'},
      {key:'south',x:583,y:1073,title:'Ручной привод',text:'Поднять створку',hold:2.2},
      {key:'relay',x:1110,y:420,title:'Реле',text:'Забрать реле'},
      {key:'power',x:845,y:1072,title:'Щитовая',text:'Подать питание',hold:2.5},
      {key:'log',x:1560,y:290,title:'Журнал диспетчера',text:'Забрать журнал'},
      {key:'gate',x:1690,y:740,title:'Шлюз',text:'Открыть шлюз',hold:2.6},
      {key:'signal',x:2018,y:1190,title:'Пульт платформы',text:'Разблокировать выход',hold:3.2}
    ],
    routes:[
      [[220,550],[330,550],[330,770],[220,770]],
      [[547,875],[547,515],[559,250],[491,250],[491,875]],
      [[730,490],[893,490],[893,785],[730,785]],
      [[1092,855],[1092,620],[1188,620],[1188,855]],
      [[1370,949],[1545,949],[1545,1138],[1370,1138]],
      [[1620,390],[1620,234],[1375,234],[1375,390]],
      [[1815,742],[2000,742],[2000,1095],[1815,1095]],
      [[1818,520],[2024,520],[2024,350],[1818,350]]
    ]
  }
  const stealthRange=z=>z.kind===2?170:220
  const crouched=p=>p.quiet===true
  const lit=(s,p)=>stealth.lamps.some(([x,y,r],i)=>(i===0||s.yard.power)&&Math.hypot(p.x-x,p.y-y)<r)
  const guns=[
    {name:'Пистолет',mag:14,delay:.24,damage:34,spread:.035},
    {name:'Дробовик',mag:7,delay:.65,damage:27,spread:.39},
    {name:'Автомат',mag:30,delay:.105,damage:27,spread:.09},
    {name:'Карабин',mag:10,delay:.38,damage:108,spread:.012},
    {name:'Пулемёт',mag:64,delay:.08,damage:25,spread:.16}
  ]
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
  function stickVector(x,y){
    const length=Math.hypot(x,y)
    if(length<8) return {x:0,y:0}
    const speed=Math.pow(clamp((length-8)/44,0,1),1.65)
    return {x:x/length*speed,y:y/length*speed}
  }
  const inside=(x,y,[l,t,w,h],pad=0)=>x>l-pad && x<l+w+pad && y>t-pad && y<t+h+pad
  const night=s=>s.mission==='stealth'||s.phase==='hold'||s.phase==='board'||s.time%150>=90
  const boosts={
    haste:{title:'Скорость',color:'#60eddf',icon:'»'},
    power:{title:'Урон',color:'#ffad56',icon:'×'},
    guard:{title:'Защита',color:'#96baff',icon:'◆'}
  }
  const boostKinds=Object.keys(boosts)
  const foeHp=[65,55,245,48]
  const slamRadius=146,slamTime=1.15,dashTime=.56,dashLength=230
  const acidRadius=54,acidLife=3
  function newRun(count,mission='station'){
    const players=Array.from({length:count},(_,i)=>({
      x:1070+i*74,y:740,angle:-1.57,hp:100,gun:0,rounds:14,ammo:70,heal:2,bomb:2,flare:2,
      stamina:100,sprinting:false,winded:false,haste:0,power:0,guard:0,
      kills:0,cool:0,reload:0,immune:0,revive:0,carry:false,walk:0,hit:0
    }))
    const state={players,mission,phase:'search',time:0,left:0,installed:0,spawn:12,serial:0,eventSerial:0,
      fences:fences.map(()=>180),boxes:crates.map(()=>true),foes:[],drops:[],shots:[],lights:[],events:[]}
    if(mission==='station') drop(state,{x:1000,y:758},'haste')
    if(mission==='stealth'){
      state.yard={pass:false,north:false,south:false,relay:false,power:false,log:false,gate:false,signal:false,noises:[],alarms:0}
      players.forEach((p,i)=>Object.assign(p,{x:230+i*54,y:1215,angle:-Math.PI/2,stealth:true,hidden:-1,
        quiet:false,bolts:3,stepAt:0,workKey:null,work:0}))
      const brutes=[3,4,7]
      state.foes=stealth.routes.map((route,i)=>({
        x:route[0][0],y:route[0][1],kind:brutes.includes(i)?2:0,hp:65,id:i+1,
        a:Math.atan2(route[1][1]-route[0][1],route[1][0]-route[0][0]),walk:0,hit:0,cool:0,
        route:i,waypoint:1,stun:0,alert:0,suspicion:0,investigate:0,linger:0
      }))
    }
    return state
  }
  function nextRun(previous){
    if(previous.mission==='station' && previous.phase==='won'){
      const crew=previous.players.map(({hp,gun,rounds,ammo,heal,bomb,flare,kills})=>
        ({hp,gun,rounds,ammo,heal,bomb,flare,kills}))
      return continueRun({time:previous.time,crew})
    }
    if(previous.mission==='stealth' && previous.campaign){
      if(previous.phase==='lost') return continueRun(previous.campaign)
      return newRun(previous.players.length)
    }
    return newRun(previous.players.length,previous.mission)
  }
  function continueRun(campaign){
    const state=newRun(campaign.crew.length,'stealth')
    state.campaign=campaign
    state.players.forEach((p,i)=>Object.assign(p,campaign.crew[i]))
    return state
  }
  function blocked(s,x,y,pad=12){
    if(s.mission==='stealth') return stealth.walls.some(b=>inside(x,y,b,pad)) ||
      stealth.doors.some(d=>!s.yard[d.flag] && inside(x,y,d.rect,pad))
    return x<pad||x>width-pad||y<pad||y>height-pad||
      buildings.some(b=>inside(x,y,b,pad))||fences.some((b,i)=>s.fences[i]>0&&inside(x,y,b,pad))
  }
  function move(s,p,dx,dy){
    if(!blocked(s,p.x+dx,p.y)) p.x+=dx
    if(!blocked(s,p.x,p.y+dy)) p.y+=dy
  }
  function drive(s,p,input,dt){
    const effort=Math.hypot(input.x,input.y)
    const hidden=p.hidden>=0
    p.sprinting=!!(p.hp && input.sprint && effort>.1 && !p.winded && !hidden)
    if(p.stealth) p.quiet=!!input.sneak && !p.sprinting
    const length=Math.max(1,effort)
    const pace=!p.hp?37:crouched(p)?101:p.sprinting?295:184
    const speed=pace*(p.hp && p.haste>s.time?1.25:1)*dt/length
    const x=p.x,y=p.y
    if(!hidden){
      move(s,p,input.x*speed,input.y*speed)
      p.angle=input.a
    }
    const dx=p.x-x,dy=p.y-y,distance=Math.hypot(dx,dy)
    if(distance<=.001) p.sprinting=false
    p.stamina=clamp(p.stamina+dt*(p.sprinting?-25:16),0,100)
    if(p.stamina<.001){
      p.stamina=0
      p.winded=true
    }
    if(p.stamina>=30) p.winded=false
    if(distance>.001){
      p.walk+=distance/13
      p.heading=Math.atan2(dy,dx)
    }
    p.stride=Math.min(1,distance/(dt*165||1))
  }
  function clear(s,a,b,pad=1){
    const steps=Math.ceil(dist(a,b)/9)
    for(let i=1;i<steps;i++){
      if(blocked(s,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,pad)) return false
    }
    return true
  }
  const canWalk=(s,a,b)=>clear(s,a,b,12)
  const point=([x,y])=>({x,y})
  function goal(s,p,name='Второй игрок'){
    const down=s.players.find(q=>!q.hp)
    if(down && p.hp) return {...down,label:'Поднять · '+name}
    if(s.mission==='stealth') return stealthGoal(s,p)
    if(s.phase==='board') return {...door,label:'К поезду'}
    if(s.phase==='hold') return {...generator,label:'Отбейте волну'}
    if(s.phase==='charge') return {...generator,label:'Защитите генератор'}
    if(s.players.some(q=>q.carry)) return {...generator,label:'Вставьте предохранитель'}
    if(s.installed===3) return {...generator,label:'Запустите генератор'}
    return {...depots[s.installed],label:'Найдите предохранитель'}
  }
  function stealthGoal(s,p){
    const y=s.yard
    let station
    if(!y.north && !y.south){
      const north=stealth.stations.find(q=>q.key===(y.pass?'north':'pass'))
      const south=stealth.stations.find(q=>q.key==='south')
      station=dist(p,north)<dist(p,south)?north:south
      return {...station,label:y.pass?'Откройте дверь или ручную створку':'Пропуск или ручной привод'}
    }
    const next=!y.relay?'relay':!y.power?'power':!y.log?'log':!y.gate?'gate':!y.signal?'signal':null
    station=stealth.stations.find(q=>q.key===next)
    if(station) return {...station,label:station.text}
    return {...stealth.exit,label:'Доберитесь до выхода'}
  }
  function sees(s,z,p){
    if(z.stun>0 || !p.hp || p.hidden>=0) return false
    const gap=dist(z,p)
    const range=stealthRange(z)*(lit(s,p)?1:.67)*(crouched(p)?.7:1)
    if(gap>range) return false
    const direction=Math.atan2(p.y-z.y,p.x-z.x)
    return (gap<36||Math.cos(direction-z.a)>.72) && clear(s,z,p)
  }
  function stealthAction(s,p,near){
    if(p.hidden>=0) return {text:'Выйти',hide:p.hidden}
    const target=s.foes.find(z=>z.kind!==2 && !(z.stun>0) && !z.alert && dist(p,z)<55 &&
      Math.cos(Math.atan2(p.y-z.y,p.x-z.x)-z.a)<-.55 && clear(s,p,z))
    if(target) return {text:'Оглушить',target}
    const station=stealth.stations.find(q=>!s.yard[q.key]&&near(q))
    if(station){
      if(station.key==='north'&&!s.yard.pass) return {text:'Нужен пропуск',blocked:true}
      if(station.key==='power'&&!s.yard.relay) return {text:'Нужно реле',blocked:true}
      if(station.key==='gate'&&(!s.yard.power||!s.yard.log))
        return {text:s.yard.log?'Нужно питание':'Нужен журнал',blocked:true}
      return {text:station.text,station}
    }
    const hide=stealth.lockers.findIndex((q,i)=>near(point(q)) && !s.players.some(friend=>friend.hidden===i))
    if(hide>=0 && !s.foes.some(z=>z.alert>0&&sees(s,z,p))) return {text:'Спрятаться',hide}
    return null
  }
  function makeNoise(s,at,range,kind){
    const list=s.yard.noises
    list.push({x:at.x,y:at.y,range,kind,time:s.time})
    if(list.length>16) list.shift()
  }
  function toss(s,p,kind,steps){
    const q={x:p.x,y:p.y}
    const dx=Math.cos(p.angle)*6,dy=Math.sin(p.angle)*6
    for(let i=0;i<steps;i++){
      if(blocked(s,q.x+dx,q.y+dy,4))break
      q.x+=dx
      q.y+=dy
    }
    const flight=.16+.28*dist(p,q)/(steps*6)
    p.toss=.4
    s.lights.push({...q,kind,by:s.players.indexOf(p),fromX:p.x,fromY:p.y,
      flight,air:flight,life:kind==='bomb'?.85:kind==='bolt'?flight:10})
  }
  function stealthMove(s,p,input){
    if(p.hidden>=0) return
    if(!crouched(p) && (p.sprinting||Math.hypot(input.x,input.y)>.48) && p.stepAt<=s.time){
      p.stepAt=s.time+.46
      makeNoise(s,p,p.sprinting?205:102,'step')
    }
    if(input.flare && p.bolts){
      p.bolts--
      toss(s,p,'bolt',30)
    }
  }
  function action(s,p){
    if(!p.hp) return null
    const near=q=>dist(p,q)<75 && clear(s,p,q)
    const buddy=s.players.find(q=>!q.hp && near(q))
    if(buddy) return {text:'Поднять',buddy}
    if(s.mission==='stealth') return stealthAction(s,p,near)
    if(s.phase==='search'){
      if(near(generator) && (p.carry||s.installed===3)) return {text:p.carry?'Вставить':'Запустить',power:true}
      if(!s.players.some(q=>q.carry) && s.installed<3 && near(depots[s.installed])) return {text:'Взять',fuse:true}
    }
    const item=s.drops.find(d=>d.kind==='gun' && near(d))
    if(item) return {text:guns[item.gun].name,item}
    const box=crates.findIndex((c,i)=>s.boxes[i] && near(point(c)))
    if(box>=0) return {text:'Открыть ящик',box}
    return null
  }
  function fx(s,type,p,x=0,y=0,gun){
    if(s.events.length<40) s.events.push({type,x:p.x,y:p.y,tx:x,ty:y,seq:++s.eventSerial,gun})
  }
  function drop(s,p,kind,gun,rounds){
    if(s.drops.length>=56) s.drops.shift()
    s.drops.push({x:p.x,y:p.y,kind,gun,rounds})
  }
  function loot(s,p){
    const r=Math.random()
    if(r<.26) drop(s,p,'gun',1+Math.floor(Math.random()*4))
    else drop(s,p,r<.58?'ammo':r<.76?'heal':r<.9?'bomb':'flare')
  }
  function discard(s,p){
    if(p.gun) drop(s,p,'gun',p.gun,p.rounds)
    p.gun=0
    p.rounds=0
    p.reload=0
  }
  function interact(s,p,a,dt){
    if(a.blocked) return
    if(a.buddy){
      p.revive+=dt
      if(p.revive>=2){
        a.buddy.hp=50
        a.buddy.immune=3
        p.revive=0
      }
    } else if(a.target){
      a.target.stun=12
      a.target.alert=0
      a.target.suspicion=0
      a.target.investigate=0
      a.target.linger=0
    } else if(a.station){
      const {key,hold}=a.station
      if(hold){
        p.work+=dt
        if(p.work<hold) return
        p.work=0
        p.workKey=null
      }
      s.yard[key]=true
      if(hold) makeNoise(s,a.station,key==='south'?312:205,'mechanism')
    } else if(a.hide!==undefined){
      if(p.hidden>=0) p.hidden=-1
      else {
        const [x,y]=stealth.lockers[a.hide]
        Object.assign(p,{x,y,hidden:a.hide})
      }
    } else if(a.fuse) p.carry=true
    else if(a.power){
      if(p.carry){
        p.carry=false
        s.installed++
        s.phase='charge'
        s.left=110
      } else {
        s.phase='hold'
        s.left=180
      }
    } else if(a.item){
      s.drops.splice(s.drops.indexOf(a.item),1)
      discard(s,p)
      p.gun=a.item.gun
      p.rounds=a.item.rounds??guns[p.gun].mag
    } else {
      s.boxes[a.box]=false
      const crate=point(crates[a.box])
      loot(s,crate)
      drop(s,{x:crate.x,y:crate.y+36},boostKinds[(a.box+1)%boostKinds.length])
      p.ammo+=28
    }
    if(!a.buddy) fx(s,'take',p)
  }
  function wound(s,p,n){
    if(!p.hp || p.immune>0) return
    const amount=p.guard>s.time?Math.ceil(n/2):n
    p.hp=Math.max(0,p.hp-amount)
    p.immune=.45
    p.hit=.25
    fx(s,'hurt',p)
    if(!p.hp && p.carry){
      p.carry=false
      const friend=s.players.find(q=>q.hp)
      if(friend) friend.carry=true
    }
  }
  function damage(s,z,p,n){
    if(z.hp<=0) return
    const amount=p.power>s.time?Math.round(n*1.6):n
    z.hp-=amount
    z.hit=.09
    if(z.hp>0) return
    if(s.phase==='charge') s.left=Math.max(0,s.left-.45)
    p.kills++
    fx(s,'kill',z)
    if(z.kind===2 || p.kills%8===0) drop(s,z,boostKinds[Math.floor(Math.random()*boostKinds.length)])
    else if(Math.random()<.19) loot(s,z)
  }
  function fire(s,p){
    const gun=guns[p.gun]
    p.cool=gun.delay
    p.recoil=.14
    p.rounds--
    for(let i=0;i<(p.gun===1?7:1);i++){
      const a=p.angle+(Math.random()-.5)*gun.spread,dx=Math.cos(a),dy=Math.sin(a)
      let range=p.gun===1?315:750
      const hits=[]
      for(const z of s.foes){
        if(z.hp<=0) continue
        const x=z.x-p.x,y=z.y-p.y,t=x*dx+y*dy
        if(t>=-7 && t<range && Math.abs(x*dy-y*dx)<(z.kind===2?24:17)) hits.push([t,z])
      }
      hits.sort((a,b)=>a[0]-b[0])
      let left=p.gun===3?3:1
      for(const [t,z] of hits){
        if(!clear(s,p,z)) break
        damage(s,z,p,gun.damage)
        if(!--left){range=t;break}
      }
      let t=0
      while(t<range&&!blocked(s,p.x+dx*t,p.y+dy*t,1)) t+=8
      fx(s,'shot',p,p.x+t*dx,p.y+t*dy,i===0?p.gun:undefined)
    }
  }
  function survivor(s,p,input,dt){
    drive(s,p,input,dt)
    p.hit-=dt
    p.immune-=dt
    p.cool-=dt
    p.toss=Math.max(0,(p.toss||0)-dt)
    p.recoil=Math.max(0,(p.recoil||0)-dt)
    if(!p.hp){
      p.revive=0
      if(p.stealth){p.work=0;p.workKey=null}
      return
    }
    const a=action(s,p)
    if(!input.use||!a?.buddy) p.revive=0
    const hold=a?.station?.hold
    const workKey=input.use&&hold?a.station.key:null
    if(p.stealth && p.workKey!==workKey){p.work=0;p.workKey=workKey}
    if(a && (hold?input.use:input.tap||input.use&&a.buddy)) interact(s,p,a,dt)
    if(s.mission!=='stealth' && input.give && p.gun) discard(s,p)
    if(input.heal && p.heal && p.hp<100){
      p.heal--
      p.hp=Math.min(100,p.hp+60)
      fx(s,'take',p)
    }
    if(s.mission==='stealth'){
      stealthMove(s,p,input)
      return
    }
    for(const kind of ['flare','bomb']){
      if(!input[kind]||!p[kind]) continue
      p[kind]--
      toss(s,p,kind,34)
    }
    s.drops=s.drops.filter(d=>{
      if(d.kind==='gun' || dist(p,d)>40 || !clear(s,p,d)) return true
      if(Object.hasOwn(boosts,d.kind)) p[d.kind]=s.time+20
      else {
        if(p[d.kind]>=(d.kind==='ammo'?250:5)) return true
        p[d.kind]+=d.kind==='ammo'?42:1
      }
      fx(s,'take',p)
      return false
    })
    if(p.reload>0){
      p.reload-=dt
      if(p.reload<=0){
        const add=Math.min(p.ammo,guns[p.gun].mag-p.rounds)
        p.rounds+=add;p.ammo-=add
      }
    } else if(input.reload||!p.rounds){
      if(p.ammo && p.rounds<guns[p.gun].mag) p.reload=1.05
      else if(!p.ammo&&!p.rounds){p.gun=0;p.rounds=14}
    } else if(input.fire && !p.revive && p.cool<=0) fire(s,p)
  }

  // Shared shortest-path field for the horde. Brutes can also approach fences.
  function flow(s,targets){
    const field=new Int16Array(rows*cols).fill(-1),queue=[]
    for(const p of targets){
      const k=index(p)
      field[k]=0
      queue.push(k)
    }
    for(let i=0;i<queue.length;i++){
      const k=queue[i]
      for(const n of [k-cols,k+cols,k-1,k+1]){
        if(field[n]!==-1 || blocked(s,n%cols*cell+16,Math.floor(n/cols)*cell+16)) continue
        field[n]=field[k]+1
        queue.push(n)
      }
    }
    return field
  }
  const index=p=>Math.floor(p.x/cell)+Math.floor(p.y/cell)*cols
  // Guide the player around solid carriages instead of pointing through a wall.
  function path(s,player,target){
    if(clear(s,player,target,s.mission==='stealth'?12:1)) return [target]
    const field=flow(s,[target]),route=[]
    let k=index(player)
    for(let i=0;i<80;i++){
      const n=[k-cols,k+cols,k-1,k+1].find(n=>field[n]>=0 && (field[k]<0||field[n]<field[k]))
      if(n===undefined) break
      k=n
      route.push({x:k%cols*cell+16,y:Math.floor(k/cols)*cell+16})
      if(!field[k]) break
    }
    return route.concat(target)
  }
  function spawn(s,live){
    const p=live[Math.floor(Math.random()*live.length)]
    for(let n=0;n<16;n++){
      const a=Math.random()*Math.PI*2
      const x=clamp(p.x+Math.cos(a)*620,18,width-18),y=clamp(p.y+Math.sin(a)*620,18,height-18)
      if(blocked(s,x,y,20)||live.some(q=>Math.hypot(x-q.x,y-q.y)<370)) continue
      const roll=Math.random(),kind=roll<.09 && s.time>48?2:roll<.27 && s.time>22?1:roll>.8 && s.time>15?3:0
      const hp=foeHp[kind]
      s.foes.push({x,y,kind,hp,id:++s.serial,cool:0,hit:0,a,walk:0})
      return
    }
  }
  // Lock the attack origin and direction during the warning, even if the target moves.
  function specialAttack(s,z,target,d,dt){
    if(z.windup>0){
      z.windup=Math.max(0,z.windup-dt)
      if(z.windup) return true
      if(z.kind===2){
        fx(s,'slam',z)
        for(const p of s.players){
          if(dist(z,p)<=slamRadius && clear(s,z,p)) wound(s,p,32)
        }
        z.cool=3
      } else {
        z.dash=dashLength
        z.cool=3.5
      }
      return true
    }
    if(z.dash>0){
      const step=Math.min(z.dash,dt*455)
      const x=z.x+Math.cos(z.a)*step,y=z.y+Math.sin(z.a)*step
      if(blocked(s,x,y)){
        z.dash=0
        return true
      }
      z.x=x;z.y=y
      z.walk+=dt*28
      z.dash-=step
      for(const p of s.players) if(dist(z,p)<32 && clear(s,z,p)){
        wound(s,p,16)
        z.dash=0
      }
      return true
    }
    if(z.cool>0) return false
    const inReach=z.kind===2?d<98:d>95 && d<245
    if(!inReach || !clear(s,z,target)) return false
    z.windup=z.kind===2?slamTime:dashTime
    z.a=Math.atan2(target.y-z.y,target.x-z.x)
    return true
  }
  function horde(s,dt,cache){
    const live=s.players.filter(p=>p.hp)
    if(!live.length){s.phase='lost';return}
    const lure=s.lights.find(l=>l.kind==='flare'&&!l.air)
    const targets=lure?[lure]:live
    if(!cache.field || cache.next<=s.time || cache.run!==s){
      cache.field=flow(s,targets)
      cache.run=s
      cache.next=s.time+.32
    }
    s.spawn-=dt
    if(s.spawn<=0 && s.foes.length<46){
      spawn(s,live)
      const rate=s.phase==='board'?.55:s.phase==='hold'?1.1-.55*(1-s.left/180):night(s)?1.05:2.6
      s.spawn=rate/(live.length===2?1.55:1)
    }
    for(const z of s.foes){
      if(z.hp<=0) continue
      z.cool-=dt;z.hit-=dt
      const target=targets.length===1||dist(z,targets[0])<dist(z,targets[1])?targets[0]:targets[1]
      const d=dist(z,target)
      if((z.kind===2||z.kind===3) && specialAttack(s,z,target,d,dt))continue
      z.a=Math.atan2(target.y-z.y,target.x-z.x)
      const spit=z.kind===1&&d<270&&clear(s,z,target)
      if((z.kind!==2 && d<32 && clear(s,z,target))||spit){
        if(z.cool<=0){
          z.cool=spit?2.5:1.05
          if(spit) s.shots.push({x:z.x,y:z.y,a:z.a,life:1.8})
          else if(!lure) wound(s,target,10)
        }
        continue
      }
      const wall=z.kind===2?fences.findIndex((b,i)=>s.fences[i]>0&&inside(z.x,z.y,b,48)):-1
      if(wall>=0){
        if(z.cool<=0){s.fences[wall]-=60;z.cool=.85;fx(s,'smash',z)}
        continue
      }
      if(!clear(s,z,target)||d>320){
        const k=index(z),field=cache.field
        let best=k
        for(const n of [k-cols,k+cols,k-1,k+1]){
          if(field[n]>=0 && (field[best]<0||field[n]<field[best])) best=n
        }
        if(best!==k) z.a=Math.atan2(Math.floor(best/cols)*cell+16-z.y,best%cols*cell+16-z.x)
      }
      let dx=Math.cos(z.a),dy=Math.sin(z.a)
      for(const other of s.foes){
        if(other===z) continue
        const gap=dist(z,other)
        if(gap>0&&gap<30){
          dx+=(z.x-other.x)/gap*.65
          dy+=(z.y-other.y)/gap*.65
        }
      }
      const step=[65,80,54,112][z.kind]*dt*(night(s)?1.28:1)
      move(s,z,dx*step,dy*step)
      z.walk+=dt*9
    }
    s.shots=s.shots.filter(q=>{
      q.life-=dt
      if(q.pool){
        if(q.life<=0) return false
        for(const p of live) if(dist(p,q)<acidRadius && clear(s,q,p)) wound(s,p,4)
        return true
      }
      const x=q.x+Math.cos(q.a)*dt*205,y=q.y+Math.sin(q.a)*dt*205
      if(q.life<=0 || blocked(s,x,y,3)){
        q.pool=true
        q.life=acidLife
        return true
      }
      q.x=x;q.y=y
      const p=live.find(p=>dist(p,q)<19)
      if(p) wound(s,p,14)
      return !p
    })
    if(!s.players.some(p=>p.hp)) s.phase='lost'
    s.foes=s.foes.filter(z=>z.hp>0)
  }
  function patrol(s,dt,cache){
    const noises=s.yard.noises
    for(const z of s.foes){
      z.cool-=dt
      z.hit-=dt
      if(z.stun>0){z.stun-=dt;continue}
      const visible=s.players.find(p=>sees(s,z,p))
      if(visible){
        z.suspicion=Math.min(1,z.suspicion+dt*(dist(z,visible)<65?2.8:1.55))
        if(z.suspicion>=1||z.alert>0){
          if(z.alert<=0) s.yard.alarms++
          z.alert=4
          z.search={x:visible.x,y:visible.y}
        }
      } else {
        z.suspicion=Math.max(0,z.suspicion-dt*.72)
        z.alert=Math.max(0,z.alert-dt)
      }
      z.investigate=Math.max(0,z.investigate-dt)
      if(!visible && z.alert<=0){
        const heard=noises.findLast(n=>s.time-n.time<=dt*1.01 && dist(n,z)<n.range*(clear(s,z,n)?1:.45))
        if(heard){
          z.investigate=heard.kind==='step'?1.5:4.2
          z.search={x:heard.x,y:heard.y}
          z.linger=0
        }
      }
      const route=stealth.routes[z.route],onPatrol=z.alert<=0 && z.investigate<=0
      if(visible && z.alert<=0){z.a=Math.atan2(visible.y-z.y,visible.x-z.x);continue}
      const target=onPatrol?point(route[z.waypoint]):z.search
      if(!target) continue
      const gap=dist(z,target)
      if(visible && z.alert>0 && gap<34 && z.cool<=0){
        wound(s,visible,z.kind===2?24:12)
        z.cool=1
      }
      if(gap<14){
        if(onPatrol){z.waypoint=(z.waypoint+1)%route.length;z.linger=.42}
        else z.a+=dt*.95
        continue
      }
      if(onPatrol && z.linger>0){z.linger-=dt;continue}
      const paths=cache.patrolPaths??=new Map()
      if(!canWalk(s,z,target)){
        let routeCache=paths.get(z.id)
        const key=index(target)
        if(!routeCache || routeCache.until<s.time||routeCache.key!==key){
          routeCache={until:s.time+.45,key,waypoints:path(s,z,target)}
          paths.set(z.id,routeCache)
        }
        const next=routeCache.waypoints.find(q=>dist(z,q)>13 && canWalk(s,z,q))
        if(!next) continue
        z.a=Math.atan2(next.y-z.y,next.x-z.x)
      } else z.a=Math.atan2(target.y-z.y,target.x-z.x)
      const speed=(z.alert>0?132:onPatrol?z.kind===2?54:62:94)*dt
      move(s,z,Math.cos(z.a)*speed,Math.sin(z.a)*speed)
      z.walk+=dt*9
    }
    s.yard.noises=noises.filter(n=>s.time-n.time<.9)
    if(!s.players.some(p=>p.hp)) s.phase='lost'
    else if(s.yard.signal && s.players.every(p=>p.hp && p.hidden<0 && dist(p,stealth.exit)<67)) s.phase='won'
  }
  function tick(s,inputs,dt,cache){
    s.time+=dt
    s.players.forEach((p,i)=>survivor(s,p,inputs[i],dt))
    s.lights=s.lights.filter(q=>{
      if(q.air>0){
        q.air=Math.max(0,q.air-dt)
        if(!q.air && q.kind==='flare')fx(s,'flare',q)
        if(!q.air && q.kind==='bolt'){
          makeNoise(s,q,252,'bolt')
          fx(s,'take',q)
          return false
        }
      }
      q.life-=dt
      if(q.life>0) return true
      if(q.kind==='bomb'){
        fx(s,'boom',q)
        for(const z of s.foes) if(dist(q,z)<155) damage(s,z,s.players[q.by],280)
      }
      return false
    })
    if(s.mission==='stealth'){patrol(s,dt,cache);return}
    horde(s,dt,cache)
    if(s.phase==='lost') return
    if(s.phase==='charge'||s.phase==='hold'){
      s.left-=dt
      if(s.left<=0) s.phase=s.phase==='charge'?'search':'board'
    }
    if(s.phase==='board'){
      s.left-=dt
      if(s.left<=-4 && s.players.every(p=>p.hp && dist(p,door)<98)) s.phase='won'
    }
  }
  return {boosts,foeHp,slamRadius,slamTime,dashLength,acidRadius,acidLife,newRun,nextRun,tick,path,goal,action,drive,stickVector,night,width,height,buildings,crates,fences,depots,generator,door,guns,dist,clamp,clear,blocked,stealthRange,lit,stealth}
})()

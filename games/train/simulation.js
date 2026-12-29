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
    exit:{x:1658,y:468},
    walls:[[472,368,1296,28],[472,1120,1296,28],[472,368,28,780],[1740,368,28,780],
      [710,400,32,260],[720,900,190,30],[910,540,32,290],[1010,570,260,32],
      [1210,680,34,270],[1430,903,276,32],[1500,545,34,72]],
    lockers:[[640,932],[885,760],[1160,658],[1465,520],[1560,855]],
    routes:[
      [[654,850],[654,700],[820,700],[820,850]],
      [[995,1025],[995,740],[1144,740],[1144,1025]],
      [[1370,810],[1580,810],[1580,650],[1370,650]],
      [[1110,480],[1526,480],[1526,514],[1110,514]]
    ]
  }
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
  function newRun(count,mission='station'){
    const players=Array.from({length:count},(_,i)=>({
      x:1070+i*74,y:740,angle:-1.57,hp:100,gun:0,rounds:14,ammo:70,heal:2,bomb:2,flare:2,
      kills:0,cool:0,reload:0,immune:0,revive:0,carry:false,walk:0,hit:0
    }))
    const state={players,mission,phase:'search',time:0,left:0,installed:0,spawn:12,serial:0,eventSerial:0,
      fences:fences.map(()=>180),boxes:crates.map(()=>true),foes:[],drops:[],shots:[],lights:[],events:[]}
    if(mission==='stealth'){
      players.forEach((p,i)=>Object.assign(p,{x:585+i*50,y:1050,angle:-Math.PI/2,stealth:true,hidden:-1}))
      state.foes=stealth.routes.map((route,i)=>({
        x:route[0][0],y:route[0][1],kind:i===2?2:0,hp:i===2?245:65,id:i+1,
        a:Math.atan2(route[1][1]-route[0][1],route[1][0]-route[0][0]),walk:0,hit:0,cool:0,
        route:i,waypoint:1,stun:0,alert:0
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
    if(s.mission==='stealth') return stealth.walls.some(b=>inside(x,y,b,pad))
    return x<pad||x>width-pad||y<pad||y>height-pad||
      buildings.some(b=>inside(x,y,b,pad))||fences.some((b,i)=>s.fences[i]>0&&inside(x,y,b,pad))
  }
  function move(s,p,dx,dy){
    if(!blocked(s,p.x+dx,p.y)) p.x+=dx
    if(!blocked(s,p.x,p.y+dy)) p.y+=dy
  }
  function drive(s,p,input,dt){
    if(p.hidden>=0) return
    const length=Math.max(1,Math.hypot(input.x,input.y))
    const speed=(p.hp?184:37)*dt/length
    move(s,p,input.x*speed,input.y*speed)
    p.angle=input.a
    if(input.x||input.y) p.walk+=dt*14
  }
  function clear(s,a,b){
    const steps=Math.ceil(dist(a,b)/9)
    for(let i=1;i<steps;i++){
      if(blocked(s,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,1)) return false
    }
    return true
  }
  const point=([x,y])=>({x,y})
  function goal(s,p){
    const down=s.players.find(q=>!q.hp)
    if(down && p.hp) return {...down,label:'Поднять напарника'}
    if(s.mission==='stealth') return {...stealth.exit,label:'Проберитесь к выходу'}
    if(s.phase==='board') return {...door,label:'К поезду'}
    if(s.phase==='hold') return {...generator,label:'Отбейте волну'}
    if(s.phase==='charge') return {...generator,label:'Защитите генератор'}
    if(s.players.some(q=>q.carry)) return {...generator,label:'Вставьте предохранитель'}
    if(s.installed===3) return {...generator,label:'Запустите генератор'}
    return {...depots[s.installed],label:'Найдите предохранитель'}
  }
  function sees(s,z,p){
    if(z.stun>0 || !p.hp || p.hidden>=0 || dist(z,p)>(z.kind===2?154:177)) return false
    const direction=Math.atan2(p.y-z.y,p.x-z.x)
    return Math.cos(direction-z.a)>.72 && clear(s,z,p)
  }
  function stealthAction(s,p,near){
    if(p.hidden>=0) return {text:'Выйти',hide:p.hidden}
    const target=s.foes.find(z=>z.kind!==2 && !(z.stun>0) && dist(p,z)<55 &&
      Math.cos(Math.atan2(p.y-z.y,p.x-z.x)-z.a)<-.55 && clear(s,p,z))
    if(target) return {text:'Оглушить',target}
    const hide=stealth.lockers.findIndex((q,i)=>near(point(q)) && !s.players.some(friend=>friend.hidden===i))
    if(hide>=0 && !s.foes.some(z=>sees(s,z,p))) return {text:'Спрятаться',hide}
    return null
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
      loot(s,point(crates[a.box]))
      p.ammo+=28
    }
    if(!a.buddy) fx(s,'take',p)
  }
  function wound(s,p,n){
    if(!p.hp || p.immune>0) return
    p.hp=Math.max(0,p.hp-n)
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
    z.hp-=n
    z.hit=.09
    if(z.hp>0) return
    if(s.phase==='charge') s.left=Math.max(0,s.left-.45)
    p.kills++
    fx(s,'kill',z)
    if(Math.random()<.19) loot(s,z)
  }
  function fire(s,p){
    const gun=guns[p.gun]
    p.cool=gun.delay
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
    if(!p.hp){p.revive=0;return}
    const a=action(s,p)
    if(!input.use||!a?.buddy) p.revive=0
    if(a && (input.tap||input.use&&a.buddy)) interact(s,p,a,dt)
    if(s.mission!=='stealth' && input.give && p.gun) discard(s,p)
    if(input.heal && p.heal && p.hp<100){
      p.heal--
      p.hp=Math.min(100,p.hp+60)
      fx(s,'take',p)
    }
    if(s.mission==='stealth') return
    for(const kind of ['flare','bomb']){
      if(!input[kind]||!p[kind]) continue
      p[kind]--
      const q={x:p.x,y:p.y}
      for(let i=0;i<34;i++){
        const x=q.x+Math.cos(p.angle)*6,y=q.y+Math.sin(p.angle)*6
        if(blocked(s,x,y,4)) break
        q.x=x;q.y=y
      }
      s.lights.push({...q,kind,life:kind==='bomb'?.85:10,by:s.players.indexOf(p)})
      if(kind==='flare') fx(s,'flare',q)
    }
    s.drops=s.drops.filter(d=>{
      if(d.kind==='gun'||dist(p,d)>40 || p[d.kind]>=(d.kind==='ammo'?250:5)) return true
      p[d.kind]+=d.kind==='ammo'?42:1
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
    if(clear(s,player,target)) return [target]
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
      const roll=Math.random(),kind=roll<.09 && s.time>48?2:roll<.27 && s.time>22?1:0
      const hp=[65,55,245][kind]
      s.foes.push({x,y,kind,hp,id:++s.serial,cool:0,hit:0,a,walk:0})
      return
    }
  }
  function horde(s,dt,cache){
    const live=s.players.filter(p=>p.hp)
    if(!live.length){s.phase='lost';return}
    const lure=s.lights.find(l=>l.kind==='flare')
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
      z.a=Math.atan2(target.y-z.y,target.x-z.x)
      const spit=z.kind===1&&d<270&&clear(s,z,target)
      if(d<(z.kind===2?41:32)||spit){
        if(z.cool<=0){
          z.cool=spit?2.5:1.05
          if(spit) s.shots.push({x:z.x,y:z.y,a:z.a,life:1.8})
          else if(!lure) wound(s,target,z.kind===2?24:10)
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
      const step=[65,80,54][z.kind]*dt*(night(s)?1.28:1)
      move(s,z,dx*step,dy*step)
      z.walk+=dt*9
    }
    s.shots=s.shots.filter(q=>{
      q.x+=Math.cos(q.a)*dt*205;q.y+=Math.sin(q.a)*dt*205
      const p=live.find(p=>dist(p,q)<19)
      if(p) wound(s,p,14)
      q.life-=dt
      return !p&&q.life>0&&!blocked(s,q.x,q.y,3)
    })
    if(!s.players.some(p=>p.hp)) s.phase='lost'
    s.foes=s.foes.filter(z=>z.hp>0)
  }
  function patrol(s,dt){
    for(const z of s.foes){
      z.cool-=dt
      z.hit-=dt
      if(z.stun>0){z.stun-=dt;continue}
      const visible=s.players.find(p=>sees(s,z,p))
      if(visible){z.alert=3;z.search={x:visible.x,y:visible.y}}
      else z.alert=Math.max(0,z.alert-dt)
      const route=stealth.routes[z.route]
      const target=z.alert>0?z.search:point(route[z.waypoint])
      if(!target) continue
      const gap=dist(z,target)
      if(gap<12 && !z.alert){z.waypoint=(z.waypoint+1)%route.length;continue}
      if(gap>3) z.a=Math.atan2(target.y-z.y,target.x-z.x)
      if(visible && gap<34 && z.cool<=0){
        wound(s,visible,z.kind===2?24:12)
        z.cool=1
      }
      const speed=(z.alert>0?110:z.kind===2?54:62)*dt
      if(gap>8){
        move(s,z,Math.cos(z.a)*speed,Math.sin(z.a)*speed)
        z.walk+=dt*9
      }
    }
    if(!s.players.some(p=>p.hp)) s.phase='lost'
    else if(s.players.every(p=>p.hp && p.hidden<0 && dist(p,stealth.exit)<67)) s.phase='won'
  }
  function tick(s,inputs,dt,cache){
    s.time+=dt
    s.players.forEach((p,i)=>survivor(s,p,inputs[i],dt))
    if(s.mission==='stealth'){patrol(s,dt);return}
    s.lights=s.lights.filter(q=>{
      q.life-=dt
      if(q.life>0) return true
      if(q.kind==='bomb'){
        fx(s,'boom',q)
        for(const z of s.foes) if(dist(q,z)<155) damage(s,z,s.players[q.by],280)
      }
      return false
    })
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
  return {newRun,nextRun,tick,path,goal,action,drive,stickVector,night,width,height,buildings,crates,fences,depots,generator,door,guns,dist,clamp,clear,stealth}
})()

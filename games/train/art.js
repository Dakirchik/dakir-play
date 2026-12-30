function railView(canvas){
  const c=canvas.getContext('2d',{alpha:false})
  const {width,height,clamp,dist}=Rail
  const ground=document.createElement('canvas')
  ground.width=width;ground.height=height
  const service=document.createElement('canvas')
  service.width=width;service.height=height
  let g=ground.getContext('2d'),cx=0,cy=0,zoom=1,w=0,h=0
  let effects=[],lastEvent=0,path=[],pathAt=0
  function reset(){
    effects=[]
    lastEvent=pathAt=0
    path=[]
  }
  const dark='#151426',gold='#ffd077',mint='#6bf2ce',red='#ff656f',white='#ffefd6'
  const box=(x,y,a,b,color)=>{
    g.fillStyle=color
    g.fillRect(Math.floor(x),Math.floor(y),a,b)
  }
  function dot(x,y,r,color){
    g.fillStyle=color
    g.beginPath()
    g.arc(x,y,r,0,Math.PI*2)
    g.fill()
  }
  function label(msg,x,y,color=white,size=12){
    g.font='bold '+size+'px Arial'
    g.textAlign='center'
    g.lineWidth=4
    g.strokeStyle=dark
    g.strokeText(msg,x,y)
    g.fillStyle=color
    g.fillText(msg,x,y)
  }
  function halo(x,y,r,color){
    const glow=g.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,color)
    glow.addColorStop(1,color.slice(0,7)+'00')
    box(x-r,y-r,r*2,r*2,glow)
  }
  function line(x,y,tx,ty,color,size=2){
    g.beginPath()
    g.moveTo(x,y);g.lineTo(tx,ty)
    g.strokeStyle=color;g.lineWidth=size;g.stroke()
  }
  function carriage(x,y,w,h,train=false){
    box(x-6,y-4,w+12,h+8,dark)
    box(x,y,w,h,train?'#b84a31':'#653853')
    box(x+3,y+3,w-6,h-36,train?'#623649':'#915066')
    for(let i=10;i<w-9;i+=12) box(x+i,y+4,4,h-42,'#321c3844')
    box(x,y+h-35,w,5,train?gold:'#c87970')
    for(let i=12;i<w-36;i+=46){
      box(x+i,y+h-26,32,19,dark)
      box(x+i+2,y+h-24,28,12,train?gold:'#352439')
      box(x+i+15,y+h-24,3,14,dark)
    }
    box(x,y+h-5,w,5,'#352438')
  }
  function station(){
    let seed=73
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    box(0,0,width,height,'#443652')
    for(let y=0;y<height;y+=48){
      for(let x=0;x<width;x+=64){
        box(x,y,62,46,['#52445c','#55465a','#574859','#584958'][Math.floor(random()*4)])
        box(x,y,62,2,'#64505f')
      }
    }
    for(let i=0;i<13600;i++) box(random()*width,random()*height,2+random()*11,3,random()<.5?'#ffcd8825':'#22173544')
    for(const x of [560,1568]){
      box(x,0,110,height,'#352f44')
      for(let y=0;y<height;y+=26) box(x+8,y,94,12,'#231e35')
      for(const dx of [20,85]){
        box(x+dx,0,8,height,'#806975')
        box(x+dx,0,3,height,'#c38b7e')
      }
    }
    box(0,0,width,152,'#262338')
    for(let x=0;x<width;x+=26) box(x,20,12,114,'#493747')
    for(const y of [42,104]){
      box(0,y,width,10,'#161525')
      box(0,y,width,5,'#968292')
      box(0,y,width,2,'#f4af83')
    }
    box(0,154,width,12,'#2d273b')
    for(let x=0;x<width;x+=32) box(x,156,22,6,'#efaa5e')
    for(let y=208;y<height;y+=96){
      for(const x of [925,1315]) box(x,y,5,48,'#d7a27888')
      for(const x of [16,width-32]){
        box(x,y,16,92,'#36283c')
        box(x,y,15,14,'#97576a')
      }
    }
    for(const y of [872,960]){
      for(let x=0;x<width;x+=92) box(x,y,52,4,'#e3ac8066')
    }
    for(let i=0;i<270;i++){
      const x=random()*width,y=random()*height
      if(x>48&&x<width-48&&y<height-55&&random()>.08) continue
      for(let j=0;j<20;j++) box(x+random()*55-22,y+random()*46-22,10,9,['#293247','#325056','#527262','#797953'][j%4])
    }
    for(const [i,[x,y,b,d]] of Rail.buildings.entries()){
      box(x-13,y+12,b+18,d+12,'#140f286e')
      if([4,5,6,7].includes(i)){carriage(x,y,b,d);continue}
      const roof=i%2?'#376175':'#524769'
      box(x-3,y-3,b+6,d+6,dark)
      box(x,y,b,d,'#352940')
      box(x+2,y,b-4,d-38,roof)
      for(let j=8;j<b;j+=16) box(x+j,y,4,d-38,'#120d232e')
      box(x,y,b,4,'#998391')
      box(x,y+d-41,b,6,'#de8769')
      box(x,y+d-35,b,6,'#221b36')
      for(let j=10;j<b-25;j+=42){
        box(x+j,y+d-26,28,20,'#1b1930')
        box(x+j+3,y+d-24,21,12,j%3?gold:'#625577')
        box(x+j+12,y+d-24,3,15,'#352136')
      }
      if(b>=240){
        box(x+b/2-48,y+d-70,96,26,dark)
        label(['СКЛАД 01','ДЕПО','СКЛАД 02','СКЛАД 03'][i],x+b/2,y+d-51,gold,15)
        box(x+12,y+10,42,38,'#2b293c')
        for(let l=0;l<5;l++) box(x+16,y+14+l*6,34,3,'#696075')
      }
    }
    label('П Л А Т Ф О Р М А    0 7',1120,268,'#dfaf85',19)
    for(const x of [956,1284,384,1856]){
      box(x-8,162,16,34,dark)
      box(x-9,157,18,8,gold)
      halo(x,175,100,'#ffb45299')
    }
    for(const [x,y,w,h] of Rail.fences) box(x,y,w,h,'#332535')
    g=c
  }
  station()
  g=service.getContext('2d')
  box(0,0,width,height,'#211b2e')
  const districts=[
    [160,480,'#343045','Приёмная'],
    [672,592,'#333f46','Щитовая'],
    [1296,432,'#413448','Архив'],
    [1760,320,'#303a43','Шлюз']
  ]
  for(const [left,span,tint,name] of districts){
    box(left,160,span,1152,tint)
    for(let y=172;y<1300;y+=48) for(let x=left+8;x<left+span-24;x+=48){
      box(x,y,43,43,'#c7c0e408')
      box(x,y+43,43,2,'#17142355')
    }
    label(name,left+span/2,199,'#ad9cb6',19)
  }
  for(const [x,y,a,b] of Rail.stealth.walls){
    box(x,y,a,b,'#231d30')
    box(x+3,y+3,a-6,Math.max(3,b-9),'#64546c')
    box(x,y+b-6,a,6,'#392c46')
  }
  const exit=Rail.stealth.exit
  box(exit.x-29,exit.y-25,58,50,'#282535')
  label('ВЫХОД',exit.x,exit.y+10,white,12)
  label('Обход',1280,1048,'#94bcbf',12)
  g=c
  function weapon(type,x,y,scale=1){
    const palettes=['#b7b1bc','#e4bb77','#78dbbd','#a9b5fa','#ee987f']
    const color=palettes[type]
    const rect=(a,b,w,h,tint)=>box(x+a*scale,y+b*scale,w*scale,h*scale,tint)
    if(type===0){
      rect(-13,-6,25,8,color);rect(-9,2,7,9,color);rect(7,-4,7,3,white)
    } else if(type===1){
      rect(-19,-4,15,8,'#b67a4c');rect(-4,-6,22,6,color);rect(-4,1,18,4,white);rect(-7,1,8,7,'#b67a4c')
    } else if(type===2){
      rect(-19,-4,13,6,color);rect(-6,-6,17,9,color);rect(11,-4,10,3,white);rect(-2,3,10,5,color);rect(1,8,7,4,color)
    } else if(type===3){
      rect(-18,-3,15,7,'#b67a4c');rect(-3,-5,13,8,color);rect(10,-4,13,3,white);rect(-4,-10,13,3,white)
    } else if(type===4){
      rect(-20,-5,12,8,color);rect(-8,-7,22,12,color);rect(14,-5,9,5,white);rect(-9,5,18,8,'#b67a4c');rect(14,2,3,8,color)
    }
  }
  function person(p,color,enemy=false){
    const big=enemy&&p.kind===2,spit=enemy&&p.kind===1
    const size=big?1.68:enemy&&p.kind===3?1.07:1.22
    g.save()
    g.translate(Math.round(p.x),Math.round(p.y))
    g.scale(size,size)
    box(-15,-4,30,19,'#110f2388')
    g.rotate(enemy?p.a:p.angle)
    if(!p.hp) g.rotate(1.6)
    const stride=enemy?Math.sin(p.walk)*5:Math.sin(p.walk)*7*(p.stride||0)
    const coat=p.hit>0?'#fff':color
    const recoil=clamp((p.recoil||0)/.14,0,1)**2
    const swing=clamp(1-(p.toss||0)/.4,0,1)
    // Let the feet follow the actual movement when strafing.
    g.save()
    if(!enemy && p.hp && p.stride)g.rotate(p.heading-p.angle)
    for(const side of [-1,1]){
      const x=Math.round(stride*side)
      box(-9+x,side*7-4,15,8,dark)
      box(-8+x,side*7-3,10,5,'#51405a')
    }
    g.restore()
    if(!enemy && p.hp){
      g.translate(Math.abs(stride)*.3-recoil*2,stride*.24)
      g.rotate(stride*.009-recoil*.035)
    }
    for(const side of [-1,1]){
      g.save()
      g.translate(-3,side*12)
      if(!enemy && p.hp){
        if(side===-1 && p.toss>0)g.rotate(-1.85*(1-swing)**2+.38*Math.sin(swing*Math.PI))
        else if(p.stealth)g.rotate(stride*.05*side)
        else g.translate(-recoil*4,0)
      }
      box(-5,-5,enemy?29:22,10,dark)
      box(-4,-4,enemy?19:16,7,coat)
      box(enemy?18:12,-3,7,6,enemy?'#be7a77':'#f9b37a')
      g.restore()
    }
    box(-13,-12,21,24,dark)
    box(-12,-10,19,20,coat)
    if(!enemy){
      box(-15,-9,8,18,dark)
      box(-14,-7,6,14,p.carry?gold:'#836048')
      if(!p.stealth){
        g.save()
        g.translate(23-recoil*6,-7)
        g.rotate(-.16*recoil+.34*Math.min(1,(p.toss||0)*4))
        weapon(p.gun,0,0,.69)
        g.restore()
      }
    }
    box(-7,-10,18,20,dark)
    box(-5,-8,14,16,enemy?(spit?'#8eb54e':'#999578'):'#ffbb83')
    box(-6,-8,9,16,enemy?'#493949':'#37253b')
    box(-4,-8,6,14,enemy?coat:'#75423a')
    if(!enemy) box(0,-9,4,18,coat)
    for(const y of [-6,3]) box(7,y,3,4,enemy?(spit?'#ceff40':'#ff424e'):dark)
    if(enemy && p.kind===3){
      for(const x of [-15,-9]) for(const side of [-1,1])line(x-4,side*7,x,0,white,2)
    }
    if(big) box(-12,-12,7,24,'#93524c')
    g.restore()
    if(enemy && p.hp<Rail.foeHp[p.kind]){
      box(p.x-16,p.y-29,32,4,dark)
      box(p.x-16,p.y-29,32*p.hp/Rail.foeHp[p.kind],4,red)
    }
  }
  function marker(p,t,color,offset=0){
    const y=p.y-38+offset
    dot(p.x,y,15,dark)
    label(t,p.x,y+6,color,17)
  }
  function loot(d){
    const {x,y,kind}=d
    const boost=Rail.boosts[kind]
    if(boost){
      halo(x,y,38,boost.color+'66')
      dot(x,y,17,dark)
      dot(x,y,15,boost.color)
      dot(x,y,13,'#282138')
      label(boost.icon,x,y+6,boost.color,19)
      label(boost.title,x,y-22,boost.color,13)
      return
    }
    const color={gun:gold,ammo:white,heal:red,bomb:'#bfabff',flare:'#ff884a'}[kind]
    box(x-15,y-15,30,30,dark)
    box(x-14,y-14,28,28,color)
    box(x-12,y-12,24,24,'#282138')
    if(kind==='heal'){
      box(x-3,y-9,6,18,color);box(x-9,y-3,18,6,color)
    } else if(kind==='gun'){
      weapon(d.gun,x,y,.68)
    } else if(kind==='ammo'){
      for(let i=-1;i<=1;i++) box(x+6*i-2,y-6,4,12,color)
    } else if(kind==='bomb'){
      dot(x,y+2,7,color);box(x-2,y-8,7,6,color)
    } else label('F',x,y+6,color,16)
  }
  function projectile(q){
    const t=clamp(1-q.air/q.flight,0,1),dx=q.x-q.fromX,dy=q.y-q.fromY
    const lift=4*t*(1-t)*Math.min(50,Math.hypot(dx,dy)*.26)
    const x=q.fromX+dx*t,y=q.fromY+dy*t
    const tint=q.kind==='flare'?red:q.kind==='bomb'?gold:mint
    dot(x,y,5-lift*.045,'#100d2399')
    line(x-dx*.09,y-lift-dy*.09,x,y-lift,tint+'ae',3)
    g.save()
    g.translate(x,y-lift)
    g.rotate(t*10)
    if(q.kind==='bolt'){
      box(-6,-2,12,4,white)
      box(-5,-4,3,8,mint)
    }else{
      dot(0,0,8,dark)
      dot(0,0,6,tint)
      box(-2,-9,5,5,white)
      box(-4,-3,4,3,white)
    }
    g.restore()
  }
  function warning(z){
    g.save()
    g.translate(z.x,z.y)
    if(z.kind===2){
      const progress=1-z.windup/Rail.slamTime
      dot(0,0,Rail.slamRadius,'#ff424121')
      dot(0,0,Rail.slamRadius*progress,'#ff65384d')
      g.beginPath()
      g.arc(0,0,Rail.slamRadius,0,Math.PI*2)
      g.strokeStyle=red
      g.lineWidth=3
      g.stroke()
      label('УДАР',0,-43,gold,14)
    }else{
      g.rotate(z.a)
      const reach=Rail.dashLength
      box(0,-28,reach,56,'#e989ff27')
      for(const side of [-1,1])line(0,side*28,reach,side*28,'#ed96ff',2)
      for(let x=45;x<reach;x+=36){
        line(x,-10,x+11,0,white,3)
        line(x,10,x+11,0,white,3)
      }
    }
    g.restore()
  }
  function draw(s,id,dt,peerName){
    const rect=canvas.getBoundingClientRect()
    const ratio=Math.min(devicePixelRatio,1.75)
    if(!rect.width || !rect.height) return
    if(canvas.width!==Math.round(rect.width*ratio)||canvas.height!==Math.round(rect.height*ratio)){
      canvas.width=Math.round(rect.width*ratio)
      canvas.height=Math.round(rect.height*ratio)
    }
    const p=s.players[id],mate=s.players[1-id],goal=Rail.goal(s,p,peerName)
    zoom=clamp(Math.min(rect.width/645,rect.height/396),.87,1.85)
    w=rect.width/zoom;h=rect.height/zoom
    cx=clamp(p.x-w/2,0,Math.max(0,width-w))
    cy=clamp(p.y-h/2,0,Math.max(0,height-h))
    g.setTransform(ratio*zoom,0,0,ratio*zoom,-cx*zoom*ratio,-cy*zoom*ratio)
    g.imageSmoothingEnabled=false
    box(cx,cy,w,h,dark)
    const quiet=s.mission==='stealth'
    g.drawImage(quiet?service:ground,0,0)
    if(Rail.night(s)) box(cx,cy,w,h,'#09094465')
    if(quiet) Rail.stealth.lamps.forEach(([x,y,r],i)=>{
      if(i===0||s.yard.power){
        halo(x,y,r,'#ffd6784d')
        dot(x,y,5,'#ffecb6')
      }
    })
    const guide=s.phase==='search'||s.phase==='board'||mate&&!mate.hp
    if(guide && p.hp && dist(p,goal)>75){
      if(s.time>=pathAt||path.at(-1)?.x!==goal.x||path.at(-1)?.y!==goal.y){
        path=Rail.path(s,p,goal)
        pathAt=s.time+.26
      }
      let from=p,travel=0,next=52
      for(const to of path){
        const len=dist(from,to),a=Math.atan2(to.y-from.y,to.x-from.x)
        while(next<travel+len && next<Math.min(220,dist(p,goal)-26)){
          const d=next-travel
          const x=from.x+Math.cos(a)*d,y=from.y+Math.sin(a)*d
          for(const k of [-1,1]){
            const tx=x-Math.cos(a+k*.75)*9,ty=y-Math.sin(a+k*.75)*9
            line(x,y,tx,ty,dark,6)
            line(x,y,tx,ty,gold,3)
          }
          next+=31
        }
        travel+=len
        if(travel>220) break
        from=to
      }
    }
    if(!quiet){
    const {x,y}=Rail.generator
    box(x-30,y-25,60,48,dark)
    box(x-27,y-22,54,34,'#ce6944')
    for(let j=0;j<3;j++) box(x-21+j*15,y-16,11,22,j<s.installed?mint:dark)
    for(const [i,[l,t,b,d]] of Rail.fences.entries()){
      if(s.fences[i]<=0) continue
      box(l,t,b,d,'#9b644b')
      for(let j=2;j<Math.max(b,d);j+=18) box(l+(b>d?j:0),t+(b>d?0:j),b>d?6:b,b>d?d:6,'#402f38')
      box(l,t,b,4,gold)
    }
    Rail.crates.forEach(([x,y],i)=>{
      if(!s.boxes[i]) return
      box(x-22,y-20,44,45,dark)
      box(x-19,y-17,38,33,'#95603f')
      box(x-19,y-17,38,5,gold)
      box(x-12,y-16,4,32,'#563639')
      box(x+8,y-16,4,32,'#563639')
      label('+',x,y+7,white,18)
    })
    if(s.phase==='board'){
      const offset=Math.min(0,-4-s.left)*410
      for(let i=-3;i<=3;i++) carriage(offset+1000+i*260,20,240,112,true)
      box(offset+1090,94,60,44,dark)
      box(offset+1094,96,52,36,gold)
    }
    } else {
      for(const d of Rail.stealth.doors){
        const [x,y,w,h]=d.rect
        const open=s.yard[d.flag]
        box(x,y,w,h,open?'#3e5b55':'#5b465d')
        const vertical=h>w
        if(!open){
          for(let offset=6;offset<(vertical?h:w)-3;offset+=13){
            if(vertical) box(x+4,y+offset,w-8,3,'#211831')
            else box(x+offset,y+4,3,h-8,'#211831')
          }
          box(x+w/2-5,y+h/2-8,10,16,red)
        } else if(vertical){
          box(x,y,w,8,mint);box(x,y+h-8,w,8,mint)
        } else {
          box(x,y,8,h,mint);box(x+w-8,y,8,h,mint)
        }
      }
      for(const q of Rail.stealth.stations){
        const done=s.yard[q.key]
        const color=done?mint:gold
        const sign={pass:'▱',north:'▥',south:'↥',relay:'◇',power:'ϟ',log:'≡',gate:'▥',signal:'↗'}[q.key]
        box(q.x-14,q.y-14,28,28,dark)
        box(q.x-12,q.y-12,24,24,done?'#3e5b55':'#65516a')
        label(done?'✓':sign,q.x,q.y+6,color,15)
        label(q.title,q.x,q.y+31,color,13)
      }
      const {x,y}=Rail.stealth.exit
      if(s.yard.signal) halo(x,y,86,'#75edc8aa')
      box(x-23,y-18,46,6,s.yard.signal?mint:red)
      for(const n of s.yard.noises){
        const t=clamp((s.time-n.time)/.9,0,1)
        g.beginPath();g.arc(n.x,n.y,Math.max(2,n.range*t),0,Math.PI*2)
        g.lineWidth=n.kind==='step'?1.5:3
        g.strokeStyle=n.kind==='step'?'#d5bbec62':'#ffd070a0'
        if(t<.85) g.stroke()
      }
      Rail.stealth.lockers.forEach(([x,y],i)=>{
        const occupied=s.players.some(q=>q.hidden===i)
        box(x-17,y-15,34,32,dark)
        box(x-14,y-13,28,26,occupied?'#496b60':'#64516b')
        box(x-1,y-11,2,22,dark)
        box(x+4,y-2,3,7,occupied?mint:white)
        label('⌂',x,y+30,mint,14)
      })
    }
    for(const q of s.lights){
      if(q.air>0)continue
      const color=q.kind==='flare'?red:gold
      halo(q.x,q.y,120,color+'99')
      const pulse=(Math.sin(s.time*(q.kind==='bomb'?30:9))+1)*.5
      dot(q.x,q.y,7+pulse*2,color)
      dot(q.x,q.y,3,white)
      if(q.kind==='flare')for(let i=0;i<3;i++){
        const phase=(s.time*1.6+i/3)%1
        box(q.x+Math.sin(i*3+s.time*6)*6,q.y-phase*30,3,4,gold)
      }
      if(q.kind==='bomb'){
        g.strokeStyle=gold;g.lineWidth=2;g.beginPath();g.arc(q.x,q.y,155,0,7);g.stroke()
      }
    }
    for(const q of s.shots) if(q.pool){
      g.save()
      g.globalAlpha=clamp(q.life,0,1)
      dot(q.x,q.y,Rail.acidRadius,'#9ddd394a')
      g.beginPath()
      g.arc(q.x,q.y,Rail.acidRadius,-Math.PI/2,Math.PI*2*q.life/Rail.acidLife-Math.PI/2)
      g.strokeStyle='#c2fb55'
      g.lineWidth=3
      g.stroke()
      for(let i=0;i<9;i++){
        const r=12+i*4
        dot(q.x+Math.sin(i*17)*r,q.y+Math.cos(i*17)*r,2+Math.cos(s.time*6+i),'#ddff70')
      }
      g.restore()
    }
    for(const z of s.foes) if(z.windup>0) warning(z)
    for(const d of s.drops) loot(d)
    if(!quiet&&s.phase==='search'&&s.installed<3&&!s.players.some(q=>q.carry)){
      const q=Rail.depots[s.installed]
      halo(q.x,q.y,70,'#ffbd42aa')
      box(q.x-9,q.y-18,18,36,white);box(q.x-6,q.y-12,12,24,'#ea8943')
    }
    if(quiet) for(const z of s.foes){
      if(z.stun>0 || z.x<cx-220 || z.x>cx+w+220 || z.y<cy-220 || z.y>cy+h+220) continue
      g.beginPath()
      g.moveTo(z.x,z.y)
      const range=Rail.stealthRange(z),halfAngle=Math.acos(.72)
      for(let i=0;i<=20;i++){
        const a=z.a+halfAngle*(i/10-1),dx=Math.cos(a),dy=Math.sin(a)
        let r=0
        while(r<range && !Rail.blocked(s,z.x+dx*r,z.y+dy*r,1)) r+=8
        g.lineTo(z.x+dx*Math.min(r,range),z.y+dy*Math.min(r,range))
      }
      g.closePath()
      g.fillStyle=z.alert>0?'#ff656f52':z.suspicion>.1?'#ffc26841':'#f1bc5621'
      g.fill()
    }
    for(const z of s.foes){
      if(z.dash>0){
        const dx=Math.cos(z.a),dy=Math.sin(z.a)
        for(const offset of [-11,0,11]){
          const x=z.x-offset*dy,y=z.y+offset*dx
          line(x,y,x-54*dx,y-54*dy,'#df8affbb',4)
        }
      }
      person(z,['#789356','#a4de42','#de5748','#d586ff'][z.kind],true)
      if(z.stun>0) marker(z,'Z',mint)
      else if(z.alert>0) marker(z,'!',red)
      else if(z.suspicion>.1){
        box(z.x-17,z.y-36,34,5,dark)
        box(z.x-16,z.y-35,32*z.suspicion,3,gold)
      } else if(z.investigate>0) marker(z,'?',gold)
    }
    for(const q of s.shots) if(!q.pool){halo(q.x,q.y,26,'#caff41cc');dot(q.x,q.y,6,'#d5ff63')}
    s.players.forEach((q,i)=>{
      const tint=i?gold:mint
      if(q.hidden>=0){
        marker(q,'⌂',tint,-4)
        label(i===id?'Вы':peerName,q.x,q.y-62,tint,12)
        return
      }
      halo(q.x,q.y,q.quiet?65:112,tint+'24')
      if(q.sprinting){
        const dx=Math.cos(q.heading),dy=Math.sin(q.heading)
        for(const side of [-12,12]){
          const x=q.x-side*dy,y=q.y+side*dx
          line(x-dx*14,y-dy*14,x-dx*35,y-dy*35,tint+'99',3)
        }
      }
      if(q.guard>s.time){
        g.strokeStyle=Rail.boosts.guard.color
        g.lineWidth=2
        g.beginPath();g.arc(q.x,q.y,29,0,Math.PI*2);g.stroke()
      }
      person(q,tint)
      if(!q.hp) marker(q,'+',red)
      else if(i!==id){
        box(q.x-22,q.y-36,44,6,dark)
        box(q.x-22,q.y-36,q.hp*.44,6,tint)
      } else if(!quiet){
        const a=p.angle
        for(let k=42;k<125;k+=12) box(q.x+Math.cos(a)*k-1,q.y+Math.sin(a)*k-1,3,3,'#fffa')
      }
    })
    for(const q of s.lights)if(q.air>0)projectile(q)
    if(guide && p.hp){
      const offset=Math.sin(s.time*4)*4
      g.strokeStyle=gold;g.lineWidth=2
      g.beginPath();g.arc(goal.x,goal.y,32+offset,0,7);g.stroke()
      const name=!mate?.hp&&mate?peerName:quiet?(goal.title||'Выход'):s.phase==='board'?'Выход':s.players.some(q=>q.carry)||s.installed===3?'Генератор':'Предохранитель'
      const len=name.length*4+10
      const tagY=goal.y+(goal.y>p.y+8?56:-48)+offset
      box(goal.x-len,tagY-15,len*2,22,dark)
      label(name,goal.x,tagY,gold,13)
      if(goal.y<=p.y) label('▼',goal.x,goal.y-25+offset,gold,14)
    }
    if(!s.installed&&s.time<5) label('ВЫ',p.x,p.y-32,mint,13)
    if(mate && mate.hp && !(mate.hidden>=0) && mate.x>cx && mate.x<cx+w && mate.y>cy && mate.y<cy+h){
      const radius=Math.min(84,w/2-5)
      label(peerName,clamp(mate.x,cx+radius,cx+w-radius),Math.max(cy+16,mate.y-43),id?mint:gold,12)
    }
    // The host retains events until it sends a frame. Draw each burst once.
    for(const event of s.events){
      if(event.seq<=lastEvent)continue
      lastEvent=event.seq
      effects.push({...event,age:0})
    }
    effects=effects.filter(e=>{
      const t=e.age
      e.age+=dt
      if(e.type==='shot'){
        const a=Math.atan2(e.ty-e.y,e.tx-e.x),dx=Math.cos(a),dy=Math.sin(a)
        const muzzle=Math.min(36,Math.hypot(e.tx-e.x,e.ty-e.y))
        const x=e.x+dx*muzzle,y=e.y+dy*muzzle
        line(x,y,e.tx,e.ty,'#ffdf8099')
        if(e.gun!==undefined){
          halo(x,y,48,'#ffb53c99')
          const reach=19*clamp(1-t/.075,0,1)
          for(const d of [-.54,0,.54]){
            const length=d?reach*.6:reach
            line(x,y,x+Math.cos(a+d)*length,y+Math.sin(a+d)*length,d?gold:white,d?3:5)
          }
          box(e.x+dy*(10+t*190)-dx*t*100,e.y-dx*(10+t*190)-dy*t*100,4,3,gold)
        }
        return e.age<.075
      }
      if(e.type==='slam'){
        const f=clamp(t/.34,0,1)
        g.save()
        g.globalAlpha=1-f
        g.beginPath()
        g.arc(e.x,e.y,Rail.slamRadius*(1-(1-f)**4),0,Math.PI*2)
        g.strokeStyle='#ff9566'
        g.lineWidth=12-8*f
        g.stroke()
        g.restore()
        return e.age<.34
      }
      const color={kill:'#ff6666',boom:gold,hurt:red,take:mint,smash:gold,flare:red}[e.type]
      if(!color) return false
      const r=e.type==='boom'?155:36
      if(e.type==='boom'){
        const f=clamp(t/.3,0,1)
        g.save()
        g.globalAlpha=1-f
        halo(e.x,e.y,90+f*145,'#ff8b38ee')
        dot(e.x,e.y,54*(1-f),white)
        g.beginPath();g.arc(e.x,e.y,155*(1-(1-f)**3),0,Math.PI*2)
        g.lineWidth=7*(1-f);g.strokeStyle=gold;g.stroke()
        g.restore()
      }else halo(e.x,e.y,r,color+'55')
      for(let k=0;k<12;k++) box(e.x+Math.cos(k*11)*r*t*3,e.y+Math.sin(k*11)*r*t*3,5,5,color)
      return e.age<.28
    })
    g.setTransform(ratio,0,0,ratio,0,0)
    const W=rect.width,H=rect.height
    if(p.hit>0){g.strokeStyle='#ff494988';g.lineWidth=15;g.strokeRect(0,0,W,H)}
    function pointer(target,color,sign){
      const x=(target.x-cx)*zoom,y=(target.y-cy)*zoom
      if(x>22&&y>60&&x<W-22&&y<H-22) return
      const a=Math.atan2(y-H/2,x-W/2)
      const r=Math.min((W/2-24)/Math.abs(Math.cos(a)),(H/2-58)/Math.abs(Math.sin(a)))
      g.save()
      g.translate(W/2+r*Math.cos(a),H/2+r*Math.sin(a))
      dot(0,0,16,dark)
      g.rotate(a)
      line(9,0,2,-7,color,3);line(9,0,2,7,color,3)
      g.restore()
      if(sign) label(sign,clamp(x,30,W-30),clamp(y,54,H-45),color)
    }
    if(mate && mate.hp) pointer(mate,id?mint:gold,'')
    if(guide) pointer(goal,gold,'')
    if(W>580 && H>300 && !matchMedia('(pointer:coarse)').matches){
      g.save()
      g.translate(W-137,13);g.scale(.055,.055)
      box(-36,-36,width+72,height+72,'#100d21d9')
      for(const b of quiet?Rail.stealth.walls:Rail.buildings) box(...b,'#605972')
      for(const z of s.foes) dot(z.x,z.y,27,red)
      if(quiet) for(const d of Rail.stealth.doors) if(!s.yard[d.flag]) box(...d.rect,'#c9837d')
      dot(goal.x,goal.y,65,gold)
      s.players.forEach((q,i)=>dot(q.x,q.y,48,i?gold:mint))
      g.restore()
    }
  }
  function aim(x,y,p){
    const rect=canvas.getBoundingClientRect()
    return Math.atan2(y-rect.top-(p.y-cy)*zoom,x-rect.left-(p.x-cx)*zoom)
  }
  return {draw,aim,reset}
}

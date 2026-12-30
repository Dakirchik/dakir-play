// The conductor and signal use the same timeline as the radio subtitles.
function railStory(canvas,speaker,subtitle,progress,length){
  const g=canvas.getContext('2d',{alpha:false})
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const dark='#100d21',steel='#43405e',rust='#a3403b',cream='#ffedd1',amber='#ffba55',mint='#74f0ce'
  const lines=[
    ['Машинист','«Северную» прошли. Впереди ремонтный тоннель… Стоп! Кто-то закрыл шлюз.'],
    ['Диспетчер · канал 7','Я запер шлюз. Они идут на звук. В служебном крыле есть обход.'],
    ['Диспетчер · канал 7','Найдите реле и включите щитовую. В моём журнале — код выхода. Дальше тихо.']
  ]
  function box(x,y,w,h,color){
    g.fillStyle=color
    g.fillRect(Math.round(x),Math.round(y),w,h)
  }
  function glow(x,y,r,color){
    const glow=g.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,color)
    glow.addColorStop(1,color.slice(0,7)+'00')
    box(x-r,y-r,2*r,2*r,glow)
  }
  function train(x,y,car){
    box(x,y,204,82,dark)
    box(x+3,y+4,198,66,rust)
    box(x+3,y+8,198,5,'#e57445')
    box(x+3,y+53,198,4,amber)
    for(let i=0;i<5;i++){
      box(x+9+36*i,y+19,30,26,dark)
      box(x+12+36*i,y+22,24,18,i%3===car?'#ab664a':amber)
      box(x+23+36*i,y+22,2,18,'#5b3342')
    }
    for(const n of [26,48,148,170]){
      box(x+n-8,y+73,16,16,dark)
      box(x+n-4,y+77,8,8,steel)
    }
    box(x+202,y+54,6,8,amber)
  }
  function draw(time,count){
    const beat=Math.min(2,Math.floor(time/5))
    if(speaker.textContent!==lines[beat][0])speaker.textContent=lines[beat][0]
    if(subtitle.textContent!==lines[beat][1])subtitle.textContent=lines[beat][1]
    progress.value=time/length
    const ratio=Math.min(devicePixelRatio,2),rect=canvas.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    const W=Math.round(rect.width*ratio),H=Math.round(rect.height*ratio)
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    const scale=H/200,w=W/scale
    const t=reduced.matches?beat*5+4:time
    const brake=Math.max(0,1-t/5)**2
    const shift=brake*560
    g.setTransform(scale,0,0,scale,W/2,0)
    box(-w/2,0,w+1,200,dark)
    box(-w/2,14,w+1,123,'#27243e')
    for(let x=shift%130-130*Math.ceil(w/260+1);x<w/2;x+=130){
      box(x,16,123,110,'#38334d')
      box(x,25,123,7,'#524260')
      box(x+5,38,5,72,'#302942')
      for(let j=0;j<4;j++)box(x+26,61+j*6,56,3,steel)
      box(x+26,35,55,4,cream)
      glow(x+55,37,56,'#ac8ff540')
    }
    for(let i=0;i<2;i++){
      box(-w/2,152+i*16,w+1,4,'#61546a')
      for(let x=-Math.ceil(w/40)*20+shift%20;x<w/2;x+=20)box(x,148+i*16,6,13,'#392c42')
    }
    const gate=116+shift
    box(gate,10,w,154,dark)
    for(let i=0;i<18;i++)box(gate+4,18+i*8,w,6,i===11?'#c9664a':'#464056')
    box(gate-27,72,6,74,steel)
    box(gate-35,55,22,44,dark)
    box(gate-30,61,12,12,'#ff485a')
    box(gate-30,81,12,12,'#343045')
    glow(gate-24,67,42,'#fa263aaa')
    const car=-160-brake*75
    for(let x=car-212;x>-w/2-212;x-=212)train(x,65,1)
    train(car,65,0)
    glow(car+48,124,84,'#ffb54566')
    if(t>5){
      const open=Math.min(1,(t-5)/1.4)
      box(car+113,83,34,52,dark)
      box(car+113,83,17*(1-open),52,'#743a42')
      box(car+130+17*open,83,17*(1-open),52,'#743a42')
      glow(car+130,135,58,'#ffb75477')
      for(let i=0;i<count;i++){
        const step=Math.max(0,Math.min(1,(t-6.5-i*.84)/6))
        if(!step)continue
        const x=car+130+step*(102-i*19),y=131+Math.min(1,step*4)*45
        const stride=step<1?Math.round(Math.sin(step*44)*3):0
        box(x-8,y+1,19,3,'#0e091c88')
        box(x-4-stride,y-8,5,10,steel)
        box(x+2+stride,y-8,5,10,steel)
        box(x-7,y-22,13,16,i?amber:mint)
        box(x-10,y-21,6,13,'#69444a')
        box(x-4,y-31,10,10,'#ffc399')
        box(x-6,y-33,11,7,dark)
        box(x+4,y-23,9,4,'#ffda9d')
      }
    }
    if(t>=10){
      glow(82,170,36,'#63edc999')
      box(79,152,5,24,mint)
      for(let i=0;i<4;i++)box(81+i*3,151+i*3,4,4,mint)
    }
    if(!reduced.matches){
      g.globalAlpha=Math.max(0,1-Math.min(time,length-time)*2)
      box(-w/2,0,w+1,200,dark)
      g.globalAlpha=1
    }
  }
  return {draw}
}

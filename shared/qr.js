// QR version 5-L, byte mode, mask 0. Local invitations are ASCII.
function qr(url) {
  const bits=[]
  function append(value,count) {
    for(let i=count-1;i>=0;i--) bits.push((value>>i)&1)
  }
  append(4,4)
  append(url.length,8)
  for(const c of url) append(c.charCodeAt(0),8)
  append(0,4)
  for(let pad=236;bits.length<864;pad^=253) append(pad,8)
  function multiply(a,b) {
    let v=0
    while(b) {
      if(b&1) v^=a
      b>>=1
      a=(a<<1)^((a&128)?285:0)
    }
    return v
  }
  let polynomial=[1], root=1
  for(let i=0;i<26;i++) {
    const next=[...polynomial,0]
    polynomial.forEach((v,j)=>next[j+1]^=multiply(root,v))
    polynomial=next
    root=multiply(root,2)
  }
  const check=Array(26).fill(0)
  for(let i=0;i<864;i+=8) {
    const byte=bits.slice(i,i+8).reduce((a,b)=>a*2+b,0)
    const factor=check.shift()^byte
    check.push(0)
    for(let j=0;j<26;j++) check[j]^=multiply(polynomial[j+1],factor)
  }
  check.forEach(v=>append(v,8))
  const grid=Array.from({length:37},()=>Array(37).fill(null))
  function square(x,y,radius,white) {
    for(let j=-radius;j<=radius;j++) for(let i=-radius;i<=radius;i++) {
      if(grid[y+j]?.[x+i]===null) grid[y+j][x+i]=!white.includes(Math.max(Math.abs(j),Math.abs(i)))
    }
  }
  for(const [x,y] of [[3,3],[33,3],[3,33]]) square(x,y,4,[2,4])
  square(30,30,2,[1])
  for(let i=8;i<29;i++) grid[i][6]=grid[6][i]=i%2===0
  for(let i=0;i<15;i++) {
    const v=(0x77c4>>i)&1
    if(i<8) grid[i<6?i:i+1][8]=grid[8][36-i]=v
    else grid[8][i===8?7:14-i]=grid[22+i][8]=v
  }
  grid[29][8]=1
  let k=0, up=true
  for(let col=36;col>0;col-=2) {
    if(col===6) col--
    for(let i=0;i<37;i++) {
      const y=up?36-i:i
      for(const x of [col,col-1]) if(grid[y][x]===null) grid[y][x]=bits[k++]^((x+y)%2===0)
    }
    up=!up
  }
  let path=''
  grid.forEach((row,y)=>row.forEach((v,x)=>{if(v) path+='M'+x+' '+y+'h1v1h-1z'}))
  return '<svg viewBox="-4 -4 45 45" shape-rendering="crispEdges"><path d="'+path+'"/></svg>'
}



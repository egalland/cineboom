const colors = ['#d3ff35','#ff78ae','#ffbf44','#6bfaff','#a58bff','#fff']
export function decorate() {
  let seed = 68
  const rand = () => (seed=seed*16807%2147483647)/2147483647
  const w = document.querySelector('#twinkles')
  for (let i=0;i<96;i++){
    const s = document.createElement('i')
    const star=i%6===0, dash=i%10===1
    s.className=star?'sparkle':dash?'dash':'dot'
    let x=rand()*100,y=rand()*100
    if (x>30 && x<70 && y>8 && y<94) x=(x-30)*.53+(i%2?78:0)
    s.style.cssText=`left:${x}%;top:${y}%;--period:${1.8+rand()*2.2}s;--delay:-${rand()*4}s;--size:${star?8+rand()*14:dash?7+rand()*9:2+rand()*3}px;--color:${(star||dash)?colors[i%5]:'#bf8cff'};--rot:${rand()*180}deg`
    w.append(s)
  }
  const spark=document.querySelector('#spark')
  for(let i=0;i<15;i++){
    const b = document.createElement('i')
    b.style.cssText=`--delay:-${rand()*1.25}s;--angle:${rand()*215-96}deg;--d:-${480+rand()*625}%`
    spark.append(b)
  }
}

export class Particles {
  constructor(canvas,reduce) {
    this.canvas=canvas
    this.ctx=canvas.getContext('2d')
    this.reduce=reduce
    this.bits=[]
    this.frame=0
    this.paint=this.paint.bind(this)
  }
  burst(kind,aim) {
    if(this.reduce() || !this.ctx) return
    const box=aim?.getBoundingClientRect()
    const {clientWidth:w,clientHeight:h}=this.canvas
    const x=box?box.left+box.width/2:w/2, y=box?box.top+box.height/2:h*.44
    const boom=kind==='boom', win=kind==='win', time=performance.now()
    const count=boom?126:win?138:22
    const speed=Math.min(1.2, w/660+.44)
    const shades=boom?['#ffd44a','#ff7e23','#ff4537','#ffd989','#fff8aa','#fff']:colors
    if(boom) this.shock={x,y,time}
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2
      const v=(boom?220+Math.random()*825:60+Math.random()*245)*speed
      const sign=i%2?-1:1
      this.bits.push({
        x:win?sign>0?0:w:x, y:win?h*.78:y,
        vx:win?sign*w*(.12+Math.random()*.54):Math.cos(a)*v,
        vy:win?-h*(.8+Math.random()*.67):Math.sin(a)*v-(boom?185:55),
        gravity:win?1.27*h:boom?1200:520, spin:8*(.4+Math.random())*sign,
        t:time+(win?Math.random()*340:Math.random()*60),
        life:win?2400:boom?520+Math.random()*720:310+Math.random()*350,
        size:(boom?4+Math.random()*14:win?5+Math.random()*8:3+Math.random()*5)*speed,
        kind, color:shades[i%shades.length],angle:a, dot:i%3===0
      })
    }
    if(!this.frame)this.frame=requestAnimationFrame(this.paint)
  }
  paint(t) {
    const {canvas:c,ctx}=this
    const r=Math.min(window.devicePixelRatio || 1,2), w=c.clientWidth,h=c.clientHeight
    if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)) {
      c.width=Math.round(w*r);c.height=Math.round(h*r)
    }
    ctx.setTransform(r,0,0,r,0,0)
    ctx.clearRect(0,0,w,h)
    if(this.shock){
      const {x,y,time}=this.shock, p=Math.max(0,(t-time)/450)
      if(p<1){
        const radius=(1-(1-p)**3)*Math.min(w,h)*.7+1
        ctx.globalAlpha=(1-p)**2
        ctx.lineWidth=28*(1-p)+1
        ctx.strokeStyle='#ffde57'
        ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.stroke()
        const g=ctx.createRadialGradient(x,y,0,x,y,radius*1.25)
        g.addColorStop(0,'#fffed6');g.addColorStop(.4,'#ffb900');g.addColorStop(1,'#ff410000')
        ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
        ctx.globalAlpha=1
      } else this.shock=null
    }
    this.bits=this.bits.filter(p=>t-p.t<p.life)
    for(const p of this.bits){
      const age=t-p.t
      if(age<0)continue
      const u=age/p.life,sec=age/1000
      const x=p.x+p.vx*sec,y=p.y+p.vy*sec+p.gravity*sec*sec*.5
      const size=p.size*(p.kind==='win'?1:1-u*.72)
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(p.angle+p.spin*sec)
      ctx.globalAlpha=Math.min(1,(1-u)*2)
      ctx.fillStyle=p.color
      if(p.dot && p.kind!=='win'){
        ctx.beginPath();ctx.arc(0,0,size*.53,0,Math.PI*2);ctx.fill()
      }else{
        if(p.kind==='win')ctx.scale(1,Math.cos(p.spin*sec))
        ctx.fillRect(-size,-size*.36,size*1.9,size*.72)
      }
      ctx.restore()
    }
    this.frame=this.bits.length?requestAnimationFrame(this.paint):0
  }
  clear() {
    cancelAnimationFrame(this.frame)
    this.bits=[];this.frame=0;this.shock=null
    this.ctx?.clearRect(0,0,this.canvas.width,this.canvas.height)
  }
}

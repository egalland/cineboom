import * as T from './vendor/three.module.min.js'

// Le modèle Blender comprend les torons de la mèche, la coque, les yeux,
// chaque dent, les cornes et les cinq signes du lettrage.
async function meshes() {
  const res=await fetch(new URL('./assets/models.bin',import.meta.url))
  if(!res.ok)throw new Error('Modèles 3D indisponibles')
  const buf=await res.arrayBuffer()
  const len=new DataView(buf).getUint32(0,true)
  const directory=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len)))
  const out={}
  for (const [name,[start,vCount,iCount]] of Object.entries(directory)) {
    const verts=new Int16Array(buf,start+4+len,vCount*6)
    const coords=new Float32Array(vCount*3),norms=new Float32Array(vCount*3)
    for(let i=0;i<vCount;i++)for(let k=0;k<3;k++){
      coords[i*3+k]=verts[i*6+k]/10000
      norms[i*3+k]=verts[i*6+3+k]/1000
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(new Uint16Array(buf,start+len+4+vCount*12,iCount),1))
    geo.setAttribute('position',new T.BufferAttribute(coords,3))
    geo.setAttribute('normal',new T.BufferAttribute(norms,3))
    if(name.startsWith('letter'))geo.center()
    out[name]=geo
  }
  return out
}
const ball=new T.SphereGeometry(1,36,26)
const faceted=new T.OctahedronGeometry(1,0)
const cone=new T.ConeGeometry(1,1,16)
const colors=[0x0dd7e0,0xff429a,0xffbf14,0xa0e710,0xae58fa,0xff5023,0xe8edff,0x2176ff]
const accent=[0x8c36dc,0xdf2770,0xff7610,0x70b514,0xe4a1ff,0x951224,0x147ff4,0x1f39b5]
const materials=new Map()
function paint(col,shine=28){
  const key=col+':'+shine
  if(!materials.has(key))materials.set(key,shine===0?new T.MeshBasicMaterial({color:col}):
    new T.MeshPhongMaterial({color:col,shininess:shine,specular:shine>40?0xaaaaaa:0x222222}))
  return materials.get(key)
}
function child(parent,obj,x=0,y=0,z=0){
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
function group(p,...xyz){return child(p,new T.Group(),...xyz)}
function part(parent,geo,mat,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){
  const m=child(parent,new T.Mesh(geo,mat),x,y,z)
  m.scale.set(sx,sy,sz)
  return m
}
function sphere(parent,mat,...rest){return part(parent,ball,mat,...rest)}
function shape(path){
  const s=new T.Shape()
  path(s)
  return new T.ShapeGeometry(s,14)
}
const mouth=shape(s=>{
  s.moveTo(-.45,.09)
  s.bezierCurveTo(-.51,.19,-.28,.01,0,.022)
  s.bezierCurveTo(.29,.01,.51,.19,.45,.09)
  s.bezierCurveTo(.39,-.35,.17,-.41,0,-.41)
  s.bezierCurveTo(-.2,-.41,-.39,-.32,-.45,.09)
})
const smile=shape(s=>{
  s.moveTo(-.38,.05);s.bezierCurveTo(-.3,-.17,.23,-.17,.38,.06)
  s.bezierCurveTo(.21,-.33,-.28,-.33,-.38,.05)
})
const gleam=shape(s=>{
  s.moveTo(0,1);s.quadraticCurveTo(.08,.08,1,0);s.quadraticCurveTo(.08,-.08,0,-1)
  s.quadraticCurveTo(-.08,-.08,-1,0);s.quadraticCurveTo(-.08,.08,0,1)
})

// Mèches triangulées en trois sections. Un appel de rendu pour l’ensemble du pelage.
function coatGeometry(count){
  let seed=78341
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const pos=[],nrm=[],uv=[],indices=[]
  const n=new T.Vector3(), right=new T.Vector3(),bend=new T.Vector3()
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,theta=2.39996323*i
    const radius=Math.sqrt(1-y*y)
    n.set(radius*Math.cos(theta),y,radius*Math.sin(theta))
    const {x,z}=n
    const a=rand()*6.28
    right.set(Math.cos(a),Math.sin(a),rand()-.5).cross(n).normalize()
    bend.set(.75*x+.34*Math.sin(10*y+8*x)+rand()*.45-.23,y>.66?.92:-.96+.30*Math.sin(7*x),.33*z)
    bend.addScaledVector(n,-n.dot(bend)*.90)
    const len=.054+.096*Math.pow(rand(),2)+.026*Math.sin(11*y-5*x)*Math.sin(8*z)
    const w=(.008+rand()*.017)*(count<16000?1.27:1)
    const shade=rand()
    for(const [t,side] of [[0,-1],[0,1],[.55,-.52],[.55,.52],[1,0]]){
      const offset=len*(t*.65+t*t*.36)
      const reach=.894+t*len
      pos.push(x*reach+right.x*side*w+bend.x*offset,y*reach+right.y*side*w+bend.y*offset,z*reach+right.z*side*w+bend.z*offset)
      nrm.push(x,y,z)
      uv.push(t,shade)
    }
    const j=i*5
    indices.push(j,j+1,j+2,j+2,j+1,j+3,j+2,j+3,j+4)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(nrm,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  return geo
}
const wave={value:0}
function coatMaterial(tint) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{uTime:wave,uColor:{value:new T.Color(tint)}},
    vertexShader:`
      uniform float uTime;
      uniform vec3 uColor;
      varying vec3 vColor;
      void main(){
        vec3 p=position;
        p.x+=.028*uv.x*uv.x*sin(p.y*8.+p.z*6.+uTime*4.);
        p.z+=.017*uv.x*sin(p.x*11.+uTime*3.);
        vec3 n=normalize(normalMatrix*normal);
        float key=clamp(dot(n,normalize(vec3(-.5,.9,.82))),0.,1.);
        float rim=pow(1.-abs(n.z),2.1);
        float volume=.41+.55*key+.14*n.y;
        vColor=uColor*volume*(.69+uv.y*.42+uv.x*.31)
          +vec3(.31,.18,.55)*rim*(.21+uv.y*.45+uv.x*.74)
          +vec3(.15,.16,.21)*max(0.,n.y)*uv.x*uv.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 vColor;
      void main(){
        gl_FragColor=vec4(vColor,1.);
        #include <colorspace_fragment>
      }`
  })
}
function plush(id,shapes,fur){
  const model=new T.Group()
  const shade=colors[id]
  const dark=new T.Color(shade).multiplyScalar(.52).getHex()
  sphere(model,paint(dark),0,0,0,.909)
  part(model,fur,coatMaterial(shade))
  const eyes=[]
  const one=id===2,three=id===7
  const offsets=one?[[0,.20,.43]]:three?[[-.445,.1,.25],[0,.3,.28],[.445,.1,.25]]:[[-.303,.177,.318],[.303,.177,.318]]
  for(const [x,y,size] of offsets){
    const base=group(model,x,y,Math.sqrt(.795-x*x-y*y)+.055)
    base.scale.setScalar(size)
    const lid=group(base)
    sphere(lid,paint(0x291537),0,.017,.007,1.019,1.08,.70)
    sphere(lid,paint(0xfffcf8,55),0,0,.089,1,1.045,.86)
    const pupil=group(lid,-x*.40,.01,.823)
    sphere(pupil,paint(0x402339),0,0,.025,.565,.601,.20)
    sphere(pupil,paint(0x100b1f,72),0,.02,.1,.508,.533,.16)
    sphere(pupil,paint(0xffffff,0),.145,.24,.258,.151)
    sphere(pupil,paint(0xffe6f9,0),-.27,-.11,.255,.059)
    const star=part(pupil,gleam,paint(0xfffbe0,0),.15,.22,.46)
    if(id===1)for(let a=0;a<3;a++){
      const side=Math.sign(x)
      const lash=sphere(lid,paint(0x210f29),(.77+a*.124)*side,.65-a*.197,.04,.32,.052,.09)
      lash.rotation.z=side*(.81-a*.18)
    }
    eyes.push({lid,pupil,star,x})
  }
  const headBits=[]
  for(const side of [-1,1]){
    if(id===0||id===6){
      const h=part(model,shapes.horn,paint(accent[id],48),.49*side,.69,.01,.84*side,.84,.84)
      headBits.push(h)
    }
    if(id===4){
      const h=group(model,side*.73,.57,.03)
      const path=Array.from({length:26},(_,j)=>{
        const t=j/25,a=t*Math.PI*1.68+2.6,r=.38-.25*t
        return new T.Vector3(side*r*Math.cos(a),-r*Math.sin(a),t*.42)
      })
      const spiral=new T.TubeGeometry(new T.CatmullRomCurve3(path),32,.129,11,false)
      part(h,spiral,paint(accent[id]))
      sphere(h,paint(accent[id]),...path.at(-1).toArray(),.133)
      headBits.push(h)
    }
    if(id===1||id===3){
      const ear=group(model,side*.604,.63,0)
      ear.rotation.z=-side*.64
      const geometry=new T.ConeGeometry(.336,id===1?.73:.62,18,2)
      part(ear,geometry,paint(shade),0,.065,0)
      part(ear,geometry,paint(id===1?0xff95bc:0x79a923),0,.057,.128,.64,.65,.67)
      headBits.push(ear)
    }
    const brow=sphere(model,paint(id===5?0x6a170f:dark),side*.36,three?.52:one?.68:.569,.748,.20,id===5?.079:.038,.055)
    brow.rotation.z=side*(id===5?.55:-.18)
    if(three)brow.visible=false
  }
  if(id===2||id===5||id===7)for(let j=-3;j<=3;j++){
    const tuft=part(model,cone,paint(id===2?0xff820e:shade),.077*j,.963-.02*j*j,.05,.106,.54-.018*j*j,.135)
    tuft.rotation.z=-.29*j+.15
    headBits.push(tuft)
  }
  const jaw=group(model,0,-.238,.968)
  if(id===6){
    sphere(jaw,paint(0x410a23),0,-.131,.013,.154,.191,.078)
    sphere(jaw,paint(0xff7595),0,-.216,.056,.084,.085,.047)
  }else if(id===5){
    part(jaw,smile,paint(0x380d17),0,-.022,.03,1.13)
    part(jaw,smile,paint(0xfff6d5),0,.004,.046,1.02)
  }else{
    part(jaw,mouth,paint(0x390e28),0,0,0)
    sphere(jaw,paint(0x790d2b),0,-.225,.015,.296,.170,.026)
    sphere(jaw,paint(0xff5078),id===3?.17:0,id===3?-.34:-.302,.069,.217,id===3?.214:.104,.036)
    for(const side of [-1,1]){
      const f=one||id===1?.079:.245
      sphere(jaw,paint(0xfff9df),side*f,.03,.035,.077,.075,.041)
      if(id===0||id===4)sphere(jaw,paint(0xfff6de),side*.257,-.255,.047,.061,.084,.06)
    }
  }
  return {model,eyes,headBits,jaw,id}
}
function makeBomb(shapes) {
  const model=new T.Group()
  const shell=new T.ShaderMaterial({
    uniforms:{heat:{value:0}},
    vertexShader:`
    varying vec3 vN;
    void main(){
      vN=normalize(normalMatrix*normal);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`
    varying vec3 vN;uniform float heat;
    void main(){
      vec3 n=normalize(vN);
      float rim=pow(1.-abs(n.z),2.);
      float l=max(0.,dot(n,normalize(vec3(-.44,.74,.62))));
      float spec=pow(l,65.)+.27*pow(l,20.);
      float glow=max(0.,dot(n,normalize(vec3(.78,.3,.43))));
      vec3 value=mix(vec3(.007,.003,.018),vec3(.195,.006,.02),heat)+
        vec3(.032,.015,.082)*l*l+vec3(1.,.75,1.)*spec+rim*vec3(.33,.085,.68)+
        vec3(.44,.07,.29)*pow(glow,12.)+pow(max(0.,-n.y),6.)*vec3(.19,.012,.3);
      gl_FragColor=vec4(value,1.);
      #include <colorspace_fragment>
    }`
  })
  part(model,shapes.shell,shell)
  part(model,shapes.crown,paint(0x653993,85))
  part(model,shapes.band,paint(0xffad31,68))
  const fuse=group(model,0,1.14,0)
  for(let i=0;i<3;i++)part(fuse,shapes['thread'+i],paint(i===1?0xffbe66:0xc46629))
  const wick=group(fuse,.72,.29,.06)
  const core=part(wick,faceted,paint(0xffef76,0),0,0,0,.117)
  const spark=part(wick,gleam,paint(0xffbb29,0),0,0,.11,.343)
  const spark2=part(wick,gleam,paint(0xfffee4,0),0,0,.129,.222)
  const flash=new T.PointLight(0xff8f0e,.83,2)
  wick.add(flash)
  const sparks=Array.from({length:14},(_,j)=>part(wick,faceted,paint([0xffae12,0xff6530,0xfffdcc][j%3],0)))
  const angry=new T.MeshBasicMaterial({color:0xfffce9})
  const pupils=[],brows=[]
  for(let i=0;i<2;i++){
    const side=i*2-1
    part(model,shapes['eye'+i],angry,0,0,0,side,1,1)
    brows.push(part(model,shapes['brow'+i],paint(0x110821),0,0,0,side,1,1))
    const pupil=group(model,.351*side,.141,.957)
    sphere(pupil,paint(0x160626),0,0,.005,.087,.113,.048)
    sphere(pupil,paint(0xfffeff,0),.026,.036,.055,.021)
    pupils.push(pupil)
  }
  const grin=group(model)
  part(grin,shapes.smile,paint(0x18091e))
  for(let j=0;j<7;j++)part(grin,shapes['tooth'+j],paint(0xfff6dd))
  function update(t,hot,progress){
    const glow=.5+.5*Math.sin(t*(hot?21:8))
    shell.uniforms.heat.value=hot?(.58+.42*glow):progress*.24
    angry.color.setHex(hot?0xffb123:0xfffdeb)
    brows[0].position.y=brows[1].position.y=-.049*progress-.023*glow
    for (let i=0;i<2;i++){
      const side=i*2-1
      const x=.35*side-.043+.018*Math.sin(t*5)
      pupils[i].position.set(x,.12+.013*Math.sin(t*4),Math.sqrt(1.043-x*x-.02))
    }
    const grow=.985+.025*(.5+.5*Math.sin(t*3))
    grin.scale.set(grow,grow,1.003)
    fuse.scale.setScalar(1-.48*progress)
    core.rotation.z=t*6
    spark.rotation.z=t*3
    spark2.rotation.z=-t*5
    flash.intensity=.57+.48*glow
    spark.scale.setScalar(.28+.14*glow)
    sparks.forEach((s,j)=>{
      const age=(t*(2+j%3*.45)+j*.372)%1
      const a=j*2.3999+t*.43,r=.09+age*(.48+j%4*.084)
      s.position.set(Math.sin(a)*r,Math.cos(a)*r+.48*age-.38*age*age,.09)
      s.rotation.z=-a
      s.scale.set(.041*(1-age),.104*(1-age),.045)
    })
  }
  return {model,update}
}
// Trois profondeurs de l’explosion. La boule de feu s’évase derrière les lettres,
// puis les morceaux de coque suivent une trajectoire balistique.
function makeBlast(){
  const model=new T.Group()
  const shape=new T.Shape()
  for(let i=0;i<32;i++){
    const a=2*Math.PI*i/32
    const radius=i%2?.61+.064*Math.sin(9*i):.89+.108*Math.cos(8*i)
    const x=Math.cos(a)*radius,y=Math.sin(a)*radius
    if(i===0)shape.moveTo(x,y)
    else shape.lineTo(x,y)
  }
  shape.closePath()
  const star=new T.ExtrudeGeometry(shape,{depth:.07,bevelEnabled:true,bevelSegments:2,steps:1,bevelThickness:.016,bevelSize:.014})
  const layers=[0x641040,0xf93017,0xff990b,0xffec59].map((c,i)=>part(model,star,paint(c,i===0?8:0),0,.017*i,-1.45+i*.17))
  const puffs=new T.InstancedMesh(new T.IcosahedronGeometry(1,2),new T.MeshPhongMaterial({shininess:3,flatShading:false}),34)
  puffs.frustumCulled=false
  model.add(puffs)
  const salt=new T.Object3D()
  const shine=[0xfffce0,0xfff19c,0xffc42b,0xff8421,0xfd3b21].map(c=>new T.Color(c))
  const soot=new T.Color(0x532c68)
  const color=new T.Color()
  const opt=Array.from({length:34},(_,i)=>({
    a:i*2.39996323,r:.62+.38*(.5+.5*Math.sin(i*17)),u:i%4*.021,
    v:.37+.14*(.5+.5*Math.sin(i*63)),bright:i%5
  }))
  const chips=Array.from({length:30},(_,i)=>part(model,faceted,paint([0xff511e,0xffcc34,0x2a154e,0xffe6ae,0x40185f][i%5])))
  model.visible=false
  function move(t,age,right){
    const scale=Math.min(1.025,right/3.08)
    model.scale.set(scale,1,1)
    const ease=Math.min(1,age/.41)
    const grow=1-(1-ease)**3
    for(const [i,l] of layers.entries()){
      const beat=1+.022*Math.sin(t*5+i*.55)
      const r=(1-.069*i)*beat*grow*(.92+.19*Math.sin(Math.PI*ease))
      l.scale.set(r*3.13,r*1.52,1)
      l.rotation.z=.074+.03*Math.sin(t*3+i)
    }
    const hot=age<1.46
    puffs.visible=hot
    for(let i=0;i<chips.length;i++){
      const piece=chips[i],p=opt[i],dt=Math.max(0,age-p.u)
      piece.visible=dt<1.1
      if(!piece.visible)continue
      const speed=(3.8+1.6*p.r)*dt
      const x=Math.cos(p.a)*speed,y=Math.sin(p.a)*speed*.44+1.7*dt-3.1*dt*dt
      piece.position.set(x,y,1.45+Math.sin(i*17)*speed*.42)
      const w=.048*p.r*(1-dt/1.1)
      piece.scale.set(w,w*(i%3===0?2.8:5.5),w*1.45)
      piece.rotation.set(dt*(6+p.v)*Math.sin(i*4),dt*7+i,p.a-Math.PI/2+dt*i*.37)
    }
    if(!hot)return
    for(let i=0;i<opt.length;i++){
      const p=opt[i],dt=Math.max(0,age-p.u*.85)
      const e=1-Math.exp(-4.4*dt)
      const x=Math.cos(p.a)*p.r*2.62*e
      const y=Math.sin(p.a)*p.r*e+.49*dt*dt
      salt.position.set(x,y,.23+.39*Math.cos(i*37)+.33*e)
      const v=p.v*Math.min(1,dt*9)*Math.max(0,1.1-(dt*.98)**1.4)
      salt.scale.set(v*(1+.47*p.r),v,v)
      salt.updateMatrix()
      puffs.setMatrixAt(i,salt.matrix)
      const mix=Math.max(0,Math.min(1,(dt-.245)*2.12))
      color.copy(shine[p.bright]).lerp(soot,mix)
      puffs.setColorAt(i,color)
    }
    puffs.instanceMatrix.needsUpdate=true
    puffs.instanceColor.needsUpdate=true
  }
  return {model,move}
}

function letters(shapes) {
  const model=new T.Group(),glyphs=[]
  for(let i=0;i<5;i++){
    const geo=shapes['letter'+i]
    const g=group(model,[-1.7,-.8,.12,1.15,1.97][i],0,0)
    part(g,geo,paint(0x381047),0,-.076,-.206,1.067,1.096,1.16)
    part(g,geo,paint(0xff4a2d),0,-.037,-.106,1.047,1.049,1.18)
    part(g,geo,paint(0xffae20),0,0,.019)
    part(g,geo,paint(0xffed61,48),0,0,.142,.993,.993,.47)
    glyphs.push(g)
  }
  model.visible=false
  return {model,glyphs}
}

export async function makeStage(box) {
  const canvas=document.createElement('canvas')
  const compact=matchMedia('(pointer:coarse)').matches
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if(!gl) return null
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,1.58,-1.58,.1,23)
  camera.position.z=7
  const shapes=await meshes()
  const coat=coatGeometry(compact?12500:19900)
  scene.add(new T.HemisphereLight(0xfff9ff,0xd1a0ff,1.52))
  child(scene,new T.DirectionalLight(0xfff2d6,2.06),-3,5,4)
  child(scene,new T.DirectionalLight(0xb886ff,2.21),3,3,-2)
  const bomb=makeBomb(shapes),word=letters(shapes),blast=makeBlast()
  scene.add(bomb.model,word.model,blast.model)
  const heads=new Map()
  let current=null, previous=null, start=0, taunt=-9999, frame=0, show=false
  let info={},kind='live',w=0,h=0,prevTime=0,slow=0,ratio=Math.min(devicePixelRatio,compact?1.58:1.75)
  const size=()=>{
    if(!box.offsetWidth||!box.offsetHeight)return
    w=box.offsetWidth;h=box.offsetHeight
    camera.right=1.58*w/h
    camera.left=-camera.right
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h,false)
  }
  const observer=new ResizeObserver(()=>{size();if(show&&!frame)paintFrame(performance.now())})
  observer.observe(box)
  function head(id) {
    if(!heads.has(id)){
      const p=plush(id,shapes,coat)
      p.model.visible=false
      scene.add(p.model)
      heads.set(id,p)
    }
    return heads.get(id)
  }
  function paintFrame(now){
    frame=0
    if(!show||!current||document.hidden||!box.isConnected)return
    if(!w||!h)size()
    if(!w||!h)return
    if(prevTime&&now-prevTime>40&&now-prevTime<150){
      if(++slow>22&&ratio>.81){ratio=Math.max(.8,ratio-.25);size();slow=0}
    }else slow=Math.max(0,slow-.4)
    prevTime=now
    const t=info.reduced?1:now*.001
    const age=info.reduced?3:(now-start)/1000
    const enter=Math.max(0,1-age/.54)
    const b=Math.max(0,Math.min(1,age/.56))
    const flight=kind==='pass'?Math.sin(b*Math.PI):0
    const bounce=Math.sin(Math.min(b,1)*2*Math.PI)*enter
    const pressure=info.duration?Math.max(0,Math.min(1,1-(info.deadline-now)/info.duration)):0
    const urgent=pressure>.78, hot=urgent||kind==='boom'
    const n=current.model
    const smirk=info.reduced?0:Math.max(0,1-(now-taunt)/530)
    const chuckle=smirk*Math.sin((now-taunt)*.046)
    const dying=kind==='boom', golden=kind==='bonus'||kind==='winner'
    const hasBomb=!dying&&!golden
    const center=hasBomb?-.46:0
    wave.value=t
    const bob=Math.sin(t*(urgent?6.6:3)+current.id)
    const swell=1+bob*.028
    const shock=dying?Math.max(0,1-age*2):0
    const coming=kind==='pass'?enter**3*(camera.right+2)-.13*Math.sin(b*Math.PI):0
    n.position.set(center+coming+(hot?.022*Math.sin(t*18):0),-.1+.048*bob+.04*flight+.14*shock,0)
    n.rotation.set(-.028+.042*Math.sin(2*t),.084*Math.sin(1.83*t)+(hasBomb?.066:0)+coming*.18,-.051*bob-.06+coming*.16+(dying?-.25:0))
    n.scale.set(1/swell,swell,1).multiplyScalar((kind==='enter'?1-.56*enter**3:1)*(dying?.79:1))
    if(golden)n.position.y+=Math.abs(Math.sin(t*4))*.2
    const blink=Math.pow(Math.max(0,Math.cos(2.23*t+current.id*1.67)),185)
    current.eyes.forEach(({lid,pupil,star,x})=>{
      const look=Math.sin(t*2.1)*.067+Math.sin(t*3.23)*.043
      lid.scale.y=1-.93*blink
      pupil.position.x=look+.095-x*.39
      pupil.position.y=.045*Math.sin(t*2.38)-.046-.065*pressure
      star.scale.setScalar(age<.82?Math.pow(Math.max(0,Math.sin((age-.175)*Math.PI*1.7)),3)*1.32:.001)
      star.rotation.z=age*3.2
    })
    current.headBits.forEach((bit,j)=>bit.rotation.x=.1*Math.sin(t*4+.77*j)-bounce*.5)
    current.jaw.scale.y=(hot?.63:.94)+.088*Math.sin(t*5)+.07*flight+.09*chuckle
    if(previous){
      const offset=age/.41
      previous.model.visible=offset<1
      previous.model.position.x=-.46-(camera.right+2)*offset*offset
      previous.model.position.y=-.1+.25*Math.sin(offset*Math.PI)
      previous.model.rotation.z=offset*.74
      if(offset>=1)previous=null
    }
    bomb.model.visible=hasBomb
    if(hasBomb){
      bomb.model.position.set(.995+.044*Math.sin(t*2.4)-.96*Math.sin(b*2*Math.PI)*flight,-.326+.041*Math.sin(3*t-.5)+.70*flight+.114*Math.abs(chuckle),1.36)
      bomb.model.rotation.set(-.038,-.18+.16*Math.sin(t*1.9)+.68*flight,-.19+.078*Math.sin(t*3)+.19*chuckle+(hot?.056*Math.sin(33*t):0)+b*Math.PI*2)
      const beat=hot?Math.pow(Math.max(0,Math.cos(t*18)),6)*.055:0
      bomb.model.scale.setScalar(.632+.09*flight+.047*smirk+beat+.023*Math.sin(t*4))
      bomb.update(t,hot,pressure)
    }
    blast.model.visible=dying
    if(dying)blast.move(t,age,camera.right)
    word.model.visible=dying
    if(dying){
      n.visible=age<.17
      word.model.position.set(0,.04*Math.sin(t*4),2.6)
      word.model.rotation.set(.02+Math.sin(t*3)*.07,Math.sin(t*2)*.1,.135)
      word.model.scale.setScalar(Math.min(1.23,camera.right*.38))
      word.glyphs.forEach((g,i)=>{
        const u=Math.max(0,Math.min(1,(age-i*.04)/.48))
        const s=1+2.7*(u-1)**3+1.7*(u-1)**2
        g.scale.setScalar(Math.max(.001,s))
        g.rotation.x=(1-u)**2*3.6
        g.rotation.y=(1-u)*1.5+Math.sin(t*3+i)*.07
        g.position.y=.084*Math.sin(t*6+i)+Math.abs(i-2)*.03
      })
    }
    renderer.render(scene,camera)
    if(!info.reduced&&!info.frozen)frame=requestAnimationFrame(paintFrame)
  }
  function draw(skin,phase,data){
    show=true;kind=phase;info=data
    const next=head(skin)
    if(current!==next||previous)for(const h of heads.values())h.model.visible=false
    previous=current!==next&&phase==='pass'?current:null
    current=next
    current.model.visible=true
    start=performance.now()
    box.replaceChildren(canvas)
    size()
    cancelAnimationFrame(frame)
    paintFrame(start)
  }
  function stop(){
    show=false;cancelAnimationFrame(frame);frame=0
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelAnimationFrame(frame);frame=0}
    else if(show&&!frame)paintFrame(performance.now())
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    stop()
    box.dispatchEvent(new Event('scene-fallback'))
  })
  return {draw,stop,tease(){taunt=performance.now()},update(data){
    info=data
    if(info.frozen||info.reduced){cancelAnimationFrame(frame);frame=0}
    if(show&&!frame)paintFrame(performance.now())
  }}
}

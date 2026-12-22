// Le même moteur tourne dans le Worker et sur l’appareil en mode local.
// Aucune heure, réponse acceptée ou attribution de vie ne vient d’un client distant.
export const intermission=4000
export const categories=['film','director','actor','duo']
export const tempos={rapide:[20000,32000],normal:[35000,55000],long:[60000,90000]}
export const defaultOptions={mode:'film',level:'easy',tempo:'normal',lives:2}
export function normalize(value){
  return String(value).toLowerCase().replaceAll('œ','oe').replaceAll('æ','ae').replaceAll('ß','ss')
    .normalize('NFKD').replace(/\p{M}/gu,'').replace(/&/g,' et ').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
const pack=s=>s.replaceAll(' ','')
function titleForms(s){
  const n=normalize(s)
  const roman={ii:2,iii:3,iv:4,v:5,vi:6,vii:7,viii:8,ix:9,x:10}
  const numbers=n.replace(/\b(viii|vii|iii|iv|ii|vi|ix|v|x)\b/g,r=>roman[r])
  const forms=new Set()
  for(const name of [n,numbers]){
    const clean=name.replace(/^(le|la|les|l|un|une|des|du|the|an|a) /,'')
    for(const text of [name,clean]){
      forms.add(pack(text))
      forms.add(pack(text.replace(/\bet\b/g,'and')))
      forms.add(pack(text.replace(/\band\b/g,'et')))
    }
  }
  return forms
}
function personForms(s){
  const n=normalize(s), bits=n.split(' ')
  const out=[pack(n)]
  const bare=n.replace(/ (jr|sr|ii|iii)$/,'')
  if(bare!==n)out.push(pack(bare))
  const last=bare.split(' ').pop()
  if((last.length>=3||last==='sy')&&!/^\d+$/.test(last))out.push(last)
  if(bits.length>1){
    out.push(pack(bits.slice(1).join(' ')))
    out.push(pack(bits.slice(1).join(' ')+bits[0]))
    out.push(pack(bare.replace(/\b[a-z] /g,'')))
  }
  return out
}
function closeSpelling(a,b) {
  const max=Math.min(a.length,b.length)>=13?2:1
  if(Math.abs(a.length-b.length)>max||Math.min(a.length,b.length)<6||a.replace(/\D/g,'')!==b.replace(/\D/g,''))return false
  let row=Array.from({length:b.length+1},(_,i)=>i),prev=null
  for(let i=1;i<=a.length;i++){
    const next=[i]
    let low=i
    for(let j=1;j<=b.length;j++){
      const cost=a[i-1]===b[j-1]?0:1
      let v=Math.min(next[j-1]+1,row[j]+1,row[j-1]+cost)
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,prev[j-2]+1)
      next.push(v)
      low=Math.min(v,low)
    }
    if(low>max)return false
    prev=row
    row=next
  }
  return row.at(-1)<=max
}
export function catalog(source){
  const {labels,sets}=source
  const byId=new Map(),lookup=new Map()
  // Un même artiste peut être proposé pour son jeu ou sa réalisation.
  // Les codes historiques restent utilisables par les salles déjà ouvertes.
  const keyOf=(type,id)=>type==='director'?'director:'+id:id
  for(const [type,rows] of Object.entries(sets)){
    for(const [id,easy,year,main,extra,people=[]] of rows){
      const key=keyOf(type,id)
      byId.set(key,{type,id,key,easy,year,main,extra,people,required:new Set(main)})
    }
  }
  const short=id=>({id,label:labels[id][0]})
  function index(q) {
    if(lookup.has(q.key))return lookup.get(q.key)
    const keys=new Map()
    const ambiguous=new Set(),priority=new Map()
    for(const id of [...q.main,...q.extra]){
      for(const value of labels[id]){
        const forms=q.type==='actor'?personForms(value):titleForms(value)
        const full=pack(normalize(value))
        for(const key of forms){
          if(!key||(key.length<2&&q.type==='actor'))continue
          // Le titre complet prime sur les raccourcis et les articles omis.
          const rank=(value===labels[id][0]&&key===full?4:0)
            +(q.required.has(id)?2:0)+(key===full?1:0)
          if(!priority.has(key)||priority.get(key)<rank){
            priority.set(key,rank)
            keys.set(key,id)
            ambiguous.delete(key)
          }else if(priority.get(key)===rank&&keys.get(key)!==id)ambiguous.add(key)
        }
      }
    }
    if(lookup.size>48)lookup.clear()
    const data={keys,ambiguous}
    lookup.set(q.key,data)
    return data
  }
  function check(q,text){
    const value=pack(normalize(text))
    if(!value||(q.type==='actor'&&value.length<2)||value.length>112)return {error:'Saisis une réponse plus précise.'}
    const {keys,ambiguous}=index(q)
    if(ambiguous.has(value))return {error:q.type==='actor'?'Précise le prénom.':'Précise le titre du film.'}
    let id=keys.get(value)
    if(!id&&value.length>=6){
      for(const [key,candidate] of keys){
        if(!ambiguous.has(key)&&closeSpelling(value,key)){
          if(id&&id!==candidate)return {error:'Plusieurs réponses possibles. Précise ton choix.'}
          id=candidate
        }
      }
    }
    if(!id)return {error:'Réponse non reconnue. Réessaie !'}
    return {...short(id),main:q.required.has(id)}
  }
  return {sets,byId,keyOf,short,check}
}

export class GameError extends Error {
  constructor(msg,status=400){super(msg);this.status=status}
}
function requireGame(test,msg,status){if(!test)throw new GameError(msg,status)}
function settings(values){
  const {mode,level,lives,tempo}=values||{}
  requireGame([...categories,'mix'].includes(mode)&&['easy','all'].includes(level)&&[1,2,3].includes(lives)&&Object.hasOwn(tempos,tempo),'Réglages invalides.')
  return {mode,level,lives,tempo}
}
function cleanName(s){
  return typeof s==='string'?s.normalize('NFC').replace(/[\p{C}<>]/gu,'').trim().replace(/\s+/gu,' ').slice(0,16):''
}
export function createGame(options){
  return {settings:settings(options),players:[],phase:'lobby',host:0,round:0,turn:0,order:[],history:[],serial:0}
}
export function enter(state,profile){
  requireGame(state.phase==='lobby','Partie déjà lancée. Attends la prochaine partie.',409)
  const players=state.players
  requireGame(players.length<8,'Cette salle est complète.',409)
  const name=cleanName(profile?.name)
  requireGame(name,'Choisis un pseudo.')
  requireGame(!players.some(p=>p.name.toLowerCase()===name.toLowerCase()),'Ce pseudo est déjà utilisé dans la salle.',409)
  let skin=profile.skin
  if(!Number.isInteger(skin)||skin<0||skin>7||players.some(p=>p.skin===skin)){
    skin=Array.from({length:8},(_,i)=>i).find(i=>!players.some(p=>p.skin===i))
  }
  const p={id:++state.serial,name,skin,hp:0,points:0,bonus:0,left:false}
  players.push(p)
  if(!state.host)state.host=p.id
  return p.id
}
function choose(s,bank,rng){
  let mode=s.settings.mode
  const previous=bank.byId.get(s.qid)
  if(mode==='mix'){
    if(!Array.isArray(s.pending)||!s.pending.length)s.pending=[...categories]
    const other=s.pending.filter(type=>type!==previous?.type)
    const pool=other.length?other:s.pending
    mode=pool[Math.floor(rng()*pool.length)]
    s.pending=s.pending.filter(type=>type!==mode)
  }
  const choices=bank.sets[mode].filter(x=>s.settings.level==='all'||x[1]).map(x=>bank.keyOf(mode,x[0]))
  const history=new Set(s.history)
  let fresh=choices.filter(key=>!history.has(key))
  if(!fresh.length){
    s.history=s.history.filter(key=>bank.byId.get(key)?.type!==mode)
    fresh=choices
  }
  const changed=fresh.filter(key=>bank.byId.get(key).id!==previous?.id)
  const pool=changed.length?changed:fresh
  const key=pool[Math.floor(rng()*pool.length)]
  s.history.push(key)
  return key
}
function next(s,id){
  const i=s.players.findIndex(p=>p.id===id)
  for(let j=1;j<=s.players.length;j++){
    const p=s.players[(i+j)%s.players.length]
    if(p.hp>0&&!p.left)return p.id
  }
  return 0
}
function round(s,bank,now,rng,first=false){
  // Conserver les identifiants suffit pour relire les manches après le podium.
  if(first)s.rounds=[]
  else (s.rounds??=[]).push({round:s.round,qid:s.qid,answers:s.answers})
  const [min,max]=tempos[s.settings.tempo]
  const qid=choose(s,bank,rng)
  s.qid=qid
  s.round++
  s.turn++
  s.phase='play'
  s.event=null
  s.answers=[]
  s.starts=now+(first?3000:650)
  s.deadline=s.starts+Math.floor(min+rng()*(max-min+1))
  s.pausedAt=0
  s.active=first?s.players[Math.floor(rng()*s.players.length)].id:next(s,s.active)
}
function finish(s,kind,p,now){
  if(kind==='boom'){
    p.hp--
    if(!p.hp)s.order.unshift(p.id)
  }
  if(kind==='bonus'){p.hp++;p.bonus++}
  s.event={kind,who:p.id,at:now}
  s.phase='result'
  s.pausedAt=0
  s.turn++
  const alive=s.players.filter(u=>u.hp>0&&!u.left)
  s.winner=alive.length===1?alive[0].id:null
}
export function advance(s,now,bank,rng=Math.random){
  if(s.phase==='result'&&!s.winner&&now>=s.event.at+intermission){
    round(s,bank,now,rng)
    return true
  }
  if(s.phase!=='play'||s.pausedAt||now<s.deadline)return false
  finish(s,'boom',s.players.find(p=>p.id===s.active),now)
  return true
}
function leave(s,p,now){
  if(s.phase==='lobby')s.players=s.players.filter(u=>u!==p)
  // Le classement est figé au coup de sifflet. Un départ après la victoire
  // transfère la salle sans effacer le podium des joueurs restants.
  else if(s.phase==='result'&&s.winner)p.left=true
  else {
    p.left=true
    if(p.hp>0){p.hp=0;s.order.unshift(p.id)}
    const alive=s.players.filter(u=>!u.left&&u.hp)
    if(alive.length<=1){
      s.winner=alive[0]?.id||null
      s.phase='result'
      s.event={kind:'leave',who:p.id,at:now}
      s.pausedAt=0
      s.turn++
    } else if(s.active===p.id&&s.phase==='play'){
      s.active=next(s,p.id)
      s.turn++
    }
  }
  if(s.host===p.id)s.host=s.players.find(u=>!u.left)?.id||0
}

// Toute modification du jeu passe ici. Un mauvais essai ne fait aucune écriture.
export function command(s,bank,id,input,now,rng=Math.random,local=false){
  const me=s.players.find(p=>p.id===id&&!p.left)
  requireGame(me,'Tu ne fais plus partie de cette salle.',403)
  const host=me.id===s.host
  switch(input.action){
    case 'leave':
      leave(s,me,now)
      break
    case 'kick':{
      const target=s.players.find(p=>p.id===input.member&&!p.left)
      requireGame(host&&target&&target!==me&&s.phase==='lobby','Action indisponible.',403)
      leave(s,target,now)
      break
    }
    case 'options':
      requireGame(host&&s.phase==='lobby','Seul le créateur peut modifier les réglages.',403)
      s.settings=settings(input.options)
      break
    case 'start':
      requireGame(host&&s.phase==='lobby','Seul le créateur peut lancer la partie.',403)
      requireGame(s.players.length>=2,'Il faut au moins deux joueurs.')
      for(const p of s.players){p.hp=s.settings.lives;p.points=0;p.bonus=0}
      s.order=[]
      s.round=0
      s.winner=null
      s.pending=null
      round(s,bank,now,rng,true)
      break
    case 'answer':{
      requireGame(s.phase==='play'&&!s.pausedAt&&now>=s.starts&&input.turn===s.turn,'Ce tour est terminé.',409)
      requireGame(now<s.deadline,'La bombe a explosé.',409)
      requireGame(s.active===id,'Ce n’est pas ton tour.',403)
      requireGame(typeof input.text==='string'&&input.text.length<=115,'Réponse invalide.')
      const q=bank.byId.get(s.qid)
      const guess=bank.check(q,input.text)
      requireGame(!guess.error,guess.error)
      const duplicate=s.answers.find(a=>a.id===guess.id)
      requireGame(!duplicate,'Déjà trouvé par '+s.players.find(p=>p.id===duplicate?.who)?.name+' !')
      s.answers.push({id:guess.id,who:id,main:guess.main})
      me.points++
      // Recalcul aussi pour une salle ouverte avant l’extension des filmographies.
      if(guess.main&&s.answers.length>=q.main.length&&s.answers.filter(a=>q.required.has(a.id)).length===q.main.length){
        finish(s,'bonus',me,now)
      } else {
        s.active=next(s,id)
        s.turn++
      }
      break
    }
    case 'lobby':
      requireGame(host&&s.phase!=='lobby','Seul le créateur peut réunir la salle.',403)
      s.players=s.players.filter(p=>!p.left)
      s.phase='lobby'
      s.rounds=[]
      s.winner=null;s.event=null;s.answers=[];s.order=[];s.pausedAt=0
      s.turn++
      break
    case 'pause':
      requireGame(local&&s.phase==='play'&&!s.pausedAt,'Pause indisponible.',403)
      s.pausedAt=now
      break
    case 'resume':
      requireGame(local&&s.phase==='play'&&s.pausedAt,'Reprise indisponible.',403)
      s.starts+=now-s.pausedAt
      s.deadline+=now-s.pausedAt
      s.pausedAt=0
      break
    default:throw new GameError('Action inconnue.')
  }
}
function describeRound(s,bank,reveal){
  const q=bank.byId.get(s.qid)
  const found=new Set(s.answers.map(a=>a.id))
  const answers=s.answers.map(a=>({...a,label:bank.short(a.id).label,main:q.required.has(a.id),
    ...(q.type==='actor'&&q.people.includes(a.id)?{director:true}:{})}))
  const remaining=q.main.filter(id=>!found.has(id))
  const question={...bank.short(q.id),type:q.type,year:q.year}
  if(q.type==='duo')question.pair=q.people.map(bank.short)
  const data={round:s.round,question,total:q.main.length,left:remaining.length,answers}
  if(reveal)data.missed=remaining.map(bank.short)
  return data
}
export function project(s,bank,me,now){
  const state={players:s.players,host:s.host,settings:s.settings,phase:s.phase,me,now,turn:s.turn}
  if(s.phase==='lobby')return state
  const ended=s.phase==='result'
  Object.assign(state,{active:s.active,starts:s.starts,deadline:s.deadline,pausedAt:s.pausedAt},
    describeRound(s,bank,ended))
  if(ended){
    Object.assign(state,{event:s.event,winner:s.winner,order:s.order,resumeAt:s.event.at+intermission})
    if(s.winner)state.rounds=(s.rounds||[]).map(r=>describeRound(r,bank,true))
  }
  return state
}

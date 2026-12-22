// Le même moteur tourne dans le Worker et sur l’appareil en mode local.
// Aucune heure, réponse acceptée ou attribution de vie ne vient d’un client distant.
export const tempos={rapide:[20000,32000],normal:[35000,55000],long:[60000,90000]}
export const defaultOptions={mode:'film',level:'easy',tempo:'normal',lives:2}
export function normalize(value){
  return String(value).toLowerCase().replaceAll('œ','oe').replaceAll('æ','ae').replaceAll('ß','ss')
    .normalize('NFKD').replace(/\p{M}/gu,'').replace(/&/g,' et ').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
const pack=s=>s.replaceAll(' ','')
function titleForms(s){
  const n=normalize(s)
  const clean=n.replace(/^(le|la|les|l|un|une|des|du|the|an|a) /,'')
  const numbers=n.replace(/\b(iii|iv|ii|vi|vii|viii|ix)\b/g,r=>({ii:2,iii:3,iv:4,vi:6,vii:7,viii:8,ix:9})[r])
  return [n,clean,numbers,n.replace(/\bet\b/g,'and'),n.replace(/\band\b/g,'et')].map(pack)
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
  for(const [type,rows] of Object.entries(sets)){
    for(const [id,easy,year,main,extra] of rows){
      byId.set(id,{type,id,easy,year,main,extra})
    }
  }
  const short=id=>({id,label:labels[id][0]})
  function index(q) {
    if(lookup.has(q.id))return lookup.get(q.id)
    const keys=new Map()
    const ambiguous=new Set()
    for(const id of [...q.main,...q.extra]){
      for(const value of labels[id]){
        const forms=q.type==='actor'?personForms(value):titleForms(value)
        for(const key of forms){
          if(!key||key.length<2)continue
          const old=keys.get(key)
          if(old&&old!==id){
            // Le nom d’une tête d’affiche prime sur un homonyme hors liste.
            if(q.main.includes(old)&&!q.main.includes(id))continue
            ambiguous.add(key)
          }else keys.set(key,id)
        }
      }
    }
    if(lookup.size>48)lookup.clear()
    const data={keys,ambiguous}
    lookup.set(q.id,data)
    return data
  }
  function check(q,text){
    const value=pack(normalize(text))
    if(value.length<2||value.length>112)return {error:'Saisis une réponse plus précise.'}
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
    return {...short(id),main:q.main.includes(id)}
  }
  return {sets,byId,short,check}
}

export class GameError extends Error {
  constructor(msg,status=400){super(msg);this.status=status}
}
function requireGame(test,msg,status){if(!test)throw new GameError(msg,status)}
function settings(values){
  const {mode,level,lives,tempo}=values||{}
  requireGame(['film','actor','mix'].includes(mode)&&['easy','all'].includes(level)&&[1,2,3].includes(lives)&&Object.hasOwn(tempos,tempo),'Réglages invalides.')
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
  if(mode==='mix'){
    if(s.pending){mode=s.pending;s.pending=null}
    else {mode=rng()<.5?'film':'actor';s.pending=mode==='actor'?'film':'actor'}
  }
  const choices=bank.sets[mode].filter(x=>s.settings.level==='all'||x[1])
  let fresh=choices.filter(x=>!s.history.includes(x[0]))
  if(!fresh.length){
    s.history=s.history.filter(id=>bank.byId.get(id)?.type!==mode)
    fresh=choices.filter(x=>x[0]!==s.qid)
  }
  const id=fresh[Math.floor(rng()*fresh.length)][0]
  s.history.push(id)
  return id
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
  const [min,max]=tempos[s.settings.tempo]
  const qid=choose(s,bank,rng)
  s.qid=qid
  s.round++
  s.turn++
  s.phase='play'
  s.event=null
  s.answers=[]
  s.starts=now+(first?3000:2400)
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
export function advance(s,now){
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
      if(guess.main&&s.answers.filter(a=>a.main).length===q.main.length){
        finish(s,'bonus',me,now)
      } else {
        s.active=next(s,id)
        s.turn++
      }
      break
    }
    case 'next':
      requireGame(s.phase==='result'&&!s.winner&&input.turn===s.turn,'La manche a changé.',409)
      requireGame(local||host||now-s.event.at>=5000,'La prochaine manche sera disponible dans un instant.',409)
      round(s,bank,now,rng)
      break
    case 'lobby':
      requireGame(host&&s.phase!=='lobby','Seul le créateur peut réunir la salle.',403)
      s.players=s.players.filter(p=>!p.left)
      s.phase='lobby'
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
export function project(s,bank,me,now){
  const state={players:s.players,host:s.host,settings:s.settings,phase:s.phase,me,now,turn:s.turn}
  if(s.phase==='lobby')return state
  const q=bank.byId.get(s.qid)
  const answers=s.answers.map(a=>({...a,label:bank.short(a.id).label}))
  const remaining=q.main.filter(id=>!answers.some(a=>a.id===id))
  Object.assign(state,{active:s.active,round:s.round,starts:s.starts,deadline:s.deadline,
    pausedAt:s.pausedAt,question:{...bank.short(q.id),type:q.type,year:q.year},
    total:q.main.length,left:remaining.length,answers})
  if(s.phase==='result')Object.assign(state,{event:s.event,winner:s.winner,order:s.order,missed:remaining.map(bank.short)})
  return state
}

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {advance, catalog, categories, command, createGame, defaultOptions, enter, intermission, normalize, project, tempos} from '../client/engine.js'
import {portraits,covers} from '../client/images.js'
import {endpoint,online,storage} from '../worker/api.js'
import {Online} from '../client/rooms.js'

const data=JSON.parse(readFileSync(new URL('../data/bank.json',import.meta.url)))
const bank=catalog(data)
const nameOf=id=>bank.short(id).label
const label=s=>normalize(s).replaceAll(' ','')
const profile=(i=0)=>({name:['Léo','Maya','Zélie','Sami','Hugo','Angèle','Max','Léa','Dino'][i],skin:i})
function init(mode='actor',lives=2,count=2){
  const s=createGame({...defaultOptions,mode,lives})
  for(let i=0;i<count;i++)enter(s,profile(i))
  command(s,bank,s.host,{action:'start'},15000,()=>0)
  return s
}
const guess=(s,text,who=s.active,t=s.starts+2)=>command(s,bank,who,{action:'answer',turn:s.turn,text},t)
function nextRound(s){
  const at=s.event.at+intermission
  assert.equal(advance(s,at-1,bank),false)
  assert.equal(advance(s,at,bank,()=>0),true)
  assert.equal(advance(s,at,bank),false)
}
test('Toutes les réponses principales et secondaires sont saisissables sans ambiguïté',()=>{
  let total=0
  for(const [id,q] of bank.byId){
    assert.ok(nameOf(q.id))
    assert.ok(q.main.length>=(q.type==='actor'?2:5))
    if(q.type==='actor')assert.ok(q.main.length<=6)
    else assert.equal(q.extra.length,0)
    assert.equal(new Set([...q.main,...q.extra]).size,q.main.length+q.extra.length)
    for(const answer of [...q.main,...q.extra]){
      const hit=bank.check(q,nameOf(answer))
      assert.equal(hit.id,answer,nameOf(q.id)+' → '+nameOf(answer))
      assert.equal(hit.main,q.main.includes(answer))
      total++
    }
  }
  assert.equal(bank.byId.size,Object.values(data.sets).reduce((n,rows)=>n+rows.length,0))
  assert.ok(total>30000)
})
test('Les affiches sont attribuées, les crédits référencent des fichiers sur Wikimedia Commons',()=>{
  for(const [id] of data.sets.actor)assert.ok(Number.isInteger(covers[id])&&covers[id]>=0&&covers[id]<48)
  for(const [path,by,license,url] of Object.values(portraits)){
    assert.match(path,/^wikipedia\/commons\//)
    assert.ok(!url||url.startsWith('https://'))
    assert.ok(license)
    if(!['CC0','Public domain'].includes(license))assert.ok(by)
  }
})
test('Titres alternatifs, casse, accents, prénoms, fautes simples et suites',()=>{
  const question=s=>[...bank.byId.values()].find(q=>label(nameOf(q.id))===label(s))
  const check=(q,text)=>bank.check(question(q),text)
  assert.equal(check('Titanic','dicaprio').label,'Leonardo DiCaprio')
  assert.equal(check('Titanic','Di Caprio leonardo').label,'Leonardo DiCaprio')
  assert.equal(check('Titanic','Kate Winselt').label,'Kate Winslet')
  assert.equal(check('Intouchables','sy').label,'Omar Sy')
  assert.equal(check('Omar Sy','INTOUCHABLÉS').label,'Intouchables')
  assert.equal(check('Omar Sy','the intouchables').label,'Intouchables')
  assert.equal(check('Louis de Funès','grande vadrouille').label,'La Grande Vadrouille')
  assert.notEqual(check('Michael J. Fox','Retour vers le futur 2').id,check('Michael J. Fox','Retour vers le futur').id)
  assert.ok(check('Michael J. Fox','Retour vers le futur 9').error)
  assert.ok(check('Romain Duris','xxx').error)
  assert.ok(check('Titanic','').error)
  assert.notEqual(check('Courteney Cox','Scream 5').id,check('Courteney Cox','Scream').id)
})
test('Une seule mèche et une seule question y compris après un rôle secondaire et un doublon',()=>{
  const s=init(),q=bank.byId.get(s.qid)
  const {starts,deadline,qid,turn}=s
  assert.ok(q.extra.length)
  assert.throws(()=>guess(s,nameOf(q.main[0]),2),/pas ton tour/)
  assert.throws(()=>guess(s,nameOf(q.main[0]),1,starts-1),/terminé/)
  assert.throws(()=>guess(s,'Rien du tout'),/reconnue/)
  assert.equal(s.turn,turn)
  guess(s,nameOf(q.extra[0]))
  assert.equal(s.active,2)
  assert.equal(project(s,bank,1,starts+3).left,q.main.length)
  assert.throws(()=>guess(s,nameOf(q.extra[0]).toUpperCase()),/Déjà trouvé/)
  assert.throws(()=>command(s,bank,2,{action:'answer',turn,text:nameOf(q.main[0])},starts+222),/terminé/)
  assert.equal(s.turn,turn+1)
  assert.equal(s.answers.length,1)
  assert.equal(s.deadline,deadline)
  assert.equal(s.starts,starts)
  assert.equal(s.qid,qid)
  assert.equal(s.active,2)
})
test('La dernière réponse principale donne une vie au bon joueur, même au-delà de trois vies',()=>{
  for(const mode of categories){
    const s=init(mode,3,3),q=bank.byId.get(s.qid)
    const {deadline}=s
    let last
    for(const id of q.main){
      assert.equal(s.phase,'play')
      assert.equal(s.qid,q.key)
      assert.equal(s.deadline,deadline)
      last=s.active
      guess(s,nameOf(id))
    }
    assert.equal(s.players[last-1].hp,4)
    assert.equal(s.players[last-1].bonus,1)
    assert.equal(s.event.who,last)
    assert.equal(s.event.kind,'bonus')
    assert.equal(project(s,bank,last,deadline).missed.length,0)
    assert.equal(advance(s,s.event.at+1,bank),false)
    nextRound(s)
    assert.equal(s.active,last%3+1)
    assert.equal(s.round,2)
    assert.notEqual(s.qid,q.key)
    assert.equal(s.answers.length,0)
  }
})
test('Explosion exacte, aucune double pénalité, élimination, podium et nouvelle partie',()=>{
  const s=init('film',1,3)
  const q=bank.byId.get(s.qid)
  guess(s,nameOf(q.main[0]),1,s.deadline-1)
  assert.throws(()=>guess(s,nameOf(q.main[1]),2,s.deadline),/explosé/)
  assert.equal(advance(s,s.deadline-1),false)
  assert.equal(advance(s,s.deadline),true)
  assert.equal(advance(s,s.deadline+999),false)
  assert.equal(s.players[1].hp,0)
  assert.equal(s.event.who,2)
  assert.equal(s.winner,null)
  assert.equal(project(s,bank,1,s.deadline).missed.length,q.main.length-1)
  nextRound(s)
  assert.equal(s.active,3)
  advance(s,s.deadline)
  assert.equal(s.winner,1)
  assert.deepEqual(s.order,[3,2])
  assert.equal(advance(s,s.event.at+intermission+6000,bank),false)
  command(s,bank,1,{action:'lobby'},s.deadline+200)
  command(s,bank,1,{action:'start'},s.deadline+400)
  assert.ok(s.players.every(p=>p.hp===1&&p.points===0))
  assert.equal(s.round,1)
})
test('Pause limitée au jeu sur écran partagé, sans perdre de temps',()=>{
  const s=init(),end=s.deadline
  assert.throws(()=>command(s,bank,1,{action:'pause'},s.starts),/indisponible/)
  command(s,bank,1,{action:'pause'},s.starts+300,Math.random,true)
  assert.equal(advance(s,end+8000),false)
  assert.throws(()=>guess(s,'Omar Sy'))
  command(s,bank,1,{action:'resume'},s.starts+75300,Math.random,true)
  assert.equal(s.deadline,end+75000)
})
test('Le mix alterne les quatre catégories sans répétition avant épuisement',()=>{
  const s=init('mix',3)
  const seen=new Set(),modes=[]
  for(let i=0;i<60;i++){
    const q=bank.byId.get(s.qid)
    assert.equal(seen.has(q.key),false)
    seen.add(q.key)
    assert.notEqual(modes.at(-1),q.type)
    modes.push(q.type)
    for(const id of q.main)guess(s,nameOf(id))
    nextRound(s)
  }
  for(let i=0;i<60;i+=4)assert.deepEqual(new Set(modes.slice(i,i+4)),new Set(categories))
  assert.equal(tempos[s.settings.tempo][0],s.deadline-s.starts)
})
test('Noms, doublons, huit avatars et réglages de salle',()=>{
  const s=createGame(defaultOptions)
  enter(s,profile())
  assert.throws(()=>enter(s,{name:' LÉO ',skin:2}),/utilisé/)
  for(let i=1;i<8;i++)enter(s,{...profile(i),skin:0})
  assert.equal(new Set(s.players.map(p=>p.skin)).size,8)
  assert.throws(()=>enter(s,profile(8)),/complète/)
  assert.throws(()=>createGame({...defaultOptions,tempo:'impossible'}))
  assert.throws(()=>command(s,bank,2,{action:'start'},100))
  assert.throws(()=>command(s,bank,2,{action:'options',options:defaultOptions},100))
  command(s,bank,1,{action:'kick',member:7},120)
  assert.equal(s.players.length,7)
  command(s,bank,1,{action:'leave'},130)
  assert.equal(s.host,2)
})
test('Quitter en cours de jeu passe la bombe au joueur suivant sans rallonger la mèche',()=>{
  const s=init('film',2,3),end=s.deadline
  command(s,bank,1,{action:'leave'},s.starts+1)
  assert.equal(s.active,2)
  assert.equal(s.host,2)
  assert.equal(s.deadline,end)
  command(s,bank,2,{action:'leave'},s.starts+5)
  assert.equal(s.winner,3)
  assert.equal(s.phase,'result')
})
test('Un départ hors tour ne périme pas la saisie du joueur qui tient la bombe',()=>{
  const s=init('actor',1,3)
  const {turn,active,deadline}=s
  command(s,bank,2,{action:'leave'},s.starts+1)
  assert.equal(s.turn,turn)
  assert.equal(s.active,active)
  assert.equal(s.deadline,deadline)
  command(s,bank,active,{action:'answer',turn,text:'Omar Sy'},s.starts+2)
  assert.equal(s.active,3)
})
test('Le podium et la revanche survivent au départ du gagnant',()=>{
  const s=init('actor',1)
  guess(s,'Omar Sy')
  advance(s,s.deadline)
  assert.equal(s.winner,1)
  const before=structuredClone(s.event)
  command(s,bank,1,{action:'leave'},s.deadline+1000)
  assert.equal(s.winner,1)
  assert.deepEqual(s.event,before)
  assert.equal(s.host,2)
  assert.equal(advance(s,s.event.at+intermission+6000,bank),false)
  command(s,bank,2,{action:'lobby'},s.deadline+1500)
  assert.equal(s.players.length,1)
  enter(s,profile(2))
  command(s,bank,2,{action:'start'},s.deadline+2000)
  assert.equal(s.phase,'play')
  assert.ok(s.players.some(p=>p.id===s.active&&p.hp>0))
})

function testDb(){
  const local=new DatabaseSync(':memory:')
  local.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'))
  return storage({prepare(sql){
    const stmt=local.prepare(sql)
    return {bind(...args){return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})}}}
  }})
}
async function party(){
  const db=testDb()
  let ms=1000000,code
  const send=(n,action,more={})=>online(db,bank,{action,code,token:String(n).repeat(32),...more},()=>ms)
  const host=await send(1,'create',{options:defaultOptions,profile:profile()})
  code=host.code
  const second=await send(2,'join',{profile:profile(1)})
  assert.equal(second.me,2)
  assert.equal(second.players.length,2)
  assert.ok(!JSON.stringify(second).includes('token'))
  return {send,db,code,tick:value=>ms=value}
}
test('Le navigateur traite le nombre de réponses restantes indépendamment des départs',()=>{
  let model
  const room=new Online(s=>model=s,()=>{},()=>{})
  const s=init()
  const data={...project(s,bank,1,s.starts),revision:3}
  room.accept(data)
  assert.ok(model.left>0)
  assert.equal(model.phase,'play')
  room.accept({...data,revision:2,turn:0})
  assert.equal(model.turn,s.turn)
  room.stop()
})
test('Deux requêtes en concurrence ne peuvent jamais valider le même tour deux fois',async()=>{
  const {send,tick}=await party()
  const start=await send(1,'start')
  tick(start.starts+300)
  const q=bank.byId.get(start.question.id)
  assert.equal(start.missed,undefined)
  assert.equal(start.question.main,undefined)
  await assert.rejects(send(3,'sync'),/plus dans la salle/)
  const results=await Promise.allSettled(q.main.slice(0,2).map(id=>send(start.active,'answer',{turn:start.turn,text:nameOf(id)})))
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  const s=await send(2,'sync')
  assert.equal(s.answers.length,1)
  assert.equal(s.deadline,start.deadline)
  assert.equal(s.left,start.total-1)
  assert.notEqual(s.active,start.active)
  const reconnected=await send(1,'sync')
  assert.deepEqual(reconnected.answers,s.answers)
  assert.equal((await send(2,'sync',{revision:s.revision})).same,true)
  // Même avec la mèche la plus longue, l’hôte reste connecté dans ce scénario.
  tick(s.deadline-4000)
  // Les deux présences sont fraîches. La seule écriture à comparer sera la transition.
  await send(1,'sync')
  await send(2,'sync')
  tick(s.deadline)
  const after=await send(s.active,'answer',{turn:s.turn,text:nameOf(q.main.at(-1))})
  assert.equal(after.event.kind,'boom')
  assert.equal(after.event.who,s.active)
  assert.equal(after.answers.length,1)
  await assert.rejects(send(2,'next',{turn:after.turn}))
  assert.equal(after.resumeAt,after.event.at+intermission)
  tick(after.resumeAt-1)
  assert.equal((await send(1,'sync')).phase,'result')
  tick(after.resumeAt)
  const [a,b]=await Promise.all([send(1,'sync'),send(2,'sync')])
  assert.equal(a.round,2)
  assert.equal(b.round,2)
  assert.equal(a.revision,b.revision)
  assert.equal(a.turn,after.turn+1)
  assert.equal(b.turn,a.turn)
  assert.equal(a.revision,after.revision+1)
  assert.equal(a.deadline,b.deadline)
  assert.deepEqual(a.question,b.question)
  assert.notEqual(a.question.id,start.question.id)
  assert.equal(a.answers.length,0)
  assert.equal(a.rounds,undefined)
  await assert.rejects(send(a.active,'answer',{turn:s.turn,text:nameOf(q.main.at(-1))}),/tour est terminé/)
})
test('Hôte absent, suppression de la dernière session et expiration',async()=>{
  const {send,db,tick,code}=await party()
  tick(1047000)
  assert.equal((await send(2,'sync')).host,2)
  await send(2,'kick',{member:1})
  await assert.rejects(send(1,'sync'))
  assert.ok((await send(2,'leave')).departed)
  assert.equal(await db.load(code),undefined)
  const other=await party()
  other.tick(1000000+6*3600000+1)
  await assert.rejects(other.send(2,'sync'),/expirée/)
})
test('API JSON, contrôles d’origine, de taille et de format',async()=>{
  const db=testDb(),url='https://test.invalid/api/game'
  const call=(body,origin='https://test.invalid')=>endpoint(new Request(url,{method:'POST',headers:{origin,'Content-Type':'application/json'},body}),db,bank)
  const body=JSON.stringify({action:'create',options:defaultOptions,profile:profile(),token:'a'.repeat(32)})
  assert.equal((await call(body,'https://different.invalid')).status,403)
  assert.equal((await call('invalide')).status,400)
  assert.equal((await call('a'.repeat(2100))).status,413)
  assert.equal((await call('{}')).status,403)
  const result=await call(body)
  assert.equal(result.status,200)
  assert.match((await result.json()).code,/^[A-Z2-9]{5}$/)
})

test('Toute la filmographie compte, même après les premiers films populaires',()=>{
  const s=init('film'),q=bank.byId.get(s.qid)
  const {qid,starts,deadline}=s
  assert.equal(nameOf(q.id),'Omar Sy')
  assert.ok(q.main.length>40)
  for(const [i,title] of ['Intouchables','Jurassic World','Chocolat','Samba','Le Chant du loup','Nos jours heureux','Knock'].entries()){
    const who=s.active
    guess(s,title)
    assert.equal(s.phase,'play')
    assert.notEqual(s.active,who)
    assert.equal(s.deadline,deadline)
    assert.equal(s.starts,starts)
    assert.equal(s.qid,qid)
    const dto=project(s,bank,1,starts+3)
    assert.equal(dto.left,q.main.length-i-1)
    assert.ok(dto.answers.every(x=>x.main))
    assert.ok(!dto.missed&&!dto.rounds)
  }
  assert.throws(()=>guess(s,'THE INTOUCHABLES'),/Déjà trouvé/)
  assert.equal(s.answers.length,7)
})
test('Les films joués et réalisés par une même personne restent distincts',()=>{
  const person=data.sets.film.find(r=>nameOf(r[0])==='Dany Boon')[0]
  const actor=bank.byId.get(person),director=bank.byId.get(bank.keyOf('director',person))
  assert.equal(director.id,person)
  assert.notEqual(director.key,actor.key)
  for(let i=0;i<2;i++){
    assert.ok(bank.check(actor,'Murder Mystery 2').id)
    assert.ok(bank.check(director,'Murder Mystery 2').error)
    assert.ok(bank.check(director,'Bienvenue chez les Chtis').main)
    assert.ok(bank.check(actor,'Bienvenue chez les Chtis').main)
  }
  const nolan=[...bank.byId.values()].find(q=>q.type==='director'&&nameOf(q.id)==='Christopher Nolan')
  for(const title of ['Inception','Interstellar','Memento','Tenet','Batman Begins','Oppenheimer','Le Prestige'])assert.ok(bank.check(nolan,title).main,title)
  assert.ok(bank.check(nolan,'Titanic').error)
})
test('Le casting accepte aussi la réalisation et garde son bonus sur les rôles principaux',()=>{
  for(const [, , ,main,extra,crew] of data.sets.actor){
    assert.ok(crew.length)
    assert.ok(crew.every(p=>main.includes(p)||extra.includes(p)))
  }
  const s=init('actor'),q=bank.byId.get(s.qid),end=s.deadline
  assert.equal(nameOf(q.id),'Intouchables')
  guess(s,'Toledano')
  assert.equal(project(s,bank,1,s.starts).left,q.main.length)
  assert.equal(project(s,bank,1,s.starts).answers[0].director,true)
  assert.throws(()=>guess(s,'Éric Toledano'),/Déjà trouvé/)
  guess(s,'Omar Sy')
  assert.equal(s.deadline,end)
  guess(s,'François Cluzet')
  assert.equal(s.event.kind,'bonus')
  assert.equal(s.players[0].hp,3)
  assert.equal(s.players[1].hp,2)
  assert.throws(()=>command(s,bank,s.host,{action:'next'},s.event.at+1))
  nextRound(s)
  assert.equal(s.round,2)
  assert.equal(s.active,2)
})
test('Tous les duos proposent exactement les films communs aux deux interprètes',()=>{
  for(const [id,, ,films,,[a,b]] of data.sets.duo){
    const actorA=bank.byId.get(a),actorB=bank.byId.get(b)
    assert.ok(actorA&&actorB&&a!==b)
    assert.deepEqual(new Set(films),new Set(actorA.main.filter(f=>actorB.required.has(f))),nameOf(id))
    assert.ok(films.length>=5)
  }
  const s=init('duo')
  assert.equal(project(s,bank,1,s.starts).question.pair.length,2)
})
test('Une seule transition automatique est possible même si les deux navigateurs reviennent ensemble',async()=>{
  const {send,tick}=await party()
  await send(1,'options',{options:{...defaultOptions,mode:'actor'}})
  const start=await send(1,'start')
  tick(start.starts+500)
  let s=start
  for(const id of bank.byId.get(start.question.id).main){
    s=await send(s.active,'answer',{turn:s.turn,text:nameOf(id)})
  }
  assert.equal(s.event.kind,'bonus')
  tick(s.resumeAt-1)
  assert.equal((await send(2,'sync')).phase,'result')
  tick(s.resumeAt)
  const [a,b]=await Promise.all([send(2,'sync'),send(1,'sync')])
  assert.equal(a.revision,b.revision)
  assert.equal(a.round,2)
  assert.equal(a.active,b.active)
  assert.notEqual(a.active,s.event.who)
  assert.equal(a.players.find(p=>p.id===s.event.who).hp,3)
  assert.equal(a.deadline,b.deadline)
})
test('Le récapitulatif complet est disponible à la fin et ne révèle rien en jeu',()=>{
  const s=init('film',1,3)
  const id=s.qid,q=bank.byId.get(id)
  guess(s,nameOf(q.main[0]))
  advance(s,s.deadline,bank)
  nextRound(s)
  assert.equal(project(s,bank,1,s.starts).rounds,undefined)
  advance(s,s.deadline,bank)
  const end=project(s,bank,1,s.deadline)
  assert.ok(end.winner)
  assert.equal(end.rounds.length,1)
  assert.equal(end.rounds[0].question.id,id)
  assert.equal(end.rounds[0].answers[0].label,nameOf(q.main[0]))
  assert.equal(end.rounds[0].missed.length,q.main.length-1)
  assert.equal(advance(s,s.deadline+999999,bank),false)
  command(s,bank,1,{action:'lobby'},s.deadline+1000000)
  assert.deepEqual(s.rounds,[])
})

test('Le dernier navigateur présent suffit pour passer à la suite sans l’hôte',async()=>{
  const {send,tick}=await party()
  const start=await send(1,'start')
  tick(start.deadline)
  const result=await send(2,'sync')
  assert.equal(result.phase,'result')
  tick(result.resumeAt+20)
  const b=await send(2,'sync')
  assert.equal(b.phase,'play')
  assert.equal(b.round,2)
  assert.equal(b.turn,result.turn+1)
  tick(b.starts+1000)
  const a=await send(1,'sync')
  assert.equal(a.turn,b.turn)
  assert.equal(a.deadline,b.deadline)
  assert.deepEqual(a.question,b.question)
  assert.equal(a.active,b.active)
})
test('Des titres abrégés, des doublages français et des numéros de suites sont reconnus',()=>{
  const check=(name,title,mode='film')=>{
    const row=bank.sets[mode].find(([q])=>nameOf(q)===name)
    const result=bank.check(bank.byId.get(bank.keyOf(mode,row[0])),title)
    assert.ok(result.main,name+' · '+title)
    return result.id
  }
  check('Omar Sy','Soul')
  check('Dany Boon','La Reine des Neiges')
  check('Alain Chabat','Shrek 2')
  check('Vin Diesel','Avengers Endgame')
  assert.equal(check('Daniel Radcliffe','Harry Potter 5'),check('Daniel Radcliffe','L’ordre du phénix'))
  assert.notEqual(check('Tom Cruise','Mission Impossible 6'),check('Tom Cruise','Mission Impossible 5'))
  assert.equal(check('Steven Spielberg','Indiana Jones 2','director'),check('Harrison Ford','Le temple maudit'))
  assert.notEqual(check('Dwayne Johnson','Vaiana'),check('Dwayne Johnson','Vaiana 2026'))
})

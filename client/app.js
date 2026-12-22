import {defaultOptions,tempos,intermission} from './engine.js'
import {Online,SharedScreen} from './rooms.js'
import {portraits,covers} from './images.js'
import {decorate, Particles} from './effects.js'
import {Sound} from './sound.js'
import {icon,picture} from './icons.js'

const $ = selector => document.querySelector(selector)
const dialog = $('#dialog')
const skins = [
  ['azur','Azur','#38e6f4',[[43,42],[62,42]]],
  ['rose','Rose','#ff60bc',[[42,46],[60,46]]],
  ['mango','Mango','#ffbd27',[[51,43]]],
  ['kiwi','Kiwi','#adf12c',[[41,46],[64,46]]],
  ['prune','Prune','#bf7cff',[[42,45],[64,45]]],
  ['braise','Braise','#ff7040',[[44,42],[63,42]]],
  ['neige','Neige','#b4d7ff',[[41,41],[63,41]]],
  ['cobalt','Cobalt','#518efc',[[34,43],[54,35],[72,43]]]
]
const defaults = {...defaultOptions,sound:true,
  reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,vibrate:false}
const key='cineboom:options:1'
const tempoNames={rapide:'Rapide',normal:'Normal',long:'Tranquille'}
const lvlNames={easy:'Grand public',all:'Cinéphile'}
let settings = {...defaults}
let players = Array.from({length:4},(_,i)=>({name:'Joueur '+(i+1),skin:i}))
const stage=$('#stage'), answer=$('#answer')
const modeNames={film:'Acteurs',director:'Réalisateurs',actor:'Casting',duo:'Duos',mix:'Mix surprise'}
const prompts={film:'Trouve un film avec',director:'Trouve un film réalisé par',actor:'Qui joue dans ce film ou le réalise ?',duo:'Un film avec ces deux acteurs ?'}
const modeHints={film:'Cite les films dans lesquels cette personne a joué.',director:'Cite les films que cette personne a réalisés.',actor:'Donne un nom du casting ou de la réalisation.',duo:'Trouve les films où ces deux personnes ont joué ensemble.',mix:'Les quatre modes se relaient dans un ordre aléatoire.'}
let profile={name:'',skin:0}
let local=false, selected, editing, pendingSettings, modal='', wake=null, noteTimer
let room, state, scene, frameData, requestInFlight=false, activePanel='', busy=false
let nextTick=0, odd=false, count=0, live=false, podium=false, sceneLost=false

const escapeHTML = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const nameOf = p => escapeHTML(p.name)
const whose = p => /^[aeiouyhàâéèêëîôû]/i.test(p.name)?'Au tour d’':'Au tour de '
const tint = p => `style="--tint:${skins[p.skin][2]}"`
const hearts = (hp,total) => hp>3?`<span class="hearts many">${icon('heart')}×${hp}</span>`: `<span class="hearts" role="img" aria-label="${lives(hp)}">${Array.from({length:Math.max(total,hp)},(_,i)=>`<span class="${i>=hp?'empty':''}">${icon('heart')}</span>`).join('')}</span>`
const face = (p,glint=false) => `<span class="face">${picture(skins[p.skin][0])}${glint?skins[p.skin][3].map(([x,y])=>`<i class="eye" style="left:${x}%;top:${y}%"></i>`).join(''):''}</span>`
const lives = n => `${n} vie${n>1?'s':''}`
const pretty = s => escapeHTML(s).replaceAll(' :',' :').replaceAll(' !',' !').replaceAll(' ?',' ?')
function nameKey(s){ return s.trim().normalize('NFC').toLocaleLowerCase('fr') }
function save(){
  try { localStorage.setItem(key,JSON.stringify({settings,players,profile})) } catch {}
}
function restore(){
  try {
    const data=JSON.parse(localStorage.getItem(key))
    if(!data)return
    if(data.profile&&Number.isInteger(data.profile.skin)&&skins[data.profile.skin]&&typeof data.profile.name==='string')profile=data.profile
    const s=data.settings
    if([1,2,3].includes(s.lives)&&Object.hasOwn(tempoNames,s.tempo)&&Object.hasOwn(lvlNames,s.level)&&Object.hasOwn(modeNames,s.mode)){
      for(const field of Object.keys(defaults)) if(typeof defaults[field]===typeof s[field]) settings[field]=s[field]
    }
    const a=data.players
    if(a.length>=2&&a.length<=skins.length&&a.every(p=>Number.isInteger(p.skin)&&skins[p.skin]&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=16)
      &&new Set(a.map(p=>p.skin)).size===a.length&&new Set(a.map(p=>nameKey(p.name))).size===a.length) players=a
  } catch {}
}
restore()
const sound=new Sound(settings.sound)
const fx=new Particles($('#effects'),()=>settings.reduce)
function announce(text){ $('#announce').textContent=text }
const isHost=()=>!!state&&(room.local||state.host===state.me)
const player=id=>state.players.find(p=>p.id===id)
const own=()=>room.local||state.active===state.me
const now=()=>Date.now()+(room?.offset||0)
const plural=n=>n>1?'s':''
const options=({mode,level,tempo,lives})=>({mode,level,tempo,lives})
function toast(t){
  const el=$('#toast')
  clearTimeout(noteTimer)
  el.textContent=t
  el.hidden=!t
  noteTimer=setTimeout(()=>el.hidden=true,2500)
}
function network(t){
  $('#connection').textContent=t
  $('#connection').hidden=!t
}
function view(id) {
  if(document.body.dataset.view!==id)window.scrollTo(0,0)
  document.body.dataset.view=id
  for(const s of document.querySelectorAll('main>.view'))s.hidden=s.id!==id
  $('#rules').hidden=id!=='lobby'&&id!=='waiting'
  $('#gear').hidden=id!=='lobby'&&(id!=='waiting'||!isHost())
  $('#home').hidden=id!=='result'
  $('#home').innerHTML=icon('home')+(room?.local?'Accueil':'Quitter')
  $('#pause').hidden=id!=='playfield'
  $('#pause').innerHTML=room?.local?icon('pause')+'Pause':icon('menu')+'Menu'
  if(id!=='playfield')document.body.classList.remove('hot','typing','frozen')
  if(['lobby','waiting'].includes(id)){
    scene?.stop()
    frameData=null
  }
}
function toolState(btn,txt,id) {
  btn.title=txt
  btn.setAttribute('aria-label',txt)
  btn.innerHTML=icon(id)
}
function soundButton(){toolState($('#audio'),settings.sound?'Couper le son':'Activer le son',settings.sound?'volume':'muted')}
function fullscreenButton(){
  $('#expand').hidden=!document.fullscreenEnabled
  toolState($('#expand'),document.fullscreenElement?'Quitter le plein écran':'Plein écran',document.fullscreenElement?'shrink':'expand')
}
function renderLobby(){
  document.body.classList.toggle('reduced',settings.reduce)
  for(const mode of document.querySelectorAll('.mode'))mode.setAttribute('aria-pressed',mode.dataset.mode===settings.mode)
  $('#total').textContent=players.length
  $('#players').classList.toggle('crowd',players.length>4)
  $('#players').innerHTML=players.map((p,i)=>`
    <button class="person" data-do="edit" data-id="${i}" aria-label="Modifier ${nameOf(p)}" ${tint(p)}>
      <span class="portrait">${picture(skins[p.skin][0])}<span class="pen">${icon('pencil')}</span></span>
      <span class="name">${nameOf(p)}</span>
    </button>`).join('')+(players.length<skins.length?`
    <button class="person add" data-do="add" aria-label="Ajouter un joueur">
      <span class="portrait">${icon('plus')}</span><span class="name">Ajouter</span>
    </button>`:'')
  for(const node of [$('#local-profile'),$('#local-start')])node.hidden=!local
  for(const node of [$('#online-profile'),$('#online-start')])node.hidden=local
  $('#skins').innerHTML=avatarButtons()
  soundButton()
}
function avatarButtons(){
  return skins.map(([key,label],i)=>`<button type="button" class="person skin" data-do="skin" data-id="${i}" aria-label="${label}" aria-pressed="${profile.skin===i}" ${tint({skin:i})}>
      <span class="portrait">${picture(key)}<span class="pen">${icon('check')}</span></span></button>`).join('')
}
function showModal(id,title,html,close='close'){
  modal=id
  dialog.innerHTML=`<div class="modal-body"><div class="modal-head"><h2 id="dialog-title">${title}</h2><button class="tool" data-do="${close}" aria-label="Fermer">${icon('close')}</button></div>${html}</div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  dialog.querySelector('[autofocus]')?.focus({preventScroll:true})
}
function closeModal(){
  if(dialog.open)dialog.close()
  modal=''
}
function rules(){
  const steps=[
    ['clap','Un seul défi par manche','Pour <b>Omar Sy</b>, cite <b>Intouchables</b>. Pour <b>Spielberg</b>, un film qu’il a réalisé. En <b>Duos</b>, trouve un film avec les deux acteurs.'],
    ['mango','Passe la bombe','Écris ta réponse puis valide avec <b>Entrée</b>. Une bonne réponse inédite passe la bombe au suivant. Une erreur ? Réessaie vite, la mèche continue !'],
    ['star','Le dernier gagne une vie','Tous les films répertoriés comptent. En <b>Casting</b>, trouve les rôles principaux pour le bonus. Les seconds rôles et la réalisation font aussi passer la bombe.'],
    ['bomb','La mèche est commune','Si la bombe explose sur toi, tu perds une vie. Après un bonus ou une explosion, la manche suivante démarre toute seule. Le dernier en vie gagne !']
  ]
  showModal('rules','Règles du jeu',`<p class="lead">De 2 à 8 joueurs, en ligne ou sur le même écran.</p><div class="steps">${steps.map(([src,title,copy])=>`<div>${picture(src)}<p><b>${title}</b>${copy}</p></div>`).join('')}</div>
    <button class="cta" data-do="close">Compris !</button><button class="quiet" data-do="about">Catalogue et crédits</button>`)
}
function about(){
  showModal('about','Catalogue et crédits',`<div class="credits">
  <p>Le jeu propose 1 205 défis et 13 758 films. Tous les films de chaque fiche sont jouables, y compris les voix répertoriées. Les crédits de distribution et de réalisation viennent de <a href="https://www.wikidata.org/" target="_blank" rel="noopener noreferrer">Wikidata</a>. Cette sélection peut être incomplète. Précise le prénom en cas d’homonymie ou l’année si deux films portent le même nom.</p>
  <p>Les illustrations de films sont originales et classées par thème. Les portraits viennent de <a href="https://commons.wikimedia.org/" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>. Touche une photo pour retrouver son auteur et sa licence.</p>
  <p>Les réglages et pseudos restent sur cet appareil. En ligne, la salle conserve aussi les pseudos, les avatars et les réponses validées. Elle expire après six heures d’inactivité.</p>
  <p>Animation 3D avec Three.js et Blender. Typographies Outfit et Lilita One. <a href="https://github.com/egalland/cineboom" target="_blank" rel="noopener noreferrer">Code du jeu sur GitHub</a>.</p></div><button class="ghost" data-do="rules">Retour aux règles</button>`)
}
function edit(id){
  const fresh=id===players.length
  editing=id
  selected=fresh?skins.findIndex((_,i)=>!players.some(p=>p.skin===i)):players[id].skin
  let n=id+1
  while(players.some(p=>nameKey(p.name)==='joueur '+n))n++
  const fallback=fresh?'Joueur '+n:players[id].name
  showModal('edit',fresh?'Nouveau joueur':'Modifier le joueur',`
    <form id="player-form">
      <label class="input-label" for="player-name">Pseudo</label>
      <input id="player-name" value="${escapeHTML(fallback)}" autocomplete="off" spellcheck="false" maxlength="16" enterkeyhint="done" aria-describedby="error">
      <p class="error" id="error" role="alert"></p>
      <span class="input-label">Avatar</span>
      <div class="picker">${skins.map(([key,label],i)=>`<button type="button" class="option" data-do="pick" data-id="${i}" aria-label="${label}">${picture(key)}</button>`).join('')}</div>
      <p id="swap"></p>
      <button type="submit" class="cta">${icon('check')}${fresh?'Ajouter':'Enregistrer'}</button>
      ${fresh||players.length<=2?'':`<button type="button" class="quiet delete" data-do="remove">${icon('bin')}Retirer ce joueur</button>`}
    </form>`)
  updateSkin()
  if(matchMedia('(pointer: fine)').matches)$('#player-name').select()
  else $('#player-name').addEventListener('focus',e=>e.target.select(),{once:true})
}
function updateSkin(){
  const other=players.findIndex(p=>p.skin===selected)
  const taken=other!==-1&&other!==editing
  for(const el of dialog.querySelectorAll('.option')){
    el.setAttribute('aria-pressed',Number(el.dataset.id)===selected)
    el.disabled=editing===players.length&&players.some(p=>p.skin===Number(el.dataset.id))
  }
  $('#swap').textContent=taken?`Échanger avec ${players[other].name}`:''
}
function savePlayer(){
  const name=$('#player-name').value.replace(/[\p{C}<>]/gu,'').trim().replace(/\s+/gu,' ')
  if(!name||players.some((p,i)=>i!==editing&&nameKey(name)===nameKey(p.name))){
    $('#error').textContent=name?'Ce pseudo est déjà pris.':'Entre un pseudo.'
    $('#player-name').focus()
    return
  }
  const other=players.find(p=>p.skin===selected)
  if(other&&editing<players.length)other.skin=players[editing].skin
  players[editing]={name,skin:selected}
  closeModal()
  renderLobby()
  save()
  const b=$('#players').children[editing]
  b?.focus({preventScroll:true})
  fx.burst('mini',b)
}
function settingsModal(){
  pendingSettings={...settings,...state?.settings}
  const choice=(key,title,values)=>`<fieldset><legend>${title}</legend><div class="choices">${Object.entries(values).map(([v,label])=>`<button data-do="setting" data-key="${key}" data-val="${v}">${label}</button>`).join('')}</div><p id="hint-${key}" class="hint"></p></fieldset>`
  const toggle=(key,title)=>`<label class="switch">${title}<input type="checkbox" role="switch" data-setting="${key}" ${settings[key]?'checked':''}></label>`
  showModal('settings','Réglages',`
    ${choice('mode','Mode de jeu',{...modeNames,director:'Réals',mix:'Mix'})}
    ${choice('lives','Vies par joueur',{1:'1 vie',2:'2 vies',3:'3 vies'})}
    ${choice('tempo','Rythme de la partie',tempoNames)}
    ${choice('level','Difficulté',lvlNames)}
    <div class="switches">${toggle('sound','Bruitages')}${toggle('reduce','Réduire les animations')}${'vibrate' in navigator?toggle('vibrate','Vibrations'):''}</div>
    <button class="cta" data-do="apply">${icon('check')}Valider</button>`)
  updateSettings()
}
function updateSettings(){
  const s=pendingSettings
  for(const b of dialog.querySelectorAll('[data-key]'))b.setAttribute('aria-pressed',String(s[b.dataset.key])===b.dataset.val)
  const [min,max]=tempos[s.tempo]
  $('#hint-tempo').textContent=`Une mèche de ${min/1000} à ${max/1000} secondes par manche.`
  $('#hint-mode').textContent=modeHints[s.mode]
  $('#hint-level').textContent=s.level==='easy'?'Des sujets connus, sans limiter les réponses.':'Tous les sujets, y compris les moins connus.'
}
async function holdScreen() {
  if(!navigator.wakeLock || wake || document.hidden)return
  try {
    const handle=await navigator.wakeLock.request('screen')
    if(state?.phase!=='play'||state.pausedAt){await handle.release();return}
    wake=handle
    handle.addEventListener('release',()=>{if(wake===handle)wake=null})
  } catch {}
}
function releaseScreen(){
  wake?.release().catch(()=>{})
  wake=null
}
function vibrate(pattern){ if(settings.vibrate)navigator.vibrate?.(pattern) }

// L’invitation contient seulement le code. L’identifiant de joueur reste dans cet onglet.
function identify(join,code='',message=''){
  const withCode=join&&!code
  const proposed=profile.name||('Joueur '+(join?Math.floor(Math.random()*90)+10:1))
  showModal(join?'join':'create',join?'Rejoindre une salle':'Créer une salle',`
    <form id="identify" data-join="${join}">
      ${join?`<label class="input-label" for="room-code">Code de la salle</label>
      <input id="room-code" class="field" placeholder="5 caractères" autocomplete="off" autocapitalize="characters" maxlength="5" spellcheck="false" value="${escapeHTML(code)}">`:`<p class="lead">${modeNames[settings.mode]} · ${lives(settings.lives)} · ${lvlNames[settings.level]}</p>`}
      <label class="input-label" for="player-name">Ton pseudo</label>
      <input id="player-name" value="${escapeHTML(proposed)}" autocomplete="nickname" spellcheck="false" maxlength="16" enterkeyhint="done" aria-describedby="error">
      <p class="error" id="error" role="alert">${escapeHTML(message)}</p>
      <span class="input-label">Ton avatar</span>
      <div class="picker lineup">${avatarButtons()}</div>
      <button type="submit" class="cta" id="connect">${icon(join?'ticket':'plus')}${join?'Rejoindre':'Créer la salle'}</button>
    </form>`)
  $('#player-name').addEventListener('focus',e=>e.target.select(),{once:true})
  if(matchMedia('(pointer: fine)').matches)$(withCode?'#room-code':'#player-name').focus()
}
async function connect(code='',token=''){
  if(busy)return
  busy=true
  if($('#connect'))$('#connect').disabled=true
  network('Connexion…')
  const session=new Online(receive,network,e=>home(e))
  room=session
  try{
    await session.open(options(settings),profile,code,token)
    if(session!==room)return
    if(state?.phase==='lobby'){
      const me=player(state.me)
      if(!token&&profile.skin!==me.skin)toast('Cet avatar était pris. Tu joues avec '+skins[me.skin][1]+' !')
      profile={name:me.name,skin:me.skin}
      save()
    }
  }catch(e){
    if(session!==room)return
    if(token&&e.status===403)session.stop(true)
    else session.stop()
    room=null
    if(token){
      if(!e.status||e.status>=500){
        showModal('retry','Salle inaccessible',`<p>${escapeHTML(e.message)}</p>
          <button class="cta" data-do="reconnect">Réessayer</button><button class="quiet" data-do="home">Retour à l’accueil</button>`)
      }else identify(true,code,e.message)
    }else if($('#error'))$('#error').textContent=e.message
    else toast(e.message)
    if($('#connect'))$('#connect').disabled=false
  }finally{busy=false;network('')}
}
function invitation(){
  const code=location.hash.slice(1).trim().toUpperCase()
  if(!/^[A-Z2-9]{5}$/.test(code)||room||busy)return
  let token
  try{token=sessionStorage.getItem('cineboom:'+code)}catch{}
  if(token)connect(code,token)
  else identify(true,code)
}
async function playLocal(){
  if(busy)return
  busy=true
  room?.stop()
  state=null
  const session=new SharedScreen(receive)
  room=session
  try{await session.open(options(settings),players)}
  catch(e){home(e.message)}
  finally{busy=false}
}
function home(message=''){
  room?.stop(true)
  room=null
  state=null
  requestInFlight=false
  live=false
  scene?.stop()
  fx.clear()
  releaseScreen()
  closeModal()
  network('')
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  answer.value=''
  $('#result').replaceChildren()
  $('#waiting').replaceChildren()
  $('.stage-block').prepend(stage)
  view('lobby')
  renderLobby()
  announce('Accueil')
  if(message)toast(message)
}
function waiting(){
  const {settings:o,players:group,code}=state
  const host=isHost()
  const ready=group.length>=2
  const key=JSON.stringify([group,state.host,o])
  if(key===activePanel&&document.body.dataset.view==='waiting')return
  activePanel=key
  view('waiting')
  $('#waiting').innerHTML=`<div class="marquee">
      <img class="mini-logo" src="./assets/cineboom.webp" alt="CinéBoom">
      <button class="try-bomb" data-do="tease" aria-label="Taquiner la bombe"></button>
    </div>
    <div class="room-top"><h2 class="divider">Code de la salle</h2>
    <div class="invite"><strong id="code">${code}</strong><button class="ghost" data-do="copy">${icon('copy')}Copier le lien</button></div>
    <p>Envoie le lien ou le code à tes amis.</p></div>
    <div class="room-list"><h3 class="divider">Joueurs <span class="counter">${group.length} / 8</span></h3>
      <div id="seats">${group.map(p=>`<div class="member ${p.offline?'away':''}" ${tint(p)}>
        <span class="portrait">${picture(skins[p.skin][0])}${p.id===state.host?icon('crown'):''}</span>
        <span class="name">${nameOf(p)}</span><small>${p.offline?'Hors ligne':p.id===state.me?'Toi':p.id===state.host?'Hôte':'Prêt'}</small>
        ${host&&p.id!==state.me?`<button class="kick" data-do="kick" data-id="${p.id}" aria-label="Retirer ${nameOf(p)}">${icon('close')}</button>`:''}</div>`).join('')}
        ${group.length<8?`<button class="member add" data-do="copy"><span class="portrait">${icon('plus')}</span><span class="name">Inviter</span></button>`:''}
      </div>
    </div>
    <div class="room-settings"><b>${modeNames[o.mode]}</b><span>${lives(o.lives)} · ${tempoNames[o.tempo]} · ${lvlNames[o.level]}</span>
      ${host?`<button data-do="settings" class="tool" aria-label="Modifier la partie">${icon('sliders')}</button>`:''}
    </div>
    <div class="start">
      ${host?`<button class="cta" id="start" data-do="start" ${ready?'':'disabled'}>${icon('play')}${ready?'Lancer la partie':'En attente d’un joueur'}</button>`:`<p class="awaiting">${nameOf(player(state.host))} lancera la partie…</p>`}
      <button class="quiet" data-do="quit">Quitter la salle</button>
    </div>`
  $('.try-bomb').append(stage)
  animateTurn(player(state.me),'enter')
}
async function copyLink(){
  const url=location.origin+location.pathname+'#'+state.code
  try{await navigator.clipboard.writeText(url);toast('Lien d’invitation copié !')}
  catch{
    showModal('copy','Lien d’invitation',`<p class="lead">Copie ce lien pour inviter tes amis.</p><input class="field" aria-label="Lien d’invitation" readonly value="${escapeHTML(url)}">`)
    $('.field').select()
  }
}
function confirmQuit(){
  showModal('quit',room.local?'Arrêter la partie ?':'Quitter la salle ?',`
    <p class="lead">${room.local?'La partie en cours sera perdue.':state.phase==='lobby'?'Tu pourras revenir avec le code '+state.code+'.':'Tu ne pourras plus rejoindre cette partie.'}</p>
    <button class="cta" data-do="close">Rester</button><button data-do="leave" class="quiet delete">${icon('home')}Quitter</button>`)
}
function pauseMenu(){
  showModal('pause',room.local?'Pause':'Partie en ligne',`
    <p class="lead">${room.local?'La mèche est en pause.':'La mèche continue de brûler !'}</p>
    <button class="cta" data-do="close">${icon('play')}Reprendre</button>
    <button class="ghost" data-do="history">${icon('book')}Réponses de la manche</button>
    <button class="quiet delete" data-do="quit">Quitter la partie</button>`)
}
async function pause(){
  if(state?.phase!=='play')return
  if(room.local&&!state.pausedAt)await room.send({action:'pause'})
  if(state.phase==='play')pauseMenu()
}
function dismiss(){
  if(busy&&['create','join'].includes(modal))return
  if(modal==='quit'&&state?.pausedAt){pauseMenu();return}
  if(modal==='credit'&&creditReturn){historyList(reviewRound);return}
  if(['join','retry'].includes(modal)&&location.hash)history.replaceState(null,'',location.pathname+location.search)
  closeModal()
  if(state?.pausedAt)room.send({action:'resume'}).catch(e=>toast(e.message))
  if(live&&state?.phase==='play')focusAnswer()
}

let creditReturn=false,reviewRound
const actorMedia=item=>Object.hasOwn(portraits,item.id)
function preloadQuestion(question){
  for(const person of question.pair||[question]){
    if(!actorMedia(person))continue
    const img=new Image()
    img.referrerPolicy='no-referrer'
    img.src='https://upload.wikimedia.org/'+portraits[person.id][0]
  }
}
function media(item,isFilm){
  const label=escapeHTML(item.label),id=item.id
  if(!isFilm&&actorMedia(item)){
    const [path,by,license]=portraits[id]
    return `<button type="button" class="media photo" data-do="credit" data-id="${id}" aria-label="Crédit du portrait de ${label}" title="${escapeHTML(by+' · '+license)}">
      ${monogram(item.label)}<img referrerpolicy="no-referrer" alt="${label}" src="https://upload.wikimedia.org/${path}"><i>i</i></button>`
  }
  if(isFilm&&Object.hasOwn(covers,id)){
    const i=covers[id],url='./assets/atlas'+Math.floor(i/16)+'.webp'
    return `<span class="media cover" aria-hidden="true" style="background-image:url('${url}');background-position:${i%4*100/3}% ${Math.floor(i%16/4)*100/3}%"><b>${label}</b></span>`
  }
  return `<span class="media fallback" aria-hidden="true">${isFilm?picture('clap'):monogram(item.label)}${isFilm?`<b>${label}</b>`:''}</span>`
}
function monogram(s){
  const words=s.split(' '),letters=words.length>1?words[0][0]+words.at(-1)[0]:s.slice(0,2)
  return `<strong>${escapeHTML(letters.toUpperCase())}</strong>`
}
document.addEventListener('error',e=>{
  const img=e.target
  if(img.tagName!=='IMG'||!img.closest('.photo'))return
  if(img.src.startsWith('https://upload.wikimedia.org/')){
    img.src=img.src.replace('upload.wikimedia.org','thumb.wikimedia.org')
    return
  }
  img.closest('.photo').innerHTML=monogram(img.alt)
},true)
function credit(id){
  const [path,by,license,url]=portraits[id]
  const commons='https://commons.wikimedia.org/wiki/File:'+path.split('/').at(path.includes('/thumb/')?-2:-1)
  const link=(url,copy)=>`<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(copy)}</a>`
  const source=modal==='history'&&reviewRound||state
  const item=[source.question,...(source.question.pair||[]),...source.answers,...(source.missed||[])].find(x=>x.id===id)
  if(!item)return
  creditReturn=modal==='history'
  showModal('credit','Crédit photo',`<div class="credits attribution">
    <img referrerpolicy="no-referrer" alt="" src="https://upload.wikimedia.org/${path}">
    <b>${escapeHTML(item.label)}</b>
    <p>${escapeHTML(by||'Wikimedia Commons')} · ${url?link(url,license):escapeHTML(license)}</p>
    <p>${link(commons,'Original sur Wikimedia Commons')} · recadrage à l’écran</p></div><button class="ghost" data-do="close">Retour</button>`)
}

// L’animation est calculée sur l’horloge de rendu. La fin de la mèche vient du serveur.
function timing(){
  if(state.phase==='lobby')return {deadline:0,duration:0,reduced:settings.reduce,frozen:false}
  return {deadline:performance.now()+Math.max(0,state.deadline-(state.pausedAt||now())),
    duration:state.deadline-state.starts,reduced:settings.reduce,frozen:!!state.pausedAt}
}
async function loadStage(){
  try{
    scene=await (await import('./theater.js')).makeStage(stage)
    if(frameData)animateTurn(frameData.p,frameData.kind)
  }catch{sceneLost=true}
}
stage.addEventListener('scene-fallback',()=>{
  sceneLost=true
  if(frameData)animateTurn(frameData.p,frameData.kind)
})
function animateTurn(p,kind){
  const before=frameData?.p
  frameData={p,kind}
  stage.dataset.effect=kind
  if(scene&&!sceneLost){
    try{scene.draw(p.skin,kind,timing());return}
    catch{scene.stop();sceneLost=true}
  }
  stage.innerHTML=kind==='boom'?'<strong class="blast">BOUM !</strong>':`
    <div class="turn ${kind}"><div class="actor">${face(p,true)}</div>
      ${before&&kind==='pass'?`<div class="leaving">${face(before)}</div>`:''}
      ${kind==='enter'||kind==='pass'?`<div class="payload"><div class="bomb">${picture('bomb')}<i class="wick"></i></div></div>`:''}
    </div>`
}
function receive(s){
  const previous=state
  state=s
  const change=previous?.phase!==s.phase||previous?.round!==s.round
  const newTurn=change||previous?.turn!==s.turn
  if(change){
    closeModal()
    releaseScreen()
    live=false
    reviewRound=null
    podium=false
    activePanel=''
    count=0
    fx.clear()
  }
  const paused=!!s.pausedAt
  document.body.classList.toggle('frozen',paused)
  if(s.phase==='lobby'){
    if(previous?.phase==='lobby'&&s.players.length>previous.players.length)sound.count(true)
    waiting()
    return
  }
  if(s.phase==='result'){
    if(newTurn){showResult();clock()}
    else if(previous?.host!==s.host)resultAction()
    return
  }
  if(change){
    $('.stage-block').prepend(stage)
    $('#result').replaceChildren()
    view('playfield')
    preloadQuestion(s.question)
    $('#round').innerHTML=`<span>Manche ${s.round}</span><div class="fuse-track" aria-hidden="true"><i></i></div>`
    $('#live').hidden=true
    $('#prompt').innerHTML=''
    $('#submitted').innerHTML=''
    nextTick=0
    $('#count')?.remove()
  }
  if(paused)releaseScreen()
  else if(change||previous?.pausedAt)holdScreen()
  if(newTurn){
    if(!change&&modal&&!['quit'].includes(modal))closeModal()
    const active=player(s.active)
    const passed=!change&&s.active!==previous?.active
    animateTurn(active,passed?'pass':'enter')
    if(passed){
      sound.pass()
      if(own())vibrate(38)
    }
    $('#who').innerHTML=`<span ${tint(active)}>${own()?'À toi, ':whose(active)}<b>${nameOf(active)}</b>${own()?' !':''}</span>`
    answer.value=''
    feedback('')
    score()
    if(live)turn()
  } else {
    if(!!previous?.pausedAt!==paused)scene?.update(timing())
    if(previous.players.some((p,i)=>p.left!==s.players[i].left))score()
  }
  clock()
}
function score(){
  $('#score').innerHTML=state.players.map(p=>`<div data-pid="${p.id}" data-hp="${p.hp}" class="seat ${p.id===state.active?'current':''} ${!p.hp?'out':''}" title="${nameOf(p)} · ${lives(p.hp)}" ${tint(p)}>
      <span class="mini">${picture(skins[p.skin][0])}</span>
      <span class="name">${nameOf(p)}${!room.local&&p.id===state.me?' (toi)':''}</span>
      ${hearts(p.hp,state.settings.lives)}
    </div>`).join('')
}
function turn(){
  const s=state,q=s.question,film=q.type!=='actor'
  const first=$('#prompt').dataset.id!==q.id||!$('#prompt').children.length
  if(first){
    $('#prompt').dataset.id=q.id
    const title=q.pair?q.pair.map(x=>pretty(x.label)).join('<br>'):pretty(q.label)
    const photo=q.pair?`<div class="pair-photos">${q.pair.map(x=>media(x,false)).join('')}</div>`:media(q,!film)
    const len=q.label.length
    $('#prompt').innerHTML=`${photo}<div class="question">
      <p>${prompts[q.type]}</p>
      <h3 class="${len>38?'xl':len>23?'long':''}">${title}${film?'':` <small>${q.year}</small>`}</h3>
      <div class="progress"></div></div>`
  }
  const n=s.left,found=s.total-n
  const meter=$('.progress')
  if(film){
    if(first)meter.innerHTML='<span class="reel-count"></span><span class="film-track" aria-hidden="true"><i></i></span>'
    $('.reel-count').textContent=found+' / '+s.total+' films trouvés'
    $('.film-track i').style.transform='scaleX('+(found/s.total)+')'
  }else{
    meter.innerHTML=`<span class="stars" aria-label="${found} sur ${s.total}">${Array.from({length:s.total},(_,i)=>`<i class="${i<found?'lit':''}">★</i>`).join('')}</span>
      <span>${n} ${n===1?'rôle principal':'rôles principaux'} à trouver</span>`
  }
  const recent=s.answers.at(-1)
  $('#submitted').innerHTML=recent?`<div class="latest">
    ${media(recent,film)}
    <div><small>${nameOf(player(recent.who))} ${recent.main&&!film?'★':'✓'}${recent.director?' · Réalisation':''}</small><b>${pretty(recent.label)}</b></div>
    <button class="log" data-do="history" aria-label="Voir les réponses validées">${icon('book')}${s.answers.length}</button>
    </div>`:`<span class="reward">${icon('heart')} ${film?'+1 vie si tu complètes la liste':'+1 vie pour la dernière étoile'}</span>`
  const canAnswer=own()
  answer.disabled=!canAnswer
  answer.placeholder=canAnswer?(film?'Écris le titre du film…':'Écris un nom…'):player(s.active).name+' réfléchit…'
  $('#send').disabled=!canAnswer
  $('#answer-form').classList.toggle('watch',!canAnswer)
  if(canAnswer)focusAnswer()
  else answer.blur()
  announce((recent?recent.label+' ! ':'')+(canAnswer?'À toi de jouer. ':whose(player(s.active))+player(s.active).name+'. ')+prompts[q.type]+' '+q.label)
}
function historyList(source=state){
  reviewRound=source
  const {answers,question,missed}=source
  const films=question.type!=='actor'
  const choices=podium?[...(state.rounds||[]),state]:[]
  const row=(item,found)=>`<li>${media(item,films)}<div><b>${pretty(item.label)}</b>
    <p>${found?nameOf(player(item.who))+(item.main&&!films?' · ★':' · ✓')+(item.director?' · Réalisation':''):'Non trouvé'}</p></div></li>`
  showModal('history',podium?'Récap des manches':'Réponses de la manche',`
    ${choices.length>1?`<select class="field" id="review-round" aria-label="Manche à revoir">${choices.map((r,i)=>`<option value="${i}" ${r.round===source.round?'selected':''}>${r.round} · ${pretty(r.question.label)}</option>`).join('')}</select>`:''}
    <p class="lead">${pretty(question.label)} · ${answers.length} réponse${plural(answers.length)}</p>
    <ul class="entries" tabindex="0" aria-label="Liste des réponses">${[...answers].reverse().map(x=>row(x,true)).join('')}${missed?.map(x=>row(x,false)).join('')||''}</ul>
    ${!missed&&!answers.length?'<p>La première réponse reste à trouver !</p>':''}
    <button class="ghost" data-do="close">Retour</button>`)
  $('#review-round')?.addEventListener('change',e=>{
    historyList(choices[Number(e.target.value)])
    $('#review-round')?.focus()
  })
}
function focusAnswer(){
  if(!dialog.open&&own()&&!answer.disabled&&matchMedia('(pointer: fine)').matches)answer.focus({preventScroll:true})
}
function clock(){
  if(!state)return
  const s=state
  if(s.phase==='result'){
    if(podium)return
    const time=now(),left=Math.max(0,s.resumeAt-time)
    const value=$('.auto-round b')
    if(value){
      const seconds=String(Math.ceil(left/1000))
      if(value.textContent!==seconds)value.textContent=seconds
      $('.auto-line i').style.transform='scaleX('+Math.min(1,left/intermission)+')'
    }
    if(!left){
      if(value)value.parentElement.textContent='C’est parti !'
      if(s.winner){closeModal();winner()}
      else if(room.local){if(!document.hidden)room.sync()}
      else if(!room.syncing&&!room.failures&&time>=nextTick){nextTick=time+550;room.sync()}
    }
    return
  }
  if(s.phase!=='play'||s.pausedAt)return
  const time=now(),remain=s.deadline-time
  const ratio=Math.max(0,Math.min(1,remain/(s.deadline-s.starts)))
  $('.fuse-track i').style.transform='scaleX('+ratio+')'
  if(time<s.starts){
    const sec=Math.min(3,Math.ceil((s.starts-time)/1000))
    if(sec!==count){
      count=sec
      $('#live').hidden=true
      let counter=$('#count')
      if(!counter){
        counter=document.createElement('div')
        counter.id='count'
        counter.className='count'
        $('#live').before(counter)
      }
      const text=s.round===1?String(sec):'GO !'
      counter.innerHTML=`<span>${text}</span>`
      if(s.round===1)sound.count()
      announce(text)
    }
    return
  }
  if(!live){
    live=true
    $('#count')?.remove()
    $('#live').hidden=false
    if(count)sound.count(true)
    count=0
    turn()
    nextTick=time+520
  }
  if(remain<=0){
    answer.disabled=true
    $('#send').disabled=true
    if(room.local)room.sync()
    else if(!room.syncing&&time>nextTick){nextTick=time+600;room.sync()}
    return
  }
  const urgent=ratio<.22
  document.body.classList.toggle('hot',urgent)
  if(time>=nextTick){
    if(!document.hidden)sound.tick(odd=!odd,urgent)
    nextTick=time+180+Math.pow(ratio,.69)*700
  }
}
function feedback(message){
  const line=$('#feedback')
  line.textContent=message
  if(!message)return
  scene?.tease()
  sound.skip()
  if(!settings.reduce)$('#answer-form').animate([0,-6,5,-4,4,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:225})
  answer.select()
}
async function submit(e){
  e.preventDefault()
  sound.unlock()
  if(!live||!own()||requestInFlight||state.pausedAt||answer.disabled)return
  const text=answer.value.trim(),turn=state.turn,session=room
  if(!text)return feedback('Écris une réponse !')
  feedback('')
  requestInFlight=true
  $('#send').setAttribute('aria-busy','true')
  try{await session.send({action:'answer',turn,text})}
  catch(e){
    if(session===room&&state?.turn===turn){
      feedback(e.message)
      if(!session.local&&[409,403].includes(e.status))session.sync()
    }
  }finally{
    requestInFlight=false
    $('#send').removeAttribute('aria-busy')
    if(state?.phase==='play'&&!state.pausedAt&&live)focusAnswer()
  }
}

function showResult(){
  const s=state
  podium=false
  const p=player(s.event.who)
  const boom=s.event.kind==='boom',bonus=s.event.kind==='bonus'
  const headline=p.name+(boom?(p.hp?' perd une vie !':' perd sa dernière vie !'):bonus?' gagne une vie !':' a quitté la salle.')
  const last=s.answers.at(-1),film=s.question.type!=='actor'
  const sample=s.missed.slice(0,3)
  nextTick=0
  view('result')
  $('#count')?.remove()
  $('#result').innerHTML=`<div class="result-frame outcome" ${tint(p)}>
    <h2 class="round-label">Manche ${s.round}</h2>
    <div class="cinematic"></div>
    <div class="verdict">
      <h3>${pretty(headline)}</h3>
      ${bonus||boom?hearts(p.hp,s.settings.lives):''}
    </div>
    <div class="recap">
      <div class="recap-name">${pretty(s.question.label)}</div>
      ${bonus?`<div class="last-star">${media(last,film)}<div><small>★ ${film?'Dernier film':'Dernière étoile'}</small><b>${pretty(last.label)}</b></div></div>`:
        `<p>${s.missed.length>3?'Tu pouvais aussi dire…':s.missed.length?'Il manquait…':'Défi terminé'}</p><div class="missed">${sample.map(m=>`<div>${media(m,film)}<span>${pretty(m.label)}</span></div>`).join('')}</div>`}
    </div>
    <div class="result-actions"></div>
  </div>`
  $('.cinematic').append(stage)
  animateTurn(p,boom?'boom':bonus?'bonus':'winner')
  resultAction()
  if(now()-s.event.at<2700){
    if(boom){
      sound.boom()
      vibrate([130,60,220])
      fx.burst('boom',stage)
      if(!settings.reduce)$('#result').animate([0,5,-8,6,-5,2,0].map((x,i)=>({transform:'translate('+x+'px,'+(i%2?-x:x)+'px)'})),{duration:420})
    }else if(bonus){sound.win();fx.burst('win',stage)}
  }
  announce(headline)
}
function resultAction(){
  const s=state
  const wrap=$('.result-actions')
  if(!wrap)return
  if(podium){
    wrap.innerHTML=room.local?`<button class="cta" data-do="play">${icon('refresh')}Rejouer</button><button class="quiet" data-do="home">Changer de joueurs</button>`:
      isHost()?`<button class="cta" data-do="reopen">${icon('refresh')}Retour à la salle</button>`:'<p>En attente du retour à la salle…</p>'
    wrap.innerHTML+=`<button class="quiet" data-do="history">${icon('book')}Revoir les manches</button>`
  }else{
    wrap.innerHTML=`<div class="auto-round"><span>${s.winner?'Podium':'Manche '+(s.round+1)} dans <b>${Math.max(0,Math.ceil((s.resumeAt-now())/1000))}</b> s</span>
      <div class="auto-line" aria-hidden="true"><i></i></div></div>`
  }
}
function winner(){
  const s=state,p=player(s.winner)
  podium=true
  sound.win()
  fx.burst('win')
  const ordered=[p,...s.order.map(player)]
  $('#result').innerHTML=`<div class="result-frame final" ${tint(p)}>
    <div class="cinematic">${icon('crown')}</div>
    <h2 class="win-title">${nameOf(p)} gagne !</h2>
    <p class="lead">${s.round} manche${plural(s.round)} jouée${plural(s.round)}</p>
    <ol class="ranking">${ordered.map((x,i)=>`<li><b>${i+1}</b>${picture(skins[x.skin][0])}<span class="name">${nameOf(x)}</span><span>${x.points} réponse${plural(x.points)}</span></li>`).join('')}</ol>
    <div class="result-actions"></div></div>`
  $('.cinematic').append(stage)
  animateTurn(p,'winner')
  resultAction()
  announce(p.name+' remporte la partie !')
}
document.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-do]')
  if(!btn||btn.disabled||btn.closest('[hidden]'))return
  const {do:cmd,id,mode,key,val}=btn.dataset
  sound.unlock()
  if(!['sound','play','start'].includes(cmd))sound.tap()
  try{
    switch(cmd){
    case 'rules':rules();break
    case 'sound':
      settings.sound=!settings.sound
      sound.toggle(settings.sound)
      sound.tap()
      soundButton()
      save()
      break
    case 'fullscreen':
      try{
        if(document.fullscreenElement)await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch {announce('Plein écran indisponible sur cet appareil.')}
      break
    case 'settings':settingsModal();break
    case 'setting':pendingSettings[key]=key==='lives'?Number(val):val;updateSettings();break
    case 'apply':
      for(const field of dialog.querySelectorAll('input[data-setting]'))pendingSettings[field.dataset.setting]=field.checked

      if(state?.phase==='lobby')await room.send({action:'options',options:options(pendingSettings)})
      settings=pendingSettings
      sound.toggle(settings.sound)
      if(settings.reduce)fx.clear()
      save()
      closeModal()
      renderLobby()
      break
    case 'mode':
      settings.mode=mode
      renderLobby()
      save()
      if(!settings.reduce)btn.querySelector('img').animate([{scale:1,rotate:'0deg'},{scale:1.16,rotate:'-11deg',offset:.4},{scale:1,rotate:'0deg'}],{duration:380})
      break
    case 'edit':edit(Number(id));break
    case 'add':if(players.length<skins.length)edit(players.length);break
    case 'pick':selected=Number(id);updateSkin();break
    case 'remove':
      if(players.length>2){players.splice(editing,1);save();renderLobby();closeModal()}
      break

    case 'about':about();break
    case 'close':dismiss();break
    case 'local':case 'online':local=cmd==='local';renderLobby();break
    case 'skin':
      profile.skin=Number(id)
      for(const b of document.querySelectorAll('.skin'))b.setAttribute('aria-pressed',Number(b.dataset.id)===profile.skin)
      save()
      fx.burst('mini',btn)
      break
    case 'create':identify(false);break
    case 'join':identify(true);break
    case 'reconnect':closeModal();invitation();break
    case 'copy':await copyLink();break
    case 'tease':
      scene?.tease()
      sound.tease()
      fx.burst('mini',stage)
      break
    case 'kick':{
      const p=player(Number(id))
      if(p)showModal('kick','Retirer un joueur ?',`<p>${nameOf(p)} quittera la salle.</p><button class="cta" data-do="confirm-kick" data-id="${id}">Retirer</button><button class="quiet" data-do="close">Annuler</button>`)
      break
    }
    case 'confirm-kick':await room.send({action:'kick',member:Number(id)});closeModal();break
    case 'play':await playLocal();break
    case 'start':
      btn.disabled=true
      try{await room.send({action:cmd,turn:state.turn})}finally{btn.disabled=false}
      break
    case 'reopen':await room.send({action:'lobby'});break
    case 'pause':await pause();break
    case 'credit':credit(id);break
    case 'history':historyList();break
    case 'quit':confirmQuit();break
    case 'home':
      if(!room||state?.winner)await leaveRoom()
      else confirmQuit()
      break
    case 'leave':btn.disabled=true;await leaveRoom();break
    }
  }catch(e){if(dialog.open)closeModal();toast(e.message)}
})
async function leaveRoom(){
  const session=room
  if(session&&!session.local){
    try{await session.send({action:'leave'})}
    catch{if(session===room){home('Salle quittée. Connexion au serveur interrompue.');return}}
  }
  if(session===room)home()
}
dialog.addEventListener('submit',e=>{
  e.preventDefault()
  sound.unlock()
  if(modal==='edit'){sound.tap();savePlayer();return}
  if(!['create','join'].includes(modal))return
  const code=$('#room-code')?.value.trim().toUpperCase()||''
  const name=$('#player-name').value.trim().replace(/[\p{C}<>]/gu,'')
  if(modal==='join'&&!/^[A-Z2-9]{5}$/.test(code)){
    $('#error').textContent='Entre les cinq caractères du code.'
    $('#room-code').focus()
    return
  }
  if(!name){$('#error').textContent='Entre ton pseudo.';return}
  profile.name=name
  connect(code)
})
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
dialog.addEventListener('click',e=>{if(e.target===dialog&&modal!=='pause')dismiss()})
$('#answer-form').addEventListener('submit',submit)
answer.addEventListener('input',()=>feedback(''))
function viewport(){
  const typing=window.visualViewport&&window.visualViewport.height<window.innerHeight*.76&&document.activeElement===answer
  document.body.classList.toggle('typing',!!typing)
  if(typing){
    document.body.style.setProperty('--visible',window.visualViewport.height+'px')
    window.scrollTo(0,0)
  }
}
answer.addEventListener('blur',viewport)
window.visualViewport?.addEventListener('resize',viewport)
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||dialog.open)return
  if(state&&!sound.ctx)sound.unlock()
  if(e.key==='Escape'&&state?.phase==='play'){e.preventDefault();pause()}
})
document.addEventListener('pointerdown',()=>{if(state&&!sound.ctx)sound.unlock()},{passive:true})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(room?.local&&state?.phase==='play'&&!state.pausedAt){closeModal();pause()}
    releaseScreen()
  } else {
    if(room&&!room.local)room.sync()
    if(state?.phase==='play'&&!state.pausedAt)holdScreen()
    clock()
  }
})
window.addEventListener('online',()=>room?.sync())
window.addEventListener('hashchange',invitation)
document.addEventListener('fullscreenchange',fullscreenButton)
for(const element of document.querySelectorAll('[data-icon]'))element.innerHTML=icon(element.dataset.icon)
decorate()
fullscreenButton()
renderLobby()
loadStage()
invitation()
setInterval(clock,60)

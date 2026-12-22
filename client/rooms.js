import {catalog,createGame,enter,advance,command,project} from './engine.js'

export class SharedScreen{
  constructor(onState){
    this.render=onState
    this.local=true
  }
  async open(options,players){
    const res=await fetch('./bank.json')
    if(!res.ok)throw Error('Catalogue indisponible.')
    this.bank=catalog(await res.json())
    this.s=createGame(options)
    for(const p of players)enter(this.s,p)
    await this.send({action:'start'})
  }
  sync(){
    if(!this.s)return
    if(advance(this.s,Date.now(),this.bank))this.emit()
  }
  emit(){
    const s=this.s
    this.render(project(s,this.bank,s.active||s.host,Date.now()),0)
  }
  async send(input){
    const now=Date.now(),s=this.s
    if(!s)return
    if(advance(s,now,this.bank)){this.emit();return}
    const id=input.action==='answer'?s.active:s.host
    command(s,this.bank,id,input,now,Math.random,true)
    this.emit()
  }
  stop(){this.s=null}
}

export class Online{
  constructor(render,status,exit){
    this.render=render
    this.status=status
    this.exit=exit
    this.token=crypto.randomUUID().replaceAll('-','')
    this.revision=0
    this.best=Infinity
    this.offset=0
    this.poll=0
    this.failures=0
    this.active=false
    this.local=false
    this.closed=false
  }
  async request(input){
    const start=Date.now()
    const control=new AbortController()
    const timer=setTimeout(()=>control.abort(),8000)
    try{
      const payload={...input,code:this.code,token:this.token}
      const res=await fetch('./api/game',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload),signal:control.signal,cache:'no-store'
      })
      const data=await res.json()
      const end=Date.now()
      if(!res.ok)throw Object.assign(Error(data.error||'Connexion interrompue.'),{status:res.status})
      const rtt=end-start
      if(data.now&&rtt<=this.best+150){
        this.best=Math.min(this.best,rtt)
        const offset=data.now-(start+end)/2
        this.offset=this.calibrated?.72*this.offset+.28*offset:offset
        this.calibrated=true
      }
      return data
    }catch(error){
      if(error.status)throw error
      throw Error('Connexion interrompue. Réessaie.')
    }finally{clearTimeout(timer)}
  }
  async open(options,profile,code='',token=''){
    this.code=code
    if(token)this.token=token
    const data=await this.request({action:token?'sync':code?'join':'create',options,profile})
    if(this.closed)return
    this.code=data.code
    try{sessionStorage.setItem('cineboom:'+this.code,this.token)}catch{}
    history.replaceState(null,'','#'+this.code)
    this.accept(data)
    this.schedule()
  }
  accept(data){
    if(this.closed||data.departed||data.revision<this.revision)return
    this.failures=0
    this.status('')
    if(data.same)return
    this.revision=data.revision
    this.active=data.phase==='play'||(data.phase==='result'&&!data.winner)
    this.render(data,this.offset)
  }
  async send(input){
    const data=await this.request(input)
    if(data.departed){this.stop(true);return}
    this.accept(data)
    this.schedule()
  }
  schedule(){
    clearTimeout(this.poll)
    if(this.closed)return
    const delay=document.hidden?6000:this.failures?Math.min(6000,this.failures*1200):this.active?470:1050
    this.poll=setTimeout(()=>this.sync(),delay)
  }
  async sync(){
    if(this.closed||!this.code||this.syncing)return
    this.syncing=true
    try{this.accept(await this.request({action:'sync',revision:this.revision}))}
    catch(e){
      if(this.closed)return
      if([403,404].includes(e.status)){
        this.stop(true)
        this.exit(e.message)
        return
      }
      this.failures++
      this.status('Reconnexion en cours…')
    }finally{
      this.syncing=false
      this.schedule()
    }
  }
  stop(forget=false){
    this.closed=true
    clearTimeout(this.poll)
    if(forget&&this.code){try{sessionStorage.removeItem('cineboom:'+this.code)}catch{}}
  }
}

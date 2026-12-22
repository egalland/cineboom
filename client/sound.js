// Sons synthétisés au moment du jeu. Aucun échantillon ni accès au micro.
export class Sound {
  constructor(enabled) { this.enabled = enabled }
  unlock() {
    if (!this.enabled) return
    try {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio) return
        const c = this.ctx = new Audio()
        this.bus = c.createGain()
        this.bus.gain.value = .61
        const limiter = c.createDynamicsCompressor()
        limiter.threshold.value = -16
        limiter.ratio.value = 6
        limiter.attack.value = .002
        this.bus.connect(limiter).connect(c.destination)
        this.buffer = c.createBuffer(1, Math.ceil(1.8*c.sampleRate), c.sampleRate)
        const channel = this.buffer.getChannelData(0)
        for(let i=0;i<channel.length;i++) channel[i] = Math.random()*2 - 1
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(()=>{})
    } catch { this.enabled = false }
  }
  toggle(on) {
    this.enabled = on
    if (on) this.unlock()
    if (this.bus) this.bus.gain.setTargetAtTime(on ? .61 : 0, this.ctx.currentTime,.009)
  }
  envelope(input,t,dur,gain,attack) {
    const amp = this.ctx.createGain()
    amp.gain.setValueAtTime(.0001,t)
    amp.gain.exponentialRampToValueAtTime(gain,t+attack)
    amp.gain.exponentialRampToValueAtTime(.0001,t+dur)
    input.connect(amp).connect(this.bus)
  }
  note(start, end, dur, gain, delay=0, type='sine', attack=.004) {
    if (!this.enabled || !this.ctx) return
    const c=this.ctx, osc=c.createOscillator(), t=c.currentTime+delay
    osc.type=type
    osc.frequency.setValueAtTime(start,t)
    osc.frequency.exponentialRampToValueAtTime(end,t+dur)
    this.envelope(osc,t,dur,gain,attack)
    osc.start(t)
    osc.stop(t+dur+.01)
  }
  noise(start, end, dur, gain, delay=0, filter='bandpass', attack=.005) {
    if (!this.enabled || !this.ctx) return
    const c=this.ctx, src=c.createBufferSource(), tone=c.createBiquadFilter(), t=c.currentTime+delay
    src.buffer=this.buffer
    tone.type=filter
    tone.frequency.setValueAtTime(start,t)
    tone.frequency.exponentialRampToValueAtTime(end,t+dur)
    tone.Q.value=1.1
    this.envelope(tone,t,dur,gain,attack)
    src.connect(tone)
    src.start(t)
    src.stop(t+dur+.01)
  }
  tap() {
    this.note(580,940,.11,.14)
    this.note(970,1318,.10,.08,.048)
  }
  count(high=false) {
    const hz=high?880:440
    this.note(hz,hz,high?.38:.18,.21,0,'triangle')
    this.note(hz*2,hz*2,.24,.055)
  }
  tick(odd,urgent) {
    const f=(odd?1380:925)*(urgent?1.18:1)
    this.noise(3800,1580,.055,urgent?.24:.16)
    this.note(f,f*.62,.074,urgent?.128:.084,0,'triangle',.001)
    if(urgent) this.note(140,67,.19,.12)
  }
  pass() {
    this.noise(350,4800,.36,.33,0,'bandpass',.075)
    this.note(340,960,.16,.12,.02)
    this.note(720,840,.19,.14,.15)
    this.note(1080,1100,.22,.11,.205)
  }
  skip() {
    this.note(530,165,.23,.17,0,'triangle')
    this.noise(2900,390,.26,.12)
  }
  tease() {
    this.note(155,352,.102,.136,0,'triangle')
    this.note(232,144,.157,.128,.108,'triangle')
    this.noise(1100,380,.16,.07,.07)
  }
  boom() {
    this.noise(4300,100,.46,.74,0,'lowpass')
    this.noise(1350,55,1.58,.96,.04,'lowpass',.06)
    this.note(160,34,.81,.72)
    this.note(88,26,1.4,.58,.04,'triangle',.035)
    for(let i=0;i<8;i++) this.noise(3300+Math.random()*2400,610,.09,.13,.18+i*.068)
  }
  win() {
    ;[523,659,784,1046,988,1175,1319].forEach((f,i)=>{
      this.note(f*.996,f,i===6?.9:.42,.18,i*.104,'triangle',.01)
      this.note(f/2,f/2,.58,.11,i*.104)
    })
  }
}

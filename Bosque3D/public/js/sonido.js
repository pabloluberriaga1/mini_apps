import {$} from './util.js';
/* ===== sonido ambiente sintetizado (viento, pájaros, grillos, pasos) ===== */
let esNoche=()=>false;
export const setNoche=f=>{esNoche=f;};
let AC=null,master=null,soundOn=false,noiseB=null,rainG=null,rainOn=false,aguaG=null,fuegoK=0,aguaK=0,musica=null;
export const sonidoActivo=()=>soundOn;
/* cercanía (0..1) a una fogata y a un lago: suben el crepitar y el agua */
export function setCerca(f,a){fuegoK=f;aguaK=a;if(aguaG)aguaG.gain.setTargetAtTime(a*.3,AC.currentTime,.4);}
/* música opcional: si existe assets/musica/ambiente.mp3 suena suave junto con el sonido */
fetch('assets/musica/ambiente.mp3',{method:'HEAD'}).then(r=>{if(r.ok&&/audio|mpeg|octet/i.test(r.headers.get('content-type')||'audio')){musica=new Audio('assets/musica/ambiente.mp3');musica.loop=true;musica.volume=.22;if(soundOn)musica.play().catch(()=>{});}}).catch(()=>{});
/* lluvia: ruido blanco filtrado; se activa desde el botón de clima aunque el audio aún no haya arrancado */
export function setLluvia(on){rainOn=on;if(rainG)rainG.gain.setTargetAtTime(on?.28:0,AC.currentTime,.6);}
function initAudio(){
  AC=new (window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=0;master.connect(AC.destination);
  const len=AC.sampleRate*4,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);let last=0;
  for(let i=0;i<len;i++){last=(last+.02*(Math.random()*2-1))/1.02;d[i]=last*3.5;}
  const src=AC.createBufferSource();src.buffer=buf;src.loop=true;
  const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;
  const wg=AC.createGain();wg.gain.value=.4;src.connect(lp).connect(wg).connect(master);src.start();
  const lfo=AC.createOscillator(),lg=AC.createGain();lfo.frequency.value=.08;lg.gain.value=.25;lfo.connect(lg).connect(wg.gain);lfo.start();
  const rb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),rd=rb.getChannelData(0);for(let i=0;i<rd.length;i++)rd[i]=Math.random()*2-1;
  const rs=AC.createBufferSource();rs.buffer=rb;rs.loop=true;const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=1400;
  rainG=AC.createGain();rainG.gain.value=rainOn?.28:0;rs.connect(hp).connect(rainG).connect(master);rs.start();
  const ab=AC.createBuffer(1,AC.sampleRate*3,AC.sampleRate),ad=ab.getChannelData(0);let al=0;for(let i=0;i<ad.length;i++){al=(al+.06*(Math.random()*2-1))/1.06;ad[i]=al*4;}
  const as=AC.createBufferSource();as.buffer=ab;as.loop=true;const abp=AC.createBiquadFilter();abp.type='bandpass';abp.frequency.value=650;abp.Q.value=.5;
  aguaG=AC.createGain();aguaG.gain.value=aguaK*.3;as.connect(abp).connect(aguaG).connect(master);as.start();
  noiseB=AC.createBuffer(1,AC.sampleRate*.15,AC.sampleRate);const nd=noiseB.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=(Math.random()*2-1)*(1-i/nd.length);
  setInterval(()=>{if(!soundOn||fuegoK<.05||Math.random()>.55*fuegoK+.1)return;   // chasquidos de la fogata
    const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=noiseB;s.playbackRate.value=2+Math.random()*3;f.type='highpass';f.frequency.value=1800;
    g.gain.value=.16*fuegoK*Math.random();s.connect(f).connect(g).connect(master);s.start();s.stop(AC.currentTime+.07);},130);
  setInterval(()=>{if(!soundOn)return;const n=esNoche();if(!n&&!rainOn&&Math.random()<.2)chirp();if(n&&Math.random()<.4)cricket();},400);
}
function out(){if(AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=Math.random()*1.6-.8;p.connect(master);return p;}return master;}
function chirp(){
  const t=AC.currentTime,o2=out(),n=2+Math.floor(Math.random()*4),f=2300+Math.random()*2200,gap=.08+Math.random()*.07;
  for(let i=0;i<n;i++){const o=AC.createOscillator(),g=AC.createGain(),t0=t+i*gap;
    o.frequency.setValueAtTime(f*(1+Math.random()*.12),t0);o.frequency.exponentialRampToValueAtTime(f*(1.2+Math.random()*.4),t0+.07);
    g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.035,t0+.012);g.gain.exponentialRampToValueAtTime(.0001,t0+.09);
    o.connect(g).connect(o2);o.start(t0);o.stop(t0+.1);}
}
function cricket(){
  const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.frequency.value=4200+Math.random()*600;g.gain.value=0;
  for(let k=0;k<3;k++)for(let i=0;i<4;i++){const t0=t+k*.3+i*.042;g.gain.setValueAtTime(.014,t0);g.gain.setValueAtTime(0,t0+.022);}
  o.connect(g).connect(out());o.start(t);o.stop(t+1);
}
function step(){
  if(!soundOn)return;const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();
  s.buffer=noiseB;s.playbackRate.value=.8+Math.random()*.4;f.type='bandpass';f.frequency.value=450+Math.random()*250;f.Q.value=.9;g.gain.value=.22;
  s.connect(f).connect(g).connect(master);s.start();
}
$('#bSound').addEventListener('click',()=>{
  try{if(!AC)initAudio();AC.resume();}catch(e){return;}
  soundOn=!soundOn;master.gain.setTargetAtTime(soundOn?.8:0,AC.currentTime,.3);
  if(musica){if(soundOn)musica.play().catch(()=>{});else musica.pause();}
  $('#bSound').classList.toggle('on',soundOn);$('#bSound').textContent=soundOn?'Sonido: sí':'Sonido';
});
export {step};

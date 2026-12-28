/* ===== calidad gráfica =====
   Tres niveles: alta, media y baja. Por defecto: compu → alta, celular → media (sombras y mejor resolución;
   la resolución adaptativa de main.js la baja sola si los cuadros por segundo caen).
   Se cambia con el botón "Calidad" (cicla) o con ?q=alta|media|baja (se recuerda); ?low=1 es baja y ?low=0 vuelve al valor por defecto. */
export const isTouch=matchMedia('(pointer:coarse)').matches;
/* movimiento reducido (accesibilidad): sin balanceo de cámara ni giro automático del fondo */
export const REDUCE=matchMedia('(prefers-reduced-motion:reduce)').matches;

const NIVELES={
  alta:{aa:true, prMax:1.25,sombras:true, sombraTam:1024,sombraRadio:32,
        terrenoSeg:170,fondo:800,relleno:260,pasto:14000,flores:200,piedras:140,luciernagas:180,hojas:140,
        cerca:220,cercaRadio:50,aves:12,mariposas:36,lluvia:700,luces:2,humo:90},
  media:{aa:true,prMax:2,   sombras:true, sombraTam:1024,sombraRadio:26,
        terrenoSeg:150,fondo:560,relleno:190,pasto:11000,flores:150,piedras:100,luciernagas:140,hojas:100,
        cerca:130,cercaRadio:42,aves:8, mariposas:24,lluvia:450,luces:0,humo:60},
  baja:{aa:false,prMax:1,   sombras:false,sombraTam:1024,sombraRadio:32,
        terrenoSeg:110,fondo:380,relleno:120,pasto:9000, flores:90, piedras:70, luciernagas:90, hojas:70,
        cerca:70,cercaRadio:34,aves:5, mariposas:14,lluvia:250,luces:0,humo:30},
};
const ORDEN=['alta','media','baja'];

const par=new URLSearchParams(location.search),pq=par.get('q'),pl=par.get('low');
if(pq&&NIVELES[pq])localStorage.setItem('bosqueNivel',pq);
else if(pl!==null){if(pl==='0')localStorage.removeItem('bosqueNivel');else localStorage.setItem('bosqueNivel','baja');}
let nivel=localStorage.getItem('bosqueNivel');
if(!NIVELES[nivel])nivel=localStorage.getItem('bosqueLow')==='1'?'baja':(isTouch?'media':'alta');   // 'bosqueLow': clave de versiones anteriores

export const LOW=nivel==='baja';
export const Q=Object.assign({},NIVELES[nivel]);
export const nombreNivel=nivel;

export function alternarCalidad(){
  localStorage.setItem('bosqueNivel',ORDEN[(ORDEN.indexOf(nivel)+1)%ORDEN.length]);
  localStorage.removeItem('bosqueLow');
  location.reload();
}

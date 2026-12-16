/* ===== mobiliario del mundo: bancas, troncos, fogata, mirador e hitos de año ===== */
import {paint,merge,jitter} from './arboles.js';
import {rngOf,col} from './util.js';

const box=(w,h,d,x,y,z,c,rng)=>paint(new THREE.BoxGeometry(w,h,d).translate(x,y,z),c,rng,.35);

/* banca de madera: el asiento queda a 0,48 de altura y el frente mira hacia +z */
export function geoBanca(){
  const rng=rngOf(11),w=col(0x8a5a2b),d=col(0x5e3a1a);
  return merge([
    box(1.6,.08,.46,0,.48,0,w,rng),box(1.6,.38,.06,0,.86,-.22,w,rng),
    box(.08,.48,.4,-.7,.24,0,d,rng),box(.08,.48,.4,.7,.24,0,d,rng),
    box(.08,.5,.08,-.7,.65,-.22,d,rng),box(.08,.5,.08,.7,.65,-.22,d,rng)]);
}

/* tronco tumbado como asiento (tope a 0,48) */
export function geoTronco(){
  const rng=rngOf(12),g=new THREE.CylinderGeometry(.24,.24,1.5,8).rotateZ(Math.PI/2).translate(0,.24,0);
  jitter(g,.04,rng);return merge([paint(g,col(0x7a5a3a),rng,.4)]);
}

/* fogata: círculo de piedras y leños (la llama se arma aparte, animada) */
export function geoFogata(){
  const rng=rngOf(13),P=[];
  for(let i=0;i<9;i++){const a=i/9*6.28,g=new THREE.IcosahedronGeometry(.17,0);jitter(g,.07,rng);g.translate(Math.cos(a)*.58,.09,Math.sin(a)*.58);P.push(paint(g,col(0x8c8a84),rng,.5));}
  for(let i=0;i<3;i++){const g=new THREE.CylinderGeometry(.07,.09,.9,6).rotateZ(Math.PI/2).rotateY(i*1.05).translate(0,.18,0);P.push(paint(g,col(0x4a3220),rng,.3));}
  return merge(P);
}

/* plataforma del mirador (lado 9) con barandas; la cara superior queda en y≈0,2 */
export function geoMirador(){
  const rng=rngOf(14),w=col(0x9a6b3a),d=col(0x5e3a1a),P=[box(9,.3,9,0,.05,0,w,rng)];
  for(const s of[-1,1])for(let k=-4;k<=4;k+=2){
    P.push(box(.12,1,.12,k,.7,s*4.4,d,rng),box(.12,1,.12,s*4.4,.7,k,d,rng));}
  for(const s of[-1,1]){P.push(box(9,.08,.08,0,1.15,s*4.4,w,rng),box(.08,.08,9,s*4.4,1.15,0,w,rng));}
  return merge(P);
}

/* piedras que bordean el estanque */
export function geoBordeEstanque(r){
  const rng=rngOf(15),P=[];
  for(let i=0;i<16;i++){const a=i/16*6.28,g=new THREE.IcosahedronGeometry(.22+rng()*.1,0);jitter(g,.1,rng);g.scale(1,.7,1);g.translate(Math.cos(a)*r,.08,Math.sin(a)*r);P.push(paint(g,col(0x8f8d86),rng,.5));}
  return merge(P);
}

/* piedras sueltas sobre la orilla de un lago (con claros); `r` es el radio donde termina el agua.
   Las posiciones salen con el terreno ya aplicado (H), así que la malla va en coordenadas de mundo. */
export function geoOrilla(cx,cz,r,H,seed=21){
  const rng=rngOf(seed),P=[],n=Math.max(8,Math.round(r*6));
  for(let i=0;i<n;i++){
    if(rng()<.22)continue;
    const a=i/n*6.283+(rng()-.5)*.3,rr=r*(1.03+rng()*.12),x=cx+Math.cos(a)*rr,z=cz+Math.sin(a)*rr;
    const g=new THREE.IcosahedronGeometry(.18+rng()*.22,0);jitter(g,.1,rng);g.scale(1,.7,1);g.translate(x,H(x,z)+.04,z);
    P.push(paint(g,col(0x8f8d86),rng,.5));
  }
  if(!P.length){const g=new THREE.IcosahedronGeometry(.25,0);g.translate(cx+r,H(cx+r,cz),cz);P.push(paint(g,col(0x8f8d86),rng,.5));}
  return merge(P);
}

/* muelle de madera: nace en z=0 (orilla) y avanza hacia +z sobre el agua */
export function geoMuelle(){
  const rng=rngOf(17),w=col(0x9a6b3a),d=col(0x5e3a1a),P=[];
  for(let i=0;i<9;i++)P.push(box(1.3,.07,.34,0,0,.2+i*.38,w,rng));
  for(const sx of[-.6,.6])for(const z of[.3,1.7,3.1])P.push(box(.1,1.2,.1,sx,-.5,z,d,rng));
  return merge(P);
}

/* farol del camino: poste (la luz se dibuja aparte, solo de noche) */
export function geoFarol(){
  const rng=rngOf(18);
  return merge([paint(new THREE.CylinderGeometry(.05,.07,2.2,6).translate(0,1.1,0),col(0x3a3a3f),rng,.2),
    paint(new THREE.BoxGeometry(.3,.06,.3).translate(0,2.25,0),col(0x3a3a3f),rng,.2)]);
}

/* telescopio de pie para mirar el bosque desde la baranda (el frente mira hacia +z) */
export function geoTelescopio(){
  const rng=rngOf(23),metal=col(0x3e5560),laton=col(0xc9a23c);
  const base=paint(new THREE.CylinderGeometry(.22,.26,.08,10).translate(0,.04,0),metal,rng,.25);
  const pie=paint(new THREE.CylinderGeometry(.06,.1,1.1,8).translate(0,.55,0),metal,rng,.25);
  const tubo=paint(new THREE.CylinderGeometry(.09,.12,.9,10).rotateX(Math.PI/2).rotateX(-.28).translate(0,1.2,.3),laton,rng,.25);
  const ocular=paint(new THREE.CylinderGeometry(.06,.06,.16,8).rotateX(Math.PI/2).rotateX(-.28).translate(0,1.09,-.2),metal,rng,.25);
  return merge([base,pie,tubo,ocular]);
}

/* mástil con banderín verde */
export function geoBandera(){
  const rng=rngOf(24);
  return merge([paint(new THREE.CylinderGeometry(.04,.05,3.4,6).translate(0,1.7,0),col(0xe8e2d0),rng,.2),
    paint(new THREE.SphereGeometry(.09,6,4).translate(0,3.45,0),col(0xffb703),rng,.1),
    box(.9,.55,.02,.47,3.05,0,col(0x3b7a4a),rng)]);
}

/* hito de año: poste alto con un cartel que siempre mira a la cámara (se lee desde lejos) */
export function crearHitoAnio(titulo,sub,mat){
  const grp=new THREE.Group(),rng=rngOf(16);
  const pole=paint(new THREE.CylinderGeometry(.12,.2,13,6).translate(0,6.5,0),col(0x6b4420),rng,.3);
  const cap=paint(new THREE.SphereGeometry(.28,6,4).translate(0,13.1,0),col(0xffb703),rng,.1);
  grp.add(new THREE.Mesh(merge([pole,cap]),mat));
  const cv=document.createElement('canvas');cv.width=512;cv.height=192;const g=cv.getContext('2d');
  g.fillStyle='rgba(22,50,32,.9)';g.beginPath();g.roundRect?g.roundRect(4,4,504,184,28):g.rect(4,4,504,184);g.fill();
  g.strokeStyle='#ffb703';g.lineWidth=8;g.stroke();
  g.fillStyle='#fff';g.textAlign='center';g.font='900 112px Nunito, sans-serif';g.fillText(titulo,256,110,470);
  g.fillStyle='#cfe8c8';g.font='800 36px Nunito, sans-serif';g.fillText(sub,256,162,470);
  const tex=new THREE.CanvasTexture(cv);tex.anisotropy=4;
  const sm=new THREE.SpriteMaterial({map:tex,fog:false,depthWrite:false});sm.userData.own=true;
  const sp=new THREE.Sprite(sm);sp.scale.set(11,4.1,1);sp.position.set(0,15.4,0);grp.add(sp);
  return grp;
}

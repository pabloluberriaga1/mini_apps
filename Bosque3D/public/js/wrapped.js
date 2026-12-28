/* ===== Wrapped: el año del bosque en historias, tipo Spotify. Se reproducen en la pizarra del mirador:
   cada historia se dibuja en el canvas de la pizarra (apaisado), así "Guardar imagen" descarga lo que se ve. ===== */
import {rachas} from './resumen.js';
const $=s=>document.querySelector(s);
const W=1280,H=720,DURA=6500;
const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const num=n=>Math.round(n).toLocaleString('es-AR');
const letra=(px,w=900)=>`${w} ${px}px Nunito, system-ui, sans-serif`;
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const mayores=(m,n)=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,n);

/* los números de un año (anio=0: todo el historial) */
export function datosWrapped(plants,anio=0){
  const ps=anio?plants.filter(p=>p.d.getFullYear()===anio):plants;
  const meses=new Array(12).fill(0),especies=new Map(),tags=new Map(),horas=new Array(24).fill(0);
  let min=0,arboles=0,secos=0,larga=0;
  for(const p of ps){
    min+=p.min;arboles+=Math.max(0,p.trees-p.dead);secos+=p.dead;meses[p.d.getMonth()]+=p.min;horas[p.d.getHours()]+=p.min;
    if(p.ok)especies.set(p.species,(especies.get(p.species)||0)+1);
    if(p.tag)tags.set(p.tag,(tags.get(p.tag)||0)+p.min);
    larga=Math.max(larga,p.min);
  }
  const mes=meses.indexOf(Math.max(...meses)),hora=horas.indexOf(Math.max(...horas));
  return {anio,titulo:anio?String(anio):'de siempre',min,horas:min/60,arboles,secos,larga,meses,mes,hora,
    dias:new Set(ps.map(p=>p.d.toDateString())).size,racha:rachas(ps,1).reduce((a,r)=>Math.max(a,r.n),0),
    especies:mayores(especies,5),nEspecies:especies.size,tags:mayores(tags,3)};
}
export const aniosDe=plants=>[...new Set(plants.map(p=>p.d.getFullYear()))].sort((a,b)=>b-a);

/* ---------- dibujo ---------- */
function fondo(g,c1,c2,c3,t){
  const w=g.canvas.width,h=g.canvas.height,gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,c1);gr.addColorStop(1,c2);
  g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.fillStyle=c3;
  for(let i=0;i<5;i++){
    g.globalAlpha=.16;g.beginPath();
    g.arc(w*((i*.37+.1)%1)+Math.sin(t*.7+i)*30,h*((i*.23+.05)%1)+Math.cos(t*.5+i*2)*30,w*(.12+i*.035),0,7);g.fill();
  }
  g.globalAlpha=1;
}
/* texto centrado que se achica hasta entrar */
function texto(g,t,x,y,px,color='#fff',ancho=W-80,w=900){
  g.fillStyle=color;g.textAlign='center';g.textBaseline='middle';
  do{g.font=letra(px,w);px-=2;}while(g.measureText(t).width>ancho&&px>14);
  g.fillText(t,x,y);
}
const sube=(t,desde=0)=>{const k=Math.max(0,Math.min(1,(t-desde)/.6));return 1-(1-k)**3;};
function entra(g,t,desde,fn){const k=sube(t,desde);if(!k)return;g.save();g.globalAlpha=k;g.translate(0,(1-k)*50);fn();g.restore();}
function arbolito(g,x,y,r){g.fillStyle='#8a5a2b';g.fillRect(x-r*.12,y,r*.24,r*.8);g.fillStyle='#57b06b';g.beginPath();g.arc(x,y-r*.1,r*.7,0,7);g.fill();}

const momento=h=>h<5?['Búho del bosque','Tu mejor foco llega cuando todos duermen.']:h<12?['Madrugador','Tus árboles brotan con el rocío.']:
  h<18?['Sol de la tarde','Crecés cuando el día está en su punto.']:['Luciérnaga','Te encendés al caer el sol.'];

function historias(d,fotos){
  const s=[];
  s.push((g,t)=>{fondo(g,'#1d5c3a','#0f2e22','#9be15d',t);
    entra(g,t,0,()=>texto(g,'Tu Bosque',W/2,140,90));
    entra(g,t,.3,()=>texto(g,'Wrapped',W/2,310,220,'#c8f560'));
    entra(g,t,.6,()=>texto(g,d.titulo,W/2,490,130));
    entra(g,t,1.2,()=>texto(g,'Tocá para empezar',W/2,635,42,'#d9efe0'));});
  s.push((g,t)=>{fondo(g,'#ff7a45','#c2255c','#ffe066',t);
    entra(g,t,0,()=>texto(g,'Te concentraste',W/2,110,64));
    entra(g,t,.3,()=>{texto(g,num(d.horas*sube(t,.3)),W/2,300,260);texto(g,'horas',W/2,465,84,'#ffe066');});
    entra(g,t,1.4,()=>texto(g,d.horas>=24?`Son ${(d.horas/24).toFixed(1).replace('.',',')} días enteros sin distraerte`:`Son ${num(d.min)} minutos de puro foco`,W/2,570,44));
    entra(g,t,1.8,()=>texto(g,`repartidos en ${num(d.dias)} ${d.dias===1?'día':'días'}`,W/2,635,44));});
  s.push((g,t)=>{fondo(g,'#2b8a3e','#0b7285','#d8f5a2',t);
    entra(g,t,0,()=>texto(g,'Y plantaste',330,150,62,'#fff',560));
    entra(g,t,.3,()=>{texto(g,num(d.arboles*sube(t,.3)),330,320,210,'#fff',560);texto(g,'árboles',330,470,80,'#d8f5a2',560);});
    const n=Math.min(60,d.arboles);
    for(let i=0;i<n;i++)entra(g,t,.8+i*.02,()=>arbolito(g,690+(i%10)*56,90+Math.floor(i/10)*88,32));
    entra(g,t,1.8,()=>texto(g,d.secos?`Solo ${num(d.secos)} se secaron. A todos nos pasa.`:'¡Ni uno solo se secó!',W/2,645,42));});
  if(d.especies.length){
    const [top,veces]=d.especies[0];
    s.push((g,t)=>{fondo(g,'#5f3dc4','#1864ab','#e599f7',t);
      entra(g,t,.5,()=>{const f=fotos.get(top);if(f){const e=.85+.15*sube(t,.5),m=600*e;g.drawImage(f,350-m/2,350-m/2+Math.sin(t*1.6)*10,m,m);}else arbolito(g,350,310,220);});
      entra(g,t,0,()=>texto(g,'Tu árbol del año',910,180,62,'#fff',640));
      entra(g,t,1,()=>texto(g,top,910,350,96,'#ffe066',640));
      entra(g,t,1.4,()=>texto(g,`Lo plantaste ${num(veces)} ${veces===1?'vez':'veces'}`,910,500,46,'#fff',640));});
  }
  if(d.especies.length>1)s.push((g,t)=>{fondo(g,'#0b7285','#212a5e','#66d9e8',t);
    entra(g,t,0,()=>texto(g,'Tu top '+d.especies.length,W/2,85,72));
    const x0=(W-d.especies.length*244+12)/2;
    d.especies.forEach(([n,v],i)=>entra(g,t,.3+i*.3,()=>{const x=x0+i*244,c=x+116;
      g.fillStyle='rgba(255,255,255,.13)';g.fillRect(x,155,232,440);
      texto(g,String(i+1),c,215,72,'#ffe066',200);
      const f=fotos.get(n);if(f)g.drawImage(f,x+6,255,220,220);else arbolito(g,c,350,90);
      texto(g,n,c,515,36,'#fff',212);texto(g,`${num(v)} ${v===1?'vez':'veces'}`,c,562,30,'#c5f6fa',212,700);}));
    entra(g,t,2,()=>texto(g,`${d.nEspecies} especies distintas en tu colección`,W/2,655,42));});
  s.push((g,t)=>{fondo(g,'#e8590c','#862e9c','#ffd43b',t);
    entra(g,t,0,()=>texto(g,'Tu mes más fuerte fue',320,200,52,'#fff',560));
    entra(g,t,.4,()=>texto(g,cap(MESES[d.mes]),320,340,130,'#ffd43b',560));
    entra(g,t,.8,()=>texto(g,`${num(d.meses[d.mes]/60)} horas de foco`,320,470,46,'#fff',560));
    const max=Math.max(1,...d.meses);
    d.meses.forEach((m,i)=>{const h=460*m/max*sube(t,.8+i*.07),x=645+i*50;
      g.fillStyle=i===d.mes?'#ffd43b':'rgba(255,255,255,.45)';g.fillRect(x,600-h,40,h);
      texto(g,MESES[i][0].toUpperCase(),x+20,645,32,'#fff',44);});});
  s.push((g,t)=>{const [quien,frase]=momento(d.hora),x=d.tags.length?420:W/2;fondo(g,'#14213d','#3b2a78','#74c0fc',t);
    entra(g,t,0,()=>texto(g,'A las '+d.hora+':00 sos imparable',x,140,52,'#fff',760));
    entra(g,t,.4,()=>texto(g,'Sos',x,265,52,'#a5d8ff'));
    entra(g,t,.6,()=>texto(g,quien,x,400,110,'#ffe066',760));
    entra(g,t,1,()=>texto(g,frase,x,550,40,'#fff',760));
    if(d.tags.length){entra(g,t,1.6,()=>texto(g,'Lo que más te ocupó',1050,230,40,'#a5d8ff',400));
      d.tags.forEach(([n,m],i)=>entra(g,t,1.8+i*.2,()=>texto(g,`${n} · ${num(m/60)} h`,1050,330+i*90,46,'#fff',400)));}});
  s.push((g,t)=>{fondo(g,'#c92a2a','#e67700','#ffec99',t);
    entra(g,t,0,()=>texto(g,'Tu mejor racha',350,130,64,'#fff',580));
    entra(g,t,.3,()=>{texto(g,num(d.racha*sube(t,.3)),350,360,300,'#fff',580);texto(g,d.racha===1?'día':'días seguidos',350,570,70,'#ffec99',580);});
    entra(g,t,1.2,()=>texto(g,'Tu sesión más larga duró',940,290,46,'#fff',580));
    entra(g,t,1.5,()=>texto(g,`${num(d.larga)} minutos`,940,400,100,'#ffec99',580));});
  s.push((g,t)=>{fondo(g,'#1d5c3a','#0b7285','#c8f560',t);
    texto(g,`Mi Bosque Wrapped ${d.titulo}`,W/2,80,68,'#c8f560');
    const f=d.especies[0]&&fotos.get(d.especies[0][0]);if(f)g.drawImage(f,110,150,440,440);else arbolito(g,330,350,170);
    if(d.especies[0])texto(g,d.especies[0][0],330,635,50,'#ffe066',520);
    [['Horas de foco',num(d.horas)],['Árboles',num(d.arboles)],['Mejor racha',num(d.racha)+' d'],['Mejor mes',cap(MESES[d.mes])]].forEach(([k,v],i)=>{
      const x=i%2?1070:745,y=220+Math.floor(i/2)*200;texto(g,k,x,y,36,'#d0f0e0',300,700);texto(g,v,x,y+75,82,'#fff',300);});
    texto(g,'🌳 Bosque 3D',908,645,36,'#d0f0e0');});
  return s;
}

/* portada para la pizarra del mirador (canvas apaisado) */
export function dibujarPortada(cv,plants){
  const g=cv.getContext('2d'),w=1024,h=576,d=datosWrapped(plants,aniosDe(plants)[0]||0);
  g.save();g.setTransform(cv.width/w,0,0,cv.height/h,0,0);
  g.fillStyle='#5f3dc4';g.fillRect(0,0,w,h);
  fondo(g,'#5f3dc4','#c2255c','#ffe066',1);
  g.strokeStyle='#6b4420';g.lineWidth=10;g.strokeRect(0,0,w,h);
  texto(g,`Tu Bosque Wrapped ${d.titulo}`,w/2,h*.17,76,'#fff',w-80);
  [[num(d.horas),'horas de foco'],[num(d.arboles),'árboles'],[num(d.racha),'días de racha']].forEach(([v,k],i)=>{
    const x=w*(.2+i*.3);texto(g,v,x,h*.45,120,'#ffe066',w*.28);texto(g,k,x,h*.61,34,'#fff',w*.28,800);});
  g.fillStyle='#c8f560';g.fillRect(w/2-290,h*.73,580,96);
  texto(g,'▶  Tocá para ver tu historia',w/2,h*.73+48,40,'#163220',540);
  g.restore();
}

/* ---------- foto 3D de cada especie (con el modelo de la app) ---------- */
let catalogo=null,estudio=null;
const fotos=new Map();
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();
async function foto(especie){
  if(fotos.has(especie))return;
  if(!catalogo)catalogo=fetch('catalogo.json').then(r=>r.json());
  const e=(await catalogo).especies.find(x=>x.nombres.some(n=>norm(n)===norm(especie)));
  if(!e)return;
  const g=await new Promise((ok,mal)=>new THREE.GLTFLoader().load('assets/'+e.modelo,ok,undefined,mal));
  if(!estudio){
    const r=new THREE.WebGLRenderer({antialias:true,alpha:true});r.setSize(512,512);
    const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,.01,100),luz=new THREE.DirectionalLight(0xfff4e0,.5);
    luz.position.set(1,2,3);sc.add(new THREE.HemisphereLight(0xffffff,0x777755,.85),luz);estudio={r,sc,cam};
  }
  const {r,sc,cam}=estudio,m=g.scene;
  m.traverse(o=>{if(!o.isMesh)return;const a=o.material;if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();
    if(a.map)a.map.encoding=THREE.LinearEncoding;
    o.material=new THREE.MeshLambertMaterial({map:a.map||null,color:a.map?0xffffff:a.color,vertexColors:!!o.geometry.attributes.color,side:THREE.DoubleSide});});
  const bb=new THREE.Box3().setFromObject(m),c=bb.getCenter(new THREE.Vector3()),t=bb.getSize(new THREE.Vector3());
  m.position.sub(c);sc.add(m);
  const dist=Math.max(t.x,t.y)/2/Math.tan(cam.fov*Math.PI/360)*1.08+t.z/2;
  cam.position.set(0,dist*.12,dist);cam.lookAt(0,0,0);r.render(sc,cam);
  const cv=document.createElement('canvas');cv.width=cv.height=512;cv.getContext('2d').drawImage(r.domElement,0,0);
  fotos.set(especie,cv);sc.remove(m);
  m.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map&&o.material.map.dispose();o.material.dispose();}});
}

/* ---------- reproductor de historias (sobre el canvas de la pizarra) ---------- */
let plantas=[],lista=[],i=0,t=0,abierto=false,pausa=false,toque=0,lienzo=null,sucia=false;
export const wrappedAbierto=()=>abierto;
function armar(anio){
  const d=datosWrapped(plantas,anio);
  lista=historias(d,fotos);ir(0);
  for(const [n] of d.especies)foto(n).catch(e=>console.warn('Sin foto de',n,e));
}
function ir(k){
  if(k<0)k=0;if(k>=lista.length)k=lista.length-1;
  i=k;t=0;
}
/* lo llama el bucle del bosque en cada cuadro; devuelve true si redibujó la pizarra */
export function tickWrapped(dt){
  if(!abierto){const s=sucia;sucia=false;return s;}   // al cerrar hay que volver a subir la portada
  if(!pausa)t+=dt;
  if(i<lista.length-1&&t*1000>DURA)ir(i+1);
  const g=lienzo.getContext('2d'),n=lista.length,paso=(W-40)/n;
  lista[i](g,t);
  for(let k=0;k<n;k++){   // barritas de avance
    const f=k<i||i===n-1?1:k>i?0:Math.min(1,t*1000/DURA),x=20+k*paso;
    g.fillStyle='rgba(255,255,255,.3)';g.fillRect(x+3,14,paso-6,8);
    g.fillStyle='#fff';g.fillRect(x+3,14,(paso-6)*f,8);
  }
  return true;
}
export function abrirWrapped(plants,cv){
  if(!plants.length||abierto)return;
  plantas=plants;lienzo=cv;
  const anios=aniosDe(plants);
  $('#wAnio').innerHTML=anios.map(a=>`<option value="${a}">${a}</option>`).join('')+(anios.length>1?'<option value="0">Todo</option>':'');
  abierto=true;pausa=false;document.body.classList.add('wrapped');armar(anios[0]);
}
export function cerrarWrapped(){
  if(!abierto)return;
  abierto=false;sucia=true;document.body.classList.remove('wrapped');dibujarPortada(lienzo,plantas);
}
/* apretar pausa; al soltar, avanza (o vuelve, si fue en el tercio izquierdo de la pantalla) */
export function apretarWrapped(){pausa=true;toque=performance.now();}
export function soltarWrapped(x){pausa=false;if(performance.now()-toque<=350)ir(x<1/3?i-1:i+1);}

$('#wX').addEventListener('click',cerrarWrapped);
$('#wAnt').addEventListener('click',e=>{e.currentTarget.blur();ir(i-1);});
$('#wSig').addEventListener('click',e=>{e.currentTarget.blur();ir(i+1);});
$('#wAnio').addEventListener('change',e=>{armar(+e.target.value);e.target.blur();});
$('#wSave').addEventListener('click',e=>{
  e.currentTarget.blur();
  lienzo.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`bosque-wrapped-${i+1}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);});
});
addEventListener('pointercancel',()=>pausa=false);
addEventListener('keydown',e=>{
  if(!abierto)return;
  if(e.code==='Escape')cerrarWrapped();else if(e.code==='ArrowRight'||e.code==='Space'){e.preventDefault();ir(i+1);}else if(e.code==='ArrowLeft'){e.preventDefault();ir(i-1);}
});

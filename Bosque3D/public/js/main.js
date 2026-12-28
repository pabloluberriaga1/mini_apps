import {$,rngOf,hash,col,hsl,smooth,tonoAnio,colorTag} from './util.js';
import {isTouch,REDUCE,Q,nombreNivel,alternarCalidad} from './calidad.js';
import {demoPlants,normalize,leerArchivo} from './datos.js';
import {jitter,paint,merge,blob,B,SIZE,paletteOf} from './arboles.js';
import {cargarCatalogo,cargarModelos,modeloPara,SUELO} from './catalogo.js';
import {setNoche,setLluvia,setCerca,sonidoActivo,step} from './sonido.js';
import {crearHumo} from './ambiente.js';
import {crearFauna} from './fauna.js';
import {crearClima} from './clima.js';
import {geoBanca,geoTronco,geoFogata,geoMirador,geoOrilla,geoMuelle,geoFarol,geoTelescopio,geoBandera,crearHitoAnio} from './descanso.js';
import {generarSendero} from './trazado.js';
import {mesesDe,dibujarCronologia} from './cronologia.js';
import {crearMapa} from './mapa.js';
import {cargarAssets,hayAssets,tiene,instanciar,actualizarVisibles,limpiarAssets} from './assets.js';
import {sacarFotos,crearLejanos} from './impostores.js';
import './visor.js';
import {abrirWrapped,cerrarWrapped,dibujarPortada,wrappedAbierto,tickWrapped,apretarWrapped,soltarWrapped} from './wrapped.js';
import {calcularResumen,rachas,diaDe} from './resumen.js';
if(isTouch)document.body.classList.add('touch');

/* ================= render y escena ================= */
const canvas=$('#c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:Q.aa,powerPreference:'high-performance'});
{const b=$('#bQ');b.textContent='Calidad: '+nombreNivel;b.onclick=alternarCalidad;}
let pr=Math.min(devicePixelRatio,Q.prMax);const PR_MAX=pr;
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled=Q.sombras;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xd6ecf5,35,150);
const cam=new THREE.PerspectiveCamera(72,1,.1,600);cam.rotation.order='YXZ';
const hemi=new THREE.HemisphereLight(0xe8f6ff,0x5a7f3a,.75);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2d6,.95);sun.castShadow=Q.sombras;
sun.shadow.mapSize.set(Q.sombraTam,Q.sombraTam);const SR=Q.sombraRadio;Object.assign(sun.shadow.camera,{left:-SR,right:SR,top:SR,bottom:-SR,near:1,far:220});
sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;scene.add(sun,sun.target);
const lamp=new THREE.PointLight(0xffc27a,0,14,1.6);scene.add(lamp);
const onResize=()=>{const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();};
addEventListener('resize',onResize);onResize();

// cielo
const skyU={top:{value:col(0x4f9be0)},hor:{value:col(0xd6ecf5)},bot:{value:col(0x9cc48a)},sunD:{value:new THREE.Vector3(.45,.75,.35)},sunC:{value:col(0xfff2d6)},stars:{value:0}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(450,32,16),new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,
  vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 top,hor,bot,sunD,sunC;uniform float stars;varying vec3 vD;
  float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
  void main(){vec3 d=normalize(vD);float y=d.y;vec3 c=y>0.?mix(hor,top,pow(y,.5)):mix(hor,bot,clamp(-y*5.,0.,1.));
  float s=max(dot(d,normalize(sunD)),0.);c+=sunC*(smoothstep(.9985,.9992,s)*1.6+pow(s,14.)*.3*(1.-stars*.7));
  if(stars>0.){vec3 g=floor(d*260.);float r=h3(g);c+=vec3(step(.9965,r)*stars*smoothstep(0.,.2,y)*(.4+.6*h3(g+1.)));}
  gl_FragColor=vec4(c,1.);}`}));
sky.renderOrder=-1;scene.add(sky);

// viento en los vértices
const U={time:{value:0}};
function swayMat(base,amp,speed,opts={}){
  const m=new THREE.MeshLambertMaterial(Object.assign({vertexColors:true},opts));
  m.onBeforeCompile=sh=>{sh.uniforms.uTime=U.time;
    sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float sw=max(position.y-${base.toFixed(2)},0.);
    #ifdef USE_INSTANCING
    vec3 ip=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);
    #else
    vec3 ip=vec3(0.);
    #endif
    float ph=uTime*${speed.toFixed(2)}+ip.x*.31+ip.z*.23;
    float gust=.65+.35*sin(uTime*.37+ip.x*.05);
    #ifdef USE_INSTANCING
    float esc=length(instanceMatrix[0].xyz);
    gust/=max(1.,esc*esc*esc);   // cuanto más grande el árbol, menos lo mueve el viento
    #endif
    transformed.x+=sin(ph)*sw*sw*${amp.toFixed(3)}*gust;
    transformed.z+=cos(ph*.83)*sw*sw*${amp.toFixed(3)}*.7*gust;`);};
  return m;
}
// los árboles se quedan quietos: el viento solo mueve pasto, flores y arbustos
const treeMat=new THREE.MeshLambertMaterial({vertexColors:true});
const matModelo=(map,conColor)=>new THREE.MeshLambertMaterial({vertexColors:conColor,map,side:THREE.DoubleSide});
const grassMat=swayMat(0,.32,2.3,{side:THREE.DoubleSide});
const plainMat=new THREE.MeshLambertMaterial({vertexColors:true});
/* material para los modelos del pack: conserva la textura (hojas y pasto con transparencia); la vegetación se mueve con el viento */
const matCache=new Map();
function matAsset(m,nombre){
  const viento=/^(Grass|Flower|Fern|Clover|Bush|Plant)/.test(nombre),k=(m.map?m.map.uuid:m.uuid)+viento;
  if(matCache.has(k))return matCache.get(k);
  if(m.map)m.map.encoding=THREE.LinearEncoding;   // el resto del mundo usa colores sin gamma
  const o={map:m.map||null,alphaTest:m.alphaTest||0,side:THREE.DoubleSide};
  if(!m.map&&m.color)o.color=m.color;
  const x=viento?swayMat(0,.05,2,o):new THREE.MeshLambertMaterial(Object.assign({vertexColors:true},o));
  matCache.set(k,x);return x;
}

/* el sendero se dibuja un poco "por delante" del terreno para que las lomas no lo tapen */
const pathMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const world=new THREE.Group();scene.add(world);

/* ================= mundo ================= */
const R0=4.6,S0=3,G_FILAS=26,W_CAMINO=1.25;
let STEP=1.25;   // separación entre árboles sobre el sendero: se ajusta en build() (más espacio cuando hay pocos)
let PATH=null,items=[],pickables=[],lanterns=[],geoCache=new Map();
/* zona jugable (rectángulo), plaza, lagos, zonas sin vegetación, descansos y mirador; se arman en build() */
let BOX={cx:0,cz:0,hx:60,hz:60},PLAZA={x:0,z:0,y:0},LAGOS=[],ZONAS=[],MIR=null,seats=[],descansos=[],flames=[];
let pizarra=null,foco=0;   // la pizarra del mirador (ahí se ve el Wrapped) y cuánto se acercó la cámara
const pizCv=document.createElement('canvas');pizCv.width=1280;pizCv.height=720;
let yearAt=()=>0,PLANTS=[],distCamino=()=>99,groupsIM=[],evolF=1,playing=false,cronData=[];
/* árboles con datos: en detalle solo los más cercanos a la cámara; el resto, su foto */
let vuelo=null,cielo=null,ROTULOS=[];   // vista desde el cielo (órbita) y sus carteles de año
let ARB=[],LEJOS=null,FOTOS=null,lodX=1e9,lodZ=1e9,lodT=0;
const REST_EVERY=70,REST_LEN=9,WALK_OUT=56;

/* distancia fuera de la zona jugable (0 adentro) */
const fuera=(x,z)=>Math.hypot(Math.max(Math.abs(x-BOX.cx)-BOX.hx,0),Math.max(Math.abs(z-BOX.cz)-BOX.hz,0));
function hRaw(x,z){
  const dc=Math.hypot(x-PLAZA.x,z-PLAZA.z);
  let h=(.4*Math.sin(x*.09)*Math.cos(z*.08)+.28*Math.sin((x-z)*.05)+.12*Math.sin(x*.31+z*.17))*Math.min(1,dc/12);
  const a=Math.atan2(z-BOX.cz,x-BOX.cx);
  h+=Math.pow(smooth(2,55,fuera(x,z)),1.4)*(14+5*Math.sin(a*5)+3*Math.sin(a*11));   // colinas alrededor
  return h;
}
function H(x,z){
  let h=hRaw(x,z);
  const dp=Math.hypot(x-PLAZA.x,z-PLAZA.z);
  if(dp<R0+4){const k=1-smooth(R0,R0+4,dp);h=h*(1-k)+PLAZA.y*k;}   // plaza plana
  for(const l of LAGOS){   // lagos: se aplana la orilla y se excava la cubeta
    const t=Math.hypot(x-l.x,z-l.z)/l.r;
    if(t<2){const kf=1-smooth(1.25,2,t);h=h*(1-kf)+l.y*kf;h-=l.prof*(1-smooth(.7,1.25,t));}
  }
  if(MIR){const dm=Math.hypot(x-MIR.x,z-MIR.z);if(dm<16){const k=smooth(16,6,dm);h=h*(1-k)+MIR.y*k;}}   // plataforma plana del mirador
  return h;
}
function pathAt(s){
  const f=Math.max(0,Math.min(PATH.n-1.001,s/.5)),i=Math.floor(f),u=f-i;
  const tx=PATH.tx[i]*(1-u)+PATH.tx[i+1]*u,tz=PATH.tz[i]*(1-u)+PATH.tz[i+1]*u,l=Math.hypot(tx,tz);
  return {x:PATH.x[i]*(1-u)+PATH.x[i+1]*u,z:PATH.z[i]*(1-u)+PATH.z[i+1]*u,tx:tx/l,tz:tz/l};
}
function nearestS(x,z){let b=1e9,bi=0;for(let i=0;i<PATH.n;i++){const dx=PATH.x[i]-x,dz=PATH.z[i]-z,d=dx*dx+dz*dz;if(d<b){b=d;bi=i;}}return [bi*.5,Math.sqrt(b)];}
/* ¿se puede poner vegetación o piedras acá? (lejos del camino, de la plaza, de los lagos y de los descansos) */
function libre(x,z,margenCamino){
  if(distCamino(x,z)<margenCamino)return false;
  if(Math.hypot(x-PLAZA.x,z-PLAZA.z)<R0+.8)return false;
  for(const l of LAGOS)if(Math.hypot(x-l.x,z-l.z)<l.r*1.55)return false;
  for(const q of ZONAS)if(Math.hypot(x-q.x,z-q.z)<q.r)return false;
  return true;
}

function clearWorld(){
  world.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&o.material.userData.own){o.material.map&&o.material.map.dispose();o.material.dispose();}});
  for(const c of [...world.children])world.remove(c);
  pickables=[];lanterns=[];geoCache=new Map();groupsIM=[];ARB=[];LEJOS=null;ROTULOS=[];terminarVuelo();if(cielo)salirCielo();if(FOTOS){FOTOS.dispose();FOTOS=null;}limpiarAssets();
}
function geoFor(species,v){
  const key=species+'|'+v;if(geoCache.has(key))return geoCache.get(key);
  let r=modeloPara(species);   // modelo .glb del catálogo, si existe
  if(!r){const p=paletteOf(species),g=B[p.shape](rngOf(hash(species)+v*7919),p);g.userData.shape=p.shape;r={geo:g,mat:treeMat,hoja:p.leaf};}
  geoCache.set(key,r);return r;
}
/* reparte los árboles entre el detalle (los Q.cerca más próximos) y las siluetas; se rehace al moverse */
function actualizarArboles(forzar){
  if(!ARB.length)return;
  const cx=cam.position.x,cz=cam.position.z;
  if(!forzar&&Math.hypot(cx-lodX,cz-lodZ)<2)return;
  lodX=cx;lodZ=cz;lodT++;
  const L=Math.round(evolF*items.length),R2=cielo?0:Q.cercaRadio*Q.cercaRadio,cerca=[];   // desde el cielo, todo son fotos
  for(const a of ARB){if(a.id>=L)continue;a.d=(a.x-cx)**2+(a.z-cz)**2;if(a.d<R2)cerca.push(a);}
  cerca.sort((p,q)=>p.d-q.d);if(cerca.length>Q.cerca)cerca.length=Q.cerca;
  for(const g of groupsIM){g.antes=g.im.count;g.im.count=0;}
  for(const a of cerca){const im=a.g.im,j=im.count++;im.setMatrixAt(j,a.M);im.setColorAt(j,a.c);a.g.ids[j]=a.id;a.lod=lodT;}
  for(const g of groupsIM){
    g.im.visible=g.im.count>0;
    if(g.im.count||g.antes){g.im.instanceMatrix.needsUpdate=true;g.im.instanceColor.needsUpdate=true;}
  }
  let n=0;
  for(const a of ARB){if(a.id>=L||a.lod===lodT)continue;LEJOS.poner(n++,a.lejos,a.c,a.g.foto);}
  LEJOS.listo(n);
}

function instanced(geo,mat,list,shadow){
  const im=new THREE.InstancedMesh(geo,mat,list.length);
  const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0),P=new THREE.Vector3(),S=new THREE.Vector3(),c=new THREE.Color();
  list.forEach((o,j)=>{Q.setFromAxisAngle(Y,o.ry||0);P.set(o.x,o.y,o.z);S.set(o.s,o.sy||o.s,o.s);M.compose(P,Q,S);im.setMatrixAt(j,M);c.copy(o.c||c.setRGB(1,1,1));im.setColorAt(j,o.c||c);});
  im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;
  im.castShadow=!!shadow;im.receiveShadow=false;world.add(im);return im;
}

/* color CSS de cada año (el mismo para el borde del sendero, el minimapa y la cronología) */
const hueAnio=yi=>(((SUELO.sendero.h+tonoAnio(yi))%1)+1)%1;
const colorAnioCSS=(yi,s=62,l=52)=>`hsl(${Math.round(hueAnio(yi)*360)},${s}%,${l}%)`;

function build(plants){
  clearWorld();PLANTS=plants;document.body.classList.toggle('demo',!!plants.demo);sitting=null;seats=[];descansos=[];flames=[];ZONAS=[];LAGOS=[];evolF=1;playing=false;
  const slots=[];for(const p of plants)for(let t=0;t<p.trees;t++)slots.push({p,dead:t<p.dead});
  // pocos árboles = más separados (y más lejos del sendero) para que haya algo que recorrer; muchos = más juntos
  const nT=slots.length,dispersion=Math.max(0,Math.min(1,(150-nT)/120));
  STEP=Math.min(6,Math.max(1.25+Math.max(0,Math.min(1,(200-nT)/170))*2.15,58/Math.max(nT,1)));
  const nRest=Math.max(0,Math.floor((slots.length-1)/REST_EVERY));   // claros de descanso a lo largo del sendero
  // con pocos árboles no llega ningún descanso "normal": se agrega uno al final del sendero para que siempre haya fogata
  const nExtra=(nRest===0&&slots.length>0)?1:0;
  const largo=S0+slots.length*STEP+8+(nRest+nExtra)*REST_LEN;
  PATH=generarSendero(largo,{G:G_FILAS,R0});
  if(PATH.filas===1)PATH=generarSendero(largo,{G:G_FILAS,R0,margen:28});   // una sola fila: más lugar a los costados para un lago
  BOX=PATH.caja;distCamino=PATH.dist;
  PLAZA={x:PATH.plaza.x,z:PATH.plaza.z,y:0};   // dentro de la zona jugable el terreno base es plano en la plaza (y=0)
  const rng=rngOf(99);
  const areaK=Math.max(.7,Math.min(2.2,(BOX.hx*BOX.hz*4)/9500));   // más superficie → más vegetación (acotado)

  // lagos: uno en la plaza y otros entre filas del sendero, lejos de los árboles con datos
  LAGOS.push({x:PLAZA.x-1.2,z:PLAZA.z+2.5,r:1.5,y:0,prof:.8,plaza:true});
  {const rl=rngOf(77);
   for(let g=0;g<PATH.filas-1;g++){
     if(PATH.filas-1>3&&g%2)continue;
     const r=3.4+rl()*1.2,zc=(PATH.zFilas[g]+PATH.zFilas[g+1])/2;
     for(const dx of[0,-.12,.12,-.24,.24]){
       const x=(g%2?-1:1)*PATH.Lr*.2+dx*PATH.Lr;
       if(Math.abs(x)<PATH.Lr/2-12&&PATH.dist(x,zc)>=1.07*r+6){
         const l={x,z:zc,r,y:hRaw(x,zc),prof:1.2,banca:{x:x+1.07*r+1.9,z:zc},muelle:{x:x-1.1*r,z:zc}};
         LAGOS.push(l);ZONAS.push({x:l.banca.x,z:l.banca.z,r:4.5},{x:x-1.1*r+1.2,z:zc,r:4.5});break;
       }
     }
   }}
  // pocos árboles = una sola fila de sendero: no hay espacio "entre filas", así que el lago grande va al costado del sendero
  if(LAGOS.length===1){
    const rl=rngOf(78),r=3.6+rl()*.8,span=BOX.hx-28;
    outer:for(const sd of[1,-1])for(const f of[.45,-.45,.2,-.2,.65,-.65,0,.8,-.8]){
      const x=BOX.cx+span*f,z=PATH.zFilas[0]+sd*(1.07*r+8.5);
      if(PATH.dist(x,z)<1.07*r+6||Math.hypot(x-PLAZA.x,z-PLAZA.z)<r+12)continue;
      const l={x,z,r,y:hRaw(x,z),prof:1.2,banca:{x:x+1.07*r+1.9,z},muelle:{x:x-1.1*r,z}};
      LAGOS.push(l);ZONAS.push({x:l.banca.x,z:l.banca.z,r:4.5},{x:x-1.1*r+1.2,z,r:4.5});break outer;
    }
  }
  // mirador en la colina, al norte de la zona jugable (plataforma plana: ver H)
  {const x=BOX.cx,z=BOX.cz-BOX.hz-44;MIR={x,z,y:hRaw(x,z)+.6};ZONAS.push({x,z,r:12});}

  // posición de cada árbol sobre el sendero; cada REST_EVERY árboles queda un claro de descanso
  /* altura = tiempo de estudio, con rendimientos decrecientes (log): 10 min ≈ .9, 25 ≈ 1.1, 60 ≈ 1.45, 120 ≈ 1.75, 240+ ≈ 2 */
  const baseSc=slots.map(sl=>.55+1.5*Math.min(1,Math.log(1+sl.p.min/10)/Math.log(25)));
  const rs=rngOf(98),slotPos=slots.map((sl,i)=>{
    const s=S0+i*STEP+REST_LEN*Math.floor(i/REST_EVERY);
    return {s,pt:pathAt(s),x:0,z:0};
  });

  /* carteles de mes y de racha, hitos de año y faroles: se ubican ANTES que los árboles, y los árboles que
     quedarían encima se corren hacia afuera del sendero */
  const fmt=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric'}),mesF=new Intl.DateTimeFormat('es-AR',{month:'long'});
  const mayus=t=>t.charAt(0).toUpperCase()+t.slice(1);
  const OFF_CARTEL=W_CAMINO+1.5;
  const lado=(sp,sg,off)=>{const pt=pathAt(Math.max(.5,sp));return {x:pt.x+pt.tz*off*sg,z:pt.z-pt.tx*off*sg,ry:Math.atan2(-pt.tx,-pt.tz)};};   // sg=+1 un lado del camino, -1 el otro
  const carteles=[],hitos=[],fijos=[],faroles=[];
  {
    const months=new Map(),anios=new Map();
    slots.forEach((sl,i)=>{const d=sl.p.d,k=d.getFullYear()*12+d.getMonth();let m=months.get(k);if(!m){m={i,n:0,min:0,d};months.set(k,m);}if(!sl.dead)m.n++;anios.set(d.getFullYear(),(anios.get(d.getFullYear())||0)+1);});
    for(const p of plants){months.get(p.d.getFullYear()*12+p.d.getMonth()).min+=p.min;}
    let anioPrev=null;
    for(const m of months.values()){
      const y=m.d.getFullYear(),sp=slotPos[m.i].s-STEP*.5,q=lado(sp,1,OFF_CARTEL),nuevo=y!==anioPrev;anioPrev=y;
      // el primer mes de cada año lleva el año en el título y, pegado al cartel, el poste del año (se lee desde el mirador)
      carteles.push({title:nuevo?`${mayus(mesF.format(m.d))} ${y}`:mayus(mesF.format(m.d)),sub:`${m.n} árboles · ${Math.round(m.min/60)} h`,...q});fijos.push({x:q.x,z:q.z,r:1.0});
      if(nuevo){const h=lado(sp+2.6,1,OFF_CARTEL+.6);hitos.push({y,n:anios.get(y),x:h.x,z:h.z});fijos.push({x:h.x,z:h.z,r:.8});}
    }
    for(const r of rachas(plants,5).slice(0,12)){
      let idx=-1;for(let i=slots.length-1;i>=0;i--)if(diaDe(slots[i].p.d)===r.fin){idx=i;break;}
      if(idx<0)continue;
      const q=lado(slotPos[idx].s+STEP*.6,-1,OFF_CARTEL);
      carteles.push({title:`Racha de ${r.n} días`,sub:'¡Constancia!',...q});fijos.push({x:q.x,z:q.z,r:1.0});
    }
    for(let sf=10,j=0;sf<PATH.len-4;sf+=14,j++){
      const pt=pathAt(sf),side=j%2?1:-1,x=pt.x-pt.tz*side*(W_CAMINO+.9),z=pt.z+pt.tx*side*(W_CAMINO+.9);
      if(!fijos.some(t=>Math.hypot(x-t.x,z-t.z)<t.r+.9))faroles.push({x,z});
    }
  }
  const tabu=[...fijos,...faroles.map(f=>({x:f.x,z:f.z,r:.5})),...LAGOS.map(l=>({x:l.x,z:l.z,r:l.r*1.55})),...ZONAS,{x:PLAZA.x,z:PLAZA.z,r:R0+.8}];
  /* distribución natural: cada árbol prueba varios lugares al azar, a ambos lados y hasta lejos del sendero, y se queda
     con el más despejado. Así no quedan filas y se mantiene el orden en el tiempo (nunca se aleja mucho de su tramo). */
  {
    const C=5,celdas=new Map(),clave=(i,k)=>(i+5000)*10000+(k+5000);
    const vecino=(x,z)=>{   // distancia al árbol ya plantado más cercano (hasta 5)
      const ci=Math.floor(x/C),ck=Math.floor(z/C);let b=C*C;
      for(let di=-1;di<=1;di++)for(let dk=-1;dk<=1;dk++)for(const q of celdas.get(clave(ci+di,ck+dk))||[]){const d=(q.x-x)**2+(q.z-z)**2;if(d<b)b=d;}
      return Math.sqrt(b);
    };
    const ANCHO=9.2,LARGO=6+dispersion*2;
    slotPos.forEach((o,i)=>{
      const rad=1.1*baseSc[i]+.35;
      let mejor=null,nota=-1e9;
      for(let n=0,validos=0;n<40&&validos<7;n++){
        const p=pathAt(Math.max(.5,o.s+(rs()-.5)*2*LARGO)),lado=rs()<.5?-1:1,off=2.8+dispersion+rs()*ANCHO;
        const x=p.x-p.tz*lado*off,z=p.z+p.tx*lado*off;
        if(distCamino(x,z)<2.6||tabu.some(t=>Math.hypot(x-t.x,z-t.z)<t.r+rad))continue;
        validos++;
        const v=vecino(x,z)+rs()*.8;if(v>nota){nota=v;mejor={x,z};}
      }
      if(!mejor){   // tramo muy ocupado (lago, descanso): más lejos, del primer lado libre
        for(let off=6;off<=20&&!mejor;off+=1.5)for(const lado of[1,-1]){
          const x=o.pt.x-o.pt.tz*lado*off,z=o.pt.z+o.pt.tx*lado*off;
          if(distCamino(x,z)>=2.6&&!tabu.some(t=>Math.hypot(x-t.x,z-t.z)<t.r+rad)){mejor={x,z};break;}
        }
      }
      if(!mejor)mejor={x:o.pt.x-o.pt.tz*4,z:o.pt.z+o.pt.tx*4};
      o.x=mejor.x;o.z=mejor.z;
      const k=clave(Math.floor(o.x/C),Math.floor(o.z/C));let a=celdas.get(k);if(!a){a=[];celdas.set(k,a);}a.push(o);
    });
  }
  // año (0,1,2…) de cada tramo del sendero: tiñe el borde del camino y el minimapa
  const y0=slots.length?slots[0].p.d.getFullYear():0,sArr=slotPos.map(o=>o.s);
  yearAt=sp=>{if(!slots.length)return 0;let lo=0,hi=sArr.length-1;while(lo<hi){const m=(lo+hi)>>1;if(sArr[m]<sp)lo=m+1;else hi=m;}return slots[lo].p.d.getFullYear()-y0;};
  // fogatas: sitio de cada descanso (también se reserva sin vegetación)
  const restInfo=[];
  for(let k=1;k<=nRest;k++){
    const pt=pathAt(S0+(k*REST_EVERY-1)*STEP+REST_LEN*(k-1)+(REST_LEN+STEP)/2),nx=-pt.tz,nz=pt.tx,fx=pt.x+nx*5,fz=pt.z+nz*5;
    restInfo.push({pt,fx,fz,k,antes:k*REST_EVERY});descansos.push({x:fx,z:fz});ZONAS.push({x:fx,z:fz,r:8.5});
  }
  if(nExtra){   // descanso final, un poco después del último árbol; del lado contrario al lago si lo hay
    const pt=pathAt(S0+(slots.length-1)*STEP+(REST_LEN+STEP)/2+1.5),lg=LAGOS[1],nx=-pt.tz,nz=pt.tx;
    let sg=1;if(lg&&Math.hypot(pt.x+nx*5-lg.x,pt.z+nz*5-lg.z)>Math.hypot(pt.x-nx*5-lg.x,pt.z-nz*5-lg.z))sg=-1;
    const fx=pt.x+nx*5*sg,fz=pt.z+nz*5*sg;
    restInfo.push({pt,fx,fz,k:1,antes:slots.length});descansos.push({x:fx,z:fz});ZONAS.push({x:fx,z:fz,r:8.5});
  }

  // terreno
  const size=2*(Math.max(BOX.hx,BOX.hz)+110),seg=Q.terrenoSeg;
  const tg=new THREE.PlaneGeometry(size,size,seg,seg);tg.rotateX(-Math.PI/2);tg.translate(BOX.cx,0,BOX.cz);
  const tp=tg.attributes.position,tc=new Float32Array(tp.count*3),c=new THREE.Color();
  const sand=hsl(.12,.5,.62),piedra=hsl(.1,.12,.7),fondoLago=hsl(.09,.3,.3),tierra=hsl(.3,.35,.24);
  for(let i=0;i<tp.count;i++){
    const x=tp.getX(i),z=tp.getZ(i),y=H(x,z);tp.setY(i,y);
    const f=fuera(x,z),n=.5+.5*Math.sin(x*.21+Math.cos(z*.17)*2)*Math.cos(z*.13);
    c.setHSL(SUELO.terreno.h+n*.05,SUELO.terreno.s+n*.12,SUELO.terreno.l+n*.07);
    if(f>2)c.lerp(tierra,smooth(2,40,f));
    const dp=Math.hypot(x-PLAZA.x,z-PLAZA.z);
    if(dp<R0+.6)c.lerp(piedra,1-smooth(R0-.4,R0+.6,dp));   // plaza empedrada
    for(const r of restInfo){const dd=Math.hypot(x-r.fx,z-r.fz);if(dd<3.4)c.lerp(piedra,.85*(1-smooth(2.2,3.4,dd)));}   // piso de los descansos
    for(const l of LAGOS){   // orilla de arena y fondo oscuro
      const t=Math.hypot(x-l.x,z-l.z)/l.r;
      if(t<1.7){c.lerp(l.plaza?hsl(.1,.2,.5):sand,1-smooth(1.15,1.7,t));if(t<1)c.lerp(fondoLago,.6*(1-smooth(.6,1,t)));}
    }
    tc[i*3]=c.r;tc[i*3+1]=c.g;tc[i*3+2]=c.b;
  }
  tg.setAttribute('color',new THREE.BufferAttribute(tc,3));tg.computeVertexNormals();
  const ground=new THREE.Mesh(tg,plainMat);ground.receiveShadow=true;world.add(ground);

  // camino: vereda clara con borde de piedra del color de cada año
  const tira=(a,b,alto,colFn)=>{
    const pv=[],pc=[],pi=[];
    for(let i=0;i<PATH.n;i++){
      const x=PATH.x[i],z=PATH.z[i],nx=-PATH.tz[i],nz=PATH.tx[i];
      for(const o of[a,b]){const px=x+nx*o,pz=z+nz*o,cc=colFn(i,o);pv.push(px,H(px,pz)+alto,pz);pc.push(cc.r,cc.g,cc.b);}
      if(i){const q=(i-1)*2,w=i*2;pi.push(q,w,q+1,q+1,w,w+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pv,3));g.setAttribute('color',new THREE.Float32BufferAttribute(pc,3));g.setIndex(pi);g.computeVertexNormals();
    const m=new THREE.Mesh(g,pathMat);m.receiveShadow=true;world.add(m);
  };
  tira(-W_CAMINO,W_CAMINO,.05,(i,o)=>c.setHSL(.1+(rng()-.5)*.012,.5,.38+(i%2?.02:-.015)+(rng()-.5)*.05).clone());   // sendero de tierra
  for(const [a,b] of[[-W_CAMINO-.2,-W_CAMINO],[W_CAMINO,W_CAMINO+.2]])
    tira(a,b,.14,i=>c.setHSL(hueAnio(yearAt(i*.5)),.55,.5+(i%4<2?.04:0)).clone());
  // faroles a los costados (la luz se prende de noche)
  {const L=[],cabezas=[];
   for(const {x,z} of faroles){
     if(!libre(x,z,0))continue;
     L.push({x,y:H(x,z),z,s:1,ry:0});cabezas.push({x,y:H(x,z)+2.2,z,s:1,ry:0});}
   if(L.length){instanced(geoFarol(),plainMat,L,true);
     const lm=instanced(new THREE.SphereGeometry(.16,8,6),new THREE.MeshBasicMaterial({color:0xffe3a0}),cabezas,false);lm.material.userData.own=true;lanterns.push(lm);}}

  // árboles con datos
  const groups=new Map(),fotos=new Map(),modelosFoto=[];items=[];
  const qy=new THREE.Quaternion(),ejeY=new THREE.Vector3(0,1,0),vp=new THREE.Vector3(),ve=new THREE.Vector3();
  const matriz=(x,y,z,ry,sx,sy,sz)=>new THREE.Matrix4().compose(vp.set(x,y,z),qy.setFromAxisAngle(ejeY,ry),ve.set(sx,sy,sz));
  slots.forEach((sl,i)=>{
    const {s,x,z}=slotPos[i];
    const v=Math.floor(rng()*3),key=sl.dead?'__dead|'+v:sl.p.species+'|'+v;
    let g=groups.get(key);
    if(!g){
      let m;
      if(sl.dead){m=geoCache.get(key);if(!m){m={geo:B.dead(rngOf(v+5)),mat:treeMat,hoja:col(0x6e5a48)};m.geo.userData.shape='dead';geoCache.set(key,m);}}
      else m=geoFor(sl.p.species,v);
      m.geo.computeBoundingBox();const bb=m.geo.boundingBox;
      const alto=bb.max.y,ancho=2*Math.max(-bb.min.x,bb.max.x,-bb.min.z,bb.max.z),especie=sl.dead?'__dead':sl.p.species;
      let foto=fotos.get(especie);
      if(foto===undefined){foto=modelosFoto.length%256;fotos.set(especie,foto);modelosFoto.push({geo:m.geo,mat:m.mat,w:ancho,h:alto});}
      g={geo:m.geo,mat:m.mat,n:0,ids:[],foto,alto,ancho};groups.set(key,g);
    }
    const shape=sl.dead?'dead':g.geo.userData.shape;
    const sc=baseSc[i]*(SIZE[shape]||1)*(.94+rng()*.12);   // la altura sigue los minutos de la sesión
    const k=.92+rng()*.16,y=H(x,z)-.03,ry=rng()*6.28;
    g.n++;
    ARB.push({g,id:items.length,x,z,M:matriz(x,y,z,ry,sc,sc,sc),c:new THREE.Color(k,k,k),
      lejos:matriz(x,y,z,0,g.ancho*sc,g.alto*sc,g.ancho*sc)});
    items.push({p:sl.p,dead:sl.dead,s,x,z,tc:sl.p.tag&&!sl.dead?'#'+colorTag(sl.p.tag).getHexString():''});
  });
  const blanco=new THREE.Color(1,1,1);
  for(const g of groups.values()){
    const im=new THREE.InstancedMesh(g.geo,g.mat,g.n);
    for(let j=0;j<g.n;j++)im.setColorAt(j,blanco);
    im.count=0;im.visible=false;im.frustumCulled=false;im.castShadow=true;world.add(im);
    g.im=im;im.userData.ids=g.ids;pickables.push(im);groupsIM.push(g);
  }
  if(ARB.length){   // de lejos: la foto de cada especie
    FOTOS=sacarFotos(renderer,modelosFoto);
    LEJOS=crearLejanos(FOTOS,ARB.length);world.add(LEJOS.im);
    lodX=1e9;actualizarArboles(true);
  }

  // bosque de fondo en las colinas que rodean la zona
  const bgV=[0,1,2,3,4].map(i=>{const r=rngOf(500+i);const p=i<3?{leaf:hsl(.37,.35,.2+i*.03),bark:hsl(.07,.4,.2)}:{leaf:hsl(.27,.4,.25+i*.02),bark:hsl(.07,.4,.22)};return i<3?B.cone(r,p):B.round(r,p);});
  const bgL=bgV.map(()=>[]);const nBg=Math.floor(Q.fondo*areaK);
  // desde el mirador se tiene que ver el bosque: sin árboles de fondo en el cono que va del mirador a la zona
  const vx=BOX.cx-MIR.x,vz=BOX.cz-MIR.z,vd=Math.hypot(vx,vz)||1,ux=vx/vd,uz=vz/vd;
  const enVista=(x,z)=>{const a=x-MIR.x,b=z-MIR.z,t=a*ux+b*uz;return t>-4&&t<vd+20&&Math.abs(-a*uz+b*ux)<16+Math.max(t,0)*.6;};
  for(let i=0,t=0;i<nBg&&t<nBg*8;t++){
    const x=BOX.cx+(rng()*2-1)*(BOX.hx+68),z=BOX.cz+(rng()*2-1)*(BOX.hz+68),f=fuera(x,z);
    if(f<1||f>66||Math.hypot(x-MIR.x,z-MIR.z)<12||enVista(x,z))continue;
    bgL[i%5].push({x,y:H(x,z)-.05,z,s:1.3+rng()*1.5,ry:rng()*6.28});i++;
  }
  bgV.forEach((g,i)=>instanced(g,treeMat,bgL[i],false));
  // relleno entre filas (arbustos y pinos sin datos), lejos del camino, lagos y descansos
  const fillL=[[],[]];const fillG=[B.bush(rngOf(31),{leaf:hsl(.29,.45,.3)}),B.cone(rngOf(32),{leaf:hsl(.36,.4,.23),bark:hsl(.07,.4,.22)})];
  const nFill=Math.floor(Q.relleno*areaK*1.5);
  for(let i=0;i<nFill;i++){const x=BOX.cx+(rng()*2-1)*BOX.hx,z=BOX.cz+(rng()*2-1)*BOX.hz;if(!libre(x,z,6.2))continue;fillL[i%2].push({x,y:H(x,z),z,s:.9+rng()*.8,ry:rng()*6.28});}
  fillG.forEach((g,i)=>instanced(g,treeMat,fillL[i],true));

  // pasto en matas
  const tuft=[];for(let b=0;b<7;b++){const a=rng()*6.28,d=rng()*.28,h=.22+rng()*.28,lx=Math.cos(a)*d,lz=Math.sin(a)*d,ra=rng()*3.14,w=.06;
    const ex=Math.cos(ra)*w,ez=Math.sin(ra)*w,lean=(rng()-.5)*.15;
    tuft.push(lx-ex,0,lz-ez, lx+ex,0,lz+ez, lx+lean,h,lz+lean);}
  const tgG=new THREE.BufferGeometry();tgG.setAttribute('position',new THREE.Float32BufferAttribute(tuft,3));
  const tN=[],tC=[];for(let i=0;i<tuft.length/3;i++){tN.push(0,1,0);const top=i%3===2;tC.push(top?1:.42,top?1:.42,top?1:.42);}
  tgG.setAttribute('normal',new THREE.Float32BufferAttribute(tN,3));tgG.setAttribute('color',new THREE.Float32BufferAttribute(tC,3));
  const grass=[];const nG=Math.floor(Q.pasto*Math.min(areaK,1.8));
  for(let i=0;i<nG;i++){const x=BOX.cx+(rng()*2-1)*(BOX.hx+6),z=BOX.cz+(rng()*2-1)*(BOX.hz+6);if(!libre(x,z,2.4))continue;
    grass.push({x,y:H(x,z)-.02,z,s:.7+rng()*.7,ry:rng()*6.28,c:hsl(.24+rng()*.08,.55,.42+rng()*.12)});}
  instanced(tgG,grassMat,grass,false);
  // flores silvestres
  [[.0,.0,.97],[.14,.9,.6],[.78,.55,.7],[.98,.65,.6]].forEach((f,k)=>{
    const g=merge([paint(new THREE.CylinderGeometry(.012,.015,.32,3).translate(0,.16,0),hsl(.3,.5,.35),rng,.1),blob(rng,.06,0,.33,0,hsl(f[0],f[1],f[2]),0,.6)]);
    const L=[];for(let i=0;i<Q.flores*areaK;i++){const x=BOX.cx+(rng()*2-1)*(BOX.hx+4),z=BOX.cz+(rng()*2-1)*(BOX.hz+4);if(!libre(x,z,2.4))continue;L.push({x,y:H(x,z),z,s:.8+rng()*.6,ry:rng()*6.28});}
    instanced(g,grassMat,L,false);});
  // piedras
  const rockG=[0,1].map(i=>{const r=rngOf(70+i),g=new THREE.IcosahedronGeometry(.5,0);jitter(g,.25,r);g.scale(1,.6,1);return paint(g,hsl(.1,.05,.55),r,.5,.1);});
  const rocks=[[],[]];
  for(let i=0;i<(hayAssets()?0:Q.piedras*areaK);i++){const x=BOX.cx+(rng()*2-1)*BOX.hx,z=BOX.cz+(rng()*2-1)*BOX.hz;if(!libre(x,z,2.6))continue;rocks[i%2].push({x,y:H(x,z)-.08,z,s:.3+rng()*.8,ry:rng()*6.28});}
  for(let i=0;i<14;i++){const a=i/14*6.28,x=PLAZA.x+Math.cos(a)*(R0+.5),z=PLAZA.z+Math.sin(a)*(R0+.5);if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.35)continue;rocks[i%2].push({x,y:H(x,z)-.05,z,s:.35+rng()*.2,ry:rng()*6.28});}
  rockG.forEach((g,i)=>{const im=instanced(g,plainMat,rocks[i],true);im.receiveShadow=true;});

  // carteles de mes y de racha (ya ubicados arriba, sin chocar con los árboles) y la plaza
  for(const c of carteles)addSign(c.title,c.sub,c.x,c.z,c.ry);
  const p0=pathAt(0);
  addSign('Tu bosque',`${items.length} árboles desde ${fmt.format(items[0].p.d)}`,PLAZA.x-3.1,PLAZA.z-1,Math.atan2(-p0.tx,-p0.tz)+Math.PI/2+.4);
  // hitos de año: postes altos con cartel que se lee desde el mirador, junto al cartel del primer mes del año
  for(const h of hitos){
    const m=crearHitoAnio(String(h.y),`${h.n} árboles`,plainMat);m.position.set(h.x,H(h.x,h.z),h.z);world.add(m);
  }

  // carteles de año que solo se ven desde el cielo
  {
    const porAnio=new Map();
    items.forEach(it=>{const y=it.p.d.getFullYear();if(!porAnio.has(y))porAnio.set(y,[]);porAnio.get(y).push(it);});
    for(const[y,arr]of porAnio){
      const m=arr[Math.floor(arr.length/2)],cv=document.createElement('canvas');cv.width=256;cv.height=96;const g=cv.getContext('2d');
      g.fillStyle=colorAnioCSS(y-y0,62,38);g.fillRect(4,4,248,88);g.strokeStyle='#fff8ea';g.lineWidth=8;g.strokeRect(4,4,248,88);
      g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='900 56px Nunito, sans-serif';g.fillText(String(y),128,52);
      const mat=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),sizeAttenuation:false,depthTest:false,fog:false});mat.userData.own=true;
      const sp=new THREE.Sprite(mat);sp.position.set(m.x,6,m.z);sp.scale.set(.085,.032,1);sp.renderOrder=10;sp.visible=false;sp.userData.desde=arr[0];
      world.add(sp);ROTULOS.push({sp,id:items.indexOf(arr[0])});
    }
  }

  // descansos: fogata, bancas y troncos; se puede uno sentar (E)
  const gBanca=geoBanca(),gTronco=geoTronco(),gFogata=geoFogata();
  const mueble=(g,x,z,ry,dy=0)=>{const m=new THREE.Mesh(g,plainMat);m.position.set(x,H(x,z)+dy,z);m.rotation.y=ry;m.castShadow=true;world.add(m);return m;};
  const sentar=(x,z,dx,dz,nombre,info)=>{const l=Math.hypot(dx,dz)||1;seats.push({x,z,dx:dx/l,dz:dz/l,nombre,info});};
  const fuego=(x,z)=>{
    const y=H(x,z),m1=new THREE.MeshBasicMaterial({color:0xffa23a,transparent:true,opacity:.9}),m2=new THREE.MeshBasicMaterial({color:0xffd86b,transparent:true,opacity:.95});
    m1.userData.own=m2.userData.own=true;
    const f1=new THREE.Mesh(new THREE.ConeGeometry(.28,.8,6),m1);f1.position.set(x,y+.55,z);
    const f2=new THREE.Mesh(new THREE.ConeGeometry(.16,.55,6),m2);f2.position.set(x,y+.5,z);
    const gm=new THREE.SpriteMaterial({map:DOT,color:0xff9a3a,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,opacity:.5});
    const glow=new THREE.Sprite(gm);glow.scale.set(3.4,3.4,1);glow.position.set(x,y+.7,z);
    world.add(f1,f2,glow);flames.push({a:f1,b:f2,g:glow,p:Math.random()*10});
  };
  for(const {pt,fx,fz,antes} of restInfo){
    const tx=pt.tx,tz=pt.tz,nx=-tz,nz=tx;
    const ps=new Set(slots.slice(0,antes).map(o=>o.p));let mins=0;ps.forEach(p=>{mins+=p.min;});
    const mes=fmt.format(slots[antes-1].p.d),info=`Descanso de ${mes}: ${antes} árboles y ${Math.round(mins/60)} h de foco hasta acá.`;
    mueble(gFogata,fx,fz,0);fuego(fx,fz);
    for(const sg of[1,-1]){const bx=fx+tx*2.3*sg,bz=fz+tz*2.3*sg;mueble(gBanca,bx,bz,Math.atan2(-tx*sg,-tz*sg));sentar(bx,bz,-tx*sg,-tz*sg,'Banca',info);}
    const lx=fx+nx*2.4,lz=fz+nz*2.4;mueble(gTronco,lx,lz,Math.atan2(-nx,-nz));sentar(lx,lz,-nx,-nz,'Tronco',info);
  }
  // lagos: agua, piedras en la orilla y, en los de entre filas, banca y muelle
  for(const l of LAGOS){
    const nivel=l.y-l.prof*.25;
    const wm=new THREE.MeshPhongMaterial({color:l.plaza?0x4aa3c7:0x3f93c2,specular:0xbfe3ff,shininess:70,transparent:true,opacity:.82});wm.userData.own=true;
    const w=new THREE.Mesh(new THREE.CircleGeometry(l.r*1.2,36).rotateX(-Math.PI/2),wm);w.position.set(l.x,nivel,l.z);world.add(w);
    world.add(new THREE.Mesh(geoOrilla(l.x,l.z,l.r*1.07,H,Math.round(l.x*7+l.z*3)),plainMat));
    if(l.banca){
      const bx=l.banca.x,bz=l.banca.z;mueble(gBanca,bx,bz,Math.atan2(l.x-bx,l.z-bz));sentar(bx,bz,l.x-bx,l.z-bz,'Banca','Junto al lago, un buen lugar para pensar.');
      const mx=l.muelle.x,mz=l.muelle.z;mueble(geoMuelle(),mx,mz,Math.atan2(l.x-mx,l.z-mz),0);
    }
  }
  // plaza: banca frente al estanque, bien separada
  {const bx=PLAZA.x+1.6,bz=PLAZA.z-3,px=LAGOS[0].x,pz=LAGOS[0].z;
   mueble(gBanca,bx,bz,Math.atan2(px-bx,pz-bz));sentar(bx,bz,px-bx,pz-bz,'Banca','Junto al estanque, en el claro donde empieza todo.');}
  // mirador en la colina: plataforma con banca y la cronología de tu bosque
  {const cx0=BOX.cx-MIR.x,cz0=BOX.cz-MIR.z,dl=Math.hypot(cx0,cz0),ux=-cx0/dl,uz=-cz0/dl;   // u: de la zona hacia el mirador
   const dk=new THREE.Mesh(geoMirador(),plainMat);dk.position.set(MIR.x,MIR.y,MIR.z);dk.receiveShadow=true;dk.castShadow=true;world.add(dk);
   // la plataforma tiene la parte de arriba a +0,2 sobre MIR.y; f = hacia el bosque, p = al costado
   const fx=-ux,fz=-uz,px0=-uz,pz0=ux,dk0=.2,infoM='Desde acá se ve todo tu bosque: cada color del sendero es un año.';
   const banco=(x,z,dx,dz)=>{mueble(gBanca,x,z,Math.atan2(dx,dz),dk0);sentar(x,z,dx,dz,'Mirador',infoM);};
   // dos bancos pegados a la baranda del frente, mirando al bosque, con el telescopio en el medio
   for(const sg of[-1,1])banco(MIR.x+fx*3.7+px0*sg*2.4,MIR.z+fz*3.7+pz0*sg*2.4,fx,fz);
   mueble(geoTelescopio(),MIR.x+fx*3.7,MIR.z+fz*3.7,Math.atan2(fx,fz),dk0);
   // uno en el costado, mirando hacia afuera, y otro atrás, mirando al bosque
   banco(MIR.x-px0*3.7,MIR.z-pz0*3.7,-px0,-pz0);
   banco(MIR.x-fx*3.6,MIR.z-fz*3.6,fx,fz);
   // farolitos en tres esquinas (se prenden de noche) y un mástil con banderín en la cuarta
   {const L=[],cab=[];
    for(const [a,b] of[[1,1],[-1,1],[-1,-1]]){const x=MIR.x+px0*a*4+fx*b*4,z=MIR.z+pz0*a*4+fz*b*4;L.push({x,y:MIR.y+dk0,z,s:1,ry:0});cab.push({x,y:MIR.y+dk0+2.2,z,s:1,ry:0});}
    instanced(geoFarol(),plainMat,L,true);
    const lm=instanced(new THREE.SphereGeometry(.16,8,6),new THREE.MeshBasicMaterial({color:0xffe3a0}),cab,false);lm.material.userData.own=true;lanterns.push(lm);
    mueble(geoBandera(),MIR.x+px0*4+fx*-4,MIR.z+pz0*4+fz*-4,0,dk0);}
   addSign('Mirador','Tus años, vistos desde arriba',MIR.x-uz*2.8,MIR.z+ux*2.8,Math.atan2(-ux,-uz));
   // pizarra grande con la portada del Wrapped, al costado de la plataforma y mirando hacia ella
   const px=-uz,pz=ux,meses=mesesDe(plants);
   dibujarPortada(pizCv,plants);
   const tex=new THREE.CanvasTexture(pizCv);tex.anisotropy=4;tex.generateMipmaps=false;tex.minFilter=THREE.LinearFilter;
   const bm=new THREE.MeshBasicMaterial({map:tex,fog:false});bm.userData.own=true;
   const tab=new THREE.Group();tab.position.set(MIR.x+px*5.8,MIR.y,MIR.z+pz*5.8);tab.rotation.y=Math.atan2(-px,-pz);
   const rg=rngOf(19),mad=col(0x5e3a1a);
   tab.add(new THREE.Mesh(merge([paint(new THREE.BoxGeometry(.18,3.4,.18).translate(-3.2,1.7,0),mad,rg,.3),paint(new THREE.BoxGeometry(.18,3.4,.18).translate(3.2,1.7,0),mad,rg,.3),
     paint(new THREE.BoxGeometry(6.9,4.0,.12).translate(0,3.2,-.05),col(0x7a4e26),rg,.3)]),plainMat));
   const cara=new THREE.Mesh(new THREE.PlaneGeometry(6.4,3.6),bm);cara.position.set(0,3.2,.03);tab.add(cara);pizarra=cara;
   world.add(tab);}

  mapa.montar({PATH,caja:BOX,lagos:LAGOS,plaza:PLAZA,descansos,mirador:MIR,colorTramo:i=>colorAnioCSS(yearAt(i*.5),70,62)});
  $('#tl').value=0;
  cronData=mesesDe(plants);

  // estadísticas
  const total=plants.reduce((a,p)=>a+p.min,0),deadN=items.filter(i=>i.dead).length;
  $('#stats').innerHTML=`<span><b>${items.length-deadN}</b> árboles</span><span><b>${Math.round(total/60)}</b> h de foco</span><span><b>${new Set(plants.map(p=>p.species)).size}</b> especies</span>`+(deadN?`<span><b>${deadN}</b> secos</span>`:'');

  // ===== adornos con los modelos del pack: pasto, flores, hongos, helechos, rocas, guijarros y pétalos =====
  if(hayAssets()){
    const ra=rngOf(55),f=Q.flores/200,L=new Map();
    const poner=(nombre,x,z,s,extra)=>{if(!tiene(nombre))return;let a=L.get(nombre);if(!a){a=[];L.set(nombre,a);}a.push(Object.assign({x,y:H(x,z),z,s,ry:ra()*6.28},extra));};
    const elige=a=>a[Math.floor(ra()*a.length)];
    const cerca=(x,z,r)=>fijos.some(t=>Math.hypot(x-t.x,z-t.z)<t.r+r);
    // al costado del camino, por fuera del cordón
    const aLoLargo=(n,dMin,dMax,fn)=>{for(let k=0;k<n;k++){
      const pt=pathAt(ra()*PATH.len),sg=ra()<.5?-1:1,o=W_CAMINO+.4+dMin+ra()*(dMax-dMin),x=pt.x-pt.tz*sg*o,z=pt.z+pt.tx*sg*o;
      if(Math.hypot(x-PLAZA.x,z-PLAZA.z)<R0+1.5||!libre(x,z,0)||cerca(x,z,.6))continue;fn(x,z);}};
    // repartidos por todo el bosque, lejos del camino
    const alAzar=(n,margen,fn)=>{for(let k=0,t=0;k<n&&t<n*6;t++){
      const x=BOX.cx+(ra()*2-1)*(BOX.hx+4),z=BOX.cz+(ra()*2-1)*(BOX.hz+4);if(!libre(x,z,margen)||cerca(x,z,.6))continue;k++;fn(x,z);}};
    const N=(n,k=1)=>Math.round(n*f*k);
    const pastos=['Grass_Common_Short','Grass_Common_Tall','Grass_Wispy_Short','Grass_Wispy_Tall'],flores=['Flower_3_Group','Flower_3_Single','Flower_4_Single'];
    const guij=['Pebble_Round_1','Pebble_Round_2','Pebble_Round_3','Pebble_Round_4','Pebble_Round_5','Pebble_Square_1','Pebble_Square_2','Pebble_Square_3','Pebble_Square_4','Pebble_Square_5','Pebble_Square_6'];
    const petalos=['Petal_1','Petal_2','Petal_3','Petal_4','Petal_5'],rocas=['Rock_Medium_1','Rock_Medium_2','Rock_Medium_3'],plantas=['Plant_1','Plant_7'];
    aLoLargo(N(380),0,1.6,(x,z)=>poner(elige(pastos),x,z,.3+ra()*.2));
    alAzar(N(700,areaK),3.5,(x,z)=>poner(elige(pastos),x,z,.3+ra()*.25));
    aLoLargo(N(70),.2,2.2,(x,z)=>poner(elige(flores),x,z,.22+ra()*.14));
    alAzar(N(150,areaK),4,(x,z)=>poner(elige(flores),x,z,.22+ra()*.16));
    aLoLargo(N(90),0,1.2,(x,z)=>poner(ra()<.5?'Clover_1':'Clover_2',x,z,.35+ra()*.2));
    alAzar(N(110,areaK),3.5,(x,z)=>poner(ra()<.5?'Clover_1':'Clover_2',x,z,.35+ra()*.2));
    aLoLargo(N(170),0,.9,(x,z)=>poner(elige(petalos),x,z,.6+ra()*.5));
    aLoLargo(N(230),.05,1.0,(x,z)=>poner(elige(guij),x,z,.5+ra()*.5));
    alAzar(N(60,areaK),3,(x,z)=>poner(elige(guij),x,z,.6+ra()*.6));
    alAzar(N(22,areaK),9,(x,z)=>poner(elige(rocas),x,z,.22+ra()*.28));
    aLoLargo(N(34),.5,3,(x,z)=>poner('Mushroom_Common',x,z,.6+ra()*.4));
    alAzar(N(30,areaK),5,(x,z)=>poner('Mushroom_Common',x,z,.6+ra()*.4));
    alAzar(N(48,areaK),6,(x,z)=>poner('Fern_1',x,z,.09+ra()*.05));
    alAzar(N(26,areaK),9,(x,z)=>poner('Bush_Common_Flowers',x,z,.45+ra()*.3));
    alAzar(N(55,areaK),5,(x,z)=>poner(elige(plantas),x,z,.35+ra()*.3));
    // orilla de los lagos grandes: helechos, flores, trébol y pasto, sin piedras (ni tapar la banca y el muelle, sobre el eje x)
    for(const l of LAGOS){
      if(l.plaza)continue;
      for(let k=0;k<24;k++){
        const a=ra()*6.283;if(Math.abs(Math.sin(a))<.5)continue;
        const rr=l.r*(1.6+ra()*.6),x=l.x+Math.cos(a)*rr,z=l.z+Math.sin(a)*rr;if(!libre(x,z,0))continue;
        const t=k%5;
        if(t===0)poner('Fern_1',x,z,.09+ra()*.05);else if(t===1||t===2)poner(elige(flores),x,z,.22+ra()*.14);
        else if(t===3)poner(ra()<.5?'Clover_1':'Clover_2',x,z,.4+ra()*.2);else poner(elige(pastos),x,z,.3+ra()*.2);
      }
    }
    // jardín alrededor de la plataforma del mirador (sin tapar el cartel grande, que está del lado +p)
    {const mx=BOX.cx-MIR.x,mz=BOX.cz-MIR.z,ml=Math.hypot(mx,mz)||1,mpx=mz/ml,mpz=-mx/ml,ac=['Flower_3_Group','Flower_3_Single','Flower_4_Single','Bush_Common_Flowers','Fern_1','Clover_1'];
     for(let k=0;k<30;k++){
       const a=ra()*6.283,dx=Math.cos(a),dz=Math.sin(a);if(dx*mpx+dz*mpz>.7)continue;
       const rr=5.6+ra()*2.6,x=MIR.x+dx*rr,z=MIR.z+dz*rr,n=ac[k%ac.length];
       poner(n,x,z,n==='Bush_Common_Flowers'?.4+ra()*.2:n==='Fern_1'?.09+ra()*.04:.22+ra()*.14);
     }}
    // piedras alrededor de cada fogata
    for(const r of restInfo)for(let k=0;k<10;k++){const a=k/10*6.283+ra()*.4,rr=.85+ra()*.25;poner(elige(guij),r.fx+Math.cos(a)*rr,r.fz+Math.sin(a)*rr,.7+ra()*.4);}
    // al pie de cada cartel y de cada poste de año: guijarros, una flor y pasto
    for(const t of [...carteles,...hitos])for(let k=0;k<5;k++){
      const a=ra()*6.283,rr=.55+ra()*.5,x=t.x+Math.cos(a)*rr,z=t.z+Math.sin(a)*rr;
      if(k<2)poner(elige(guij),x,z,.5+ra()*.4);else if(k===2)poner(elige(flores),x,z,.22+ra()*.1);else if(k===3)poner(ra()<.5?'Clover_1':'Clover_2',x,z,.4+ra()*.2);else poner(elige(pastos),x,z,.28+ra()*.15);
    }
    for(const [nombre,arr] of L)instanciar(world,nombre,arr,{sombra:/^Rock_/.test(nombre)});
  }

  irAInicio();auto=false;setAutoBtn();
  applyMood();
}

function addSign(title,sub,x,z,ry){
  const cv=document.createElement('canvas');cv.width=512;cv.height=200;const g=cv.getContext('2d');
  g.fillStyle='#c4955a';g.fillRect(0,0,512,200);
  for(let i=0;i<16;i++){g.strokeStyle=`rgba(90,55,20,${.07+Math.random()*.1})`;g.lineWidth=2+Math.random()*3;g.beginPath();const y=Math.random()*200;g.moveTo(0,y);g.bezierCurveTo(170,y+8,340,y-8,512,y+4);g.stroke();}
  g.strokeStyle='#6b4420';g.lineWidth=12;g.strokeRect(6,6,500,188);
  g.fillStyle='#2b1a0b';g.textAlign='center';g.font='900 62px Nunito, sans-serif';g.fillText(title,256,98,470);
  g.font='800 34px Nunito, sans-serif';g.fillText(sub,256,152,470);
  const tex=new THREE.CanvasTexture(cv);tex.anisotropy=4;
  const fm=new THREE.MeshLambertMaterial({map:tex});fm.userData.own=true;
  const grp=new THREE.Group();const y0=H(x,z);grp.position.set(x,y0,z);grp.rotation.y=ry;
  const wood=paint(new THREE.BoxGeometry(1.62,.66,.07).translate(0,1.35,0),col(0x7a4e26),rngOf(1),.3);
  const posts=[-.72,.72].map(px=>paint(new THREE.CylinderGeometry(.05,.06,1.75,6).translate(px,.85,0),col(0x5e3a1a),rngOf(2),.2));
  const lantern=paint(new THREE.BoxGeometry(.16,.2,.16).translate(.72,1.82,0),col(0x3a2a1a),rngOf(3),.2);
  grp.add(new THREE.Mesh(merge([wood,...posts,lantern]),plainMat));
  const face=new THREE.PlaneGeometry(1.5,.586);
  const f1=new THREE.Mesh(face,fm);f1.position.set(0,1.35,.04);grp.add(f1);
  const f2=new THREE.Mesh(face.clone(),fm);f2.position.set(0,1.35,-.04);f2.rotation.y=Math.PI;grp.add(f2);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(.065,8,6),new THREE.MeshBasicMaterial({color:0xffc56b}));glow.material.userData.own=true;glow.position.set(.72,1.82,0);grp.add(glow);lanterns.push(glow);
  grp.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  world.add(grp);
}

/* ================= partículas ================= */
function dotTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.8)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}
const DOT=dotTex();
const NF=Q.luciernagas,ffPos=new Float32Array(NF*3),ffSeed=[];
const ffGeo=new THREE.BufferGeometry();ffGeo.setAttribute('position',new THREE.BufferAttribute(ffPos,3));
const fireflies=new THREE.Points(ffGeo,new THREE.PointsMaterial({map:DOT,color:0xd8ff7a,size:.22,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
fireflies.frustumCulled=false;scene.add(fireflies);
for(let i=0;i<NF;i++)ffSeed.push({x:0,z:0,y:0,p:Math.random()*100,r:.3+Math.random()*.8,set:false});
const NL=Q.hojas,lfPos=new Float32Array(NL*3),lfCol=new Float32Array(NL*3),lfS=[];
const lfGeo=new THREE.BufferGeometry();lfGeo.setAttribute('position',new THREE.BufferAttribute(lfPos,3));lfGeo.setAttribute('color',new THREE.BufferAttribute(lfCol,3));
const leaves=new THREE.Points(lfGeo,new THREE.PointsMaterial({map:DOT,size:.13,vertexColors:true,transparent:true,depthWrite:false,alphaTest:.05}));
leaves.frustumCulled=false;scene.add(leaves);
const leafCols=[hsl(.27,.6,.45),hsl(.08,.8,.55),hsl(.95,.6,.8),hsl(.13,.8,.55)];
for(let i=0;i<NL;i++){const c=leafCols[i%4];lfCol.set([c.r,c.g,c.b],i*3);lfS.push({x:0,y:-99,z:0,v:.3+Math.random()*.5,p:Math.random()*10});}

/* ================= hora del día ================= */
const MOODS=[
  {id:'hora dorada',top:0x6f9fd0,hor:0xffd9a8,bot:0xa8b878,sun:[-.55,.32,.4],sunC:0xffc27a,sunI:1,hs:0xfff0d8,hg:0x6a7a3c,hi:.72,fog:[28,135],stars:.06,night:false},
  {id:'día',top:0x5aa0dc,hor:0xe6f0e0,bot:0x9cc48a,sun:[.45,.75,.35],sunC:0xfff0d0,sunI:.95,hs:0xfff4e0,hg:0x5a7f3a,hi:.75,fog:[35,150],stars:0,night:false},
  {id:'atardecer',top:0x3d5fa6,hor:0xffb07a,bot:0x8a6a4a,sun:[-.75,.16,.45],sunC:0xff9c55,sunI:1.1,hs:0xffd2b8,hg:0x4a5530,hi:.62,fog:[22,120],stars:.15,night:false},
  {id:'noche',top:0x060b1e,hor:0x1a2a4c,bot:0x090d16,sun:[.35,.6,-.45],sunC:0xbcd0ff,sunI:.3,hs:0x7088c8,hg:0x0e160c,hi:.38,fog:[8,60],stars:1,night:true},
];
const fauna=crearFauna(scene,{H,Q,DOT}),clima=crearClima(scene,{Q}),humo=crearHumo(scene,{Q,DOT});
/* luz cálida real en las fogatas más cercanas (solo en calidad alta; las demás tienen solo el brillo dibujado) */
const fireL=[];for(let i=0;i<Q.luces;i++){const l=new THREE.PointLight(0xff9a45,0,13,1.7);scene.add(l);fireL.push(l);}
function updateFireLights(t){
  if(!fireL.length)return;
  const arr=flames.map(f=>({f,d:Math.hypot(f.g.position.x-cam.position.x,f.g.position.z-cam.position.z)})).sort((a,b)=>a.d-b.d);
  fireL.forEach((l,i)=>{
    const o=arr[i];if(!o||o.d>40){l.intensity=0;return;}
    l.position.set(o.f.g.position.x,o.f.g.position.y+.6,o.f.g.position.z);
    const fl=.85+.15*Math.sin(t*11+o.f.p)+.06*Math.sin(t*23);
    l.intensity=(MN.night?1.9:MN.stars>=.05?1.3:.7)*fl*(1-smooth(25,40,o.d));
  });
}
const mapa=crearMapa($('#map'),(dx,dz,u)=>irAXZ(BOX.cx+dx*u,BOX.cz+dz*u));   // dx,dz: píxeles desde el centro; u: unidades de mundo por píxel

/* el último modo es "auto": el día avanza solo (día → atardecer → noche → atardecer…, 30 s por tramo) */
let moodI=0,tAuto=0,mAcc=0,MN=MOODS[0];const NM=MOODS.length,SEC=[1,0,2,3,2,0];   // día → hora dorada → atardecer → noche → atardecer → hora dorada
setNoche(()=>MN.night);
function mezclaAuto(){
  const ph=(tAuto/30)%SEC.length,i=Math.floor(ph),f=smooth(0,1,ph-i),a=MOODS[SEC[i]],b=MOODS[SEC[(i+1)%SEC.length]];
  const cc=(x,y)=>new THREE.Color(x).lerp(new THREE.Color(y),f).getHex(),nn=(x,y)=>x+(y-x)*f;
  return {id:'auto',top:cc(a.top,b.top),hor:cc(a.hor,b.hor),bot:cc(a.bot,b.bot),sunC:cc(a.sunC,b.sunC),hs:cc(a.hs,b.hs),hg:cc(a.hg,b.hg),
    sun:[0,1,2].map(k=>nn(a.sun[k],b.sun[k])),sunI:nn(a.sunI,b.sunI),hi:nn(a.hi,b.hi),
    fog:[nn(a.fog[0],b.fog[0]),nn(a.fog[1],b.fog[1])],stars:nn(a.stars,b.stars),night:f>.5?b.night:a.night};
}
function applyMood(){
  const m=moodI<NM?MOODS[moodI]:mezclaAuto(),cl=clima.actual();MN=m;
  skyU.top.value.set(m.top);skyU.hor.value.set(m.hor);skyU.bot.value.set(m.bot);skyU.sunD.value.set(...m.sun).normalize();skyU.sunC.value.set(m.sunC);skyU.stars.value=m.stars;
  sun.color.set(m.sunC);sun.intensity=m.sunI*cl.luz;hemi.color.set(m.hs);hemi.groundColor.set(m.hg);hemi.intensity=m.hi*(.5+.5*cl.luz);
  scene.fog.color.set(m.hor);const lejos=cielo?60:atMirador||vuelo?2.4:1;scene.fog.near=m.fog[0]*cl.fog*lejos;scene.fog.far=m.fog[1]*cl.fog*lejos;
  fireflies.visible=m.night||m.stars>=.05;lamp.intensity=m.night?1.1:0;
  for(const l of lanterns)l.visible=m.night;
  $('#bMood').textContent='Hora: '+m.id;
}
$('#bMood').addEventListener('click',()=>{moodI=(moodI+1)%(NM+1);if(moodI===NM)tAuto=0;applyMood();});
$('#bWeather').addEventListener('click',()=>{const c=clima.ciclar();setLluvia(!!c.lluvia);$('#bWeather').textContent='Clima: '+c.id;applyMood();});
/* ================= controles ================= */
const pos=new THREE.Vector3(),vel=new THREE.Vector2();let yaw=0,pitch=0,auto=false,autoS=0,bob=0,lastStep=0;
const keys={};
let sitting=null,eyeH=1.62,seatNear=null,atMirador=false,photo=false,tlDrag=false,tOrb=0;
addEventListener('keydown',e=>{
  if(wrappedAbierto())return;
  keys[e.code]=true;if(e.repeat)return;
  if(e.code==='KeyE'&&!cielo&&!vuelo)toggleSit();
  if(e.code==='KeyH')togglePhoto();
  if(e.code==='Escape'&&photo)togglePhoto();
  if(e.code==='Escape'&&ambient)toggleAmbient();
});
addEventListener('keyup',e=>{keys[e.code]=false;});
canvas.addEventListener('click',()=>{if(!isTouch&&!wrappedAbierto()){try{const r=canvas.requestPointerLock();r&&r.catch&&r.catch(()=>{});}catch(e){}}});
addEventListener('mousemove',e=>{
  if(wrappedAbierto())return;
  if(document.pointerLockElement===canvas){yaw-=e.movementX*.0022;pitch-=e.movementY*.0022;}
  else if(e.buttons===1&&!isTouch){yaw-=e.movementX*.004;pitch-=e.movementY*.004;}
  pitch=Math.max(-1.3,Math.min(1.3,pitch));
});
const joy=$('#joy'),knob=$('#knob');let joyId=null,jx=0,jy=0,lookId=null,lx=0,ly=0;
joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(e.pointerId);moveJoy(e);});
joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)moveJoy(e);});
const endJoy=e=>{if(e.pointerId===joyId){joyId=null;jx=jy=0;knob.style.transform='';}};
joy.addEventListener('pointerup',endJoy);joy.addEventListener('pointercancel',endJoy);
function moveJoy(e){const r=joy.getBoundingClientRect();let dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;const m=Math.hypot(dx,dy),max=r.width/2-10;if(m>max){dx*=max/m;dy*=max/m;}knob.style.transform=`translate(${dx}px,${dy}px)`;jx=dx/max;jy=dy/max;}
canvas.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&lookId===null){lookId=e.pointerId;lx=e.clientX;ly=e.clientY;}});
canvas.addEventListener('pointermove',e=>{if(e.pointerId===lookId&&!wrappedAbierto()){yaw-=(e.clientX-lx)*.005;pitch-=(e.clientY-ly)*.005;pitch=Math.max(-1.3,Math.min(1.3,pitch));lx=e.clientX;ly=e.clientY;}});
const endLook=e=>{if(e.pointerId===lookId)lookId=null;};
canvas.addEventListener('pointerup',endLook);canvas.addEventListener('pointercancel',endLook);
function setAutoBtn(){$('#bAuto').classList.toggle('on',auto);$('#bAuto').textContent=auto?'Paseo: en marcha':'Paseo';}
$('#bAuto').addEventListener('click',()=>{terminarVuelo();salirCielo();sitting=null;auto=!auto;if(auto){const[s,d]=nearestS(pos.x,pos.z);autoS=d<6?s:0;}setAutoBtn();});

/* ----- sentarse ----- */
const hint=$('#hint');
function seatNearest(){let b=null,bd=2.4;for(const s of seats){const d=Math.hypot(s.x-pos.x,s.z-pos.z);if(d<bd){bd=d;b=s;}}return b;}
function sit(s){sitting=s;auto=false;setAutoBtn();pos.set(s.x,0,s.z);vel.set(0,0);yaw=Math.atan2(-s.dx,-s.dz);pitch=-.08;}
function stand(){if(!sitting)return;pos.x+=sitting.dx*.9;pos.z+=sitting.dz*.9;sitting=null;}
function toggleSit(){if(sitting){stand();return;}const s=seatNear||seatNearest();if(s)sit(s);}
const FRASES=['Respirá hondo: tu bosque también crece cuando descansás.','Un rato de pausa también es parte del trabajo.','Mirá el fuego un momento. No hay apuro.','Lo que plantaste hasta acá ya es un bosque.','Tomá agua y estirá los hombros.'];
function updateHint(){
  if(sitting){hint.hidden=false;hint.textContent=FRASES[Math.abs(Math.round(sitting.x*7+sitting.z*13))%FRASES.length]+' '+(sitting.info||'')+(isTouch?' Tocá acá para levantarte.':' (E o caminar para levantarte)');return;}
  seatNear=seatNearest();
  if(seatNear){hint.hidden=false;hint.textContent=isTouch?'Tocá para sentarte':'E: sentarte';}else hint.hidden=true;
}
hint.addEventListener('click',toggleSit);

/* ----- teletransportes: plaza, mirador y minimapa ----- */
function updateViewBtn(){$('#bView').textContent=atMirador?'Al bosque':'Mirador';$('#bEvol').hidden=!atMirador;}
function limitarPos(){   // no se puede ir más lejos de WALK_OUT fuera de la zona (las colinas del mirador sí)
  if(fuera(pos.x,pos.z)<=WALK_OUT)return;
  let a=0,b=1;
  for(let k=0;k<10;k++){const m=(a+b)/2;if(fuera(BOX.cx+(pos.x-BOX.cx)*m,BOX.cz+(pos.z-BOX.cz)*m)>WALK_OUT)b=m;else a=m;}
  pos.x=BOX.cx+(pos.x-BOX.cx)*a;pos.z=BOX.cz+(pos.z-BOX.cz)*a;
}
function irAInicio(){
  terminarVuelo();salirCielo();sitting=null;const p0=pathAt(0);pos.set(PLAZA.x+1.4,0,PLAZA.z);yaw=Math.atan2(-p0.tx,-p0.tz);pitch=-.05;vel.set(0,0);setMirador(false);
}
function irAlMirador(){
  terminarVuelo();salirCielo();applyMood();sitting=null;auto=false;setAutoBtn();const dx=BOX.cx-MIR.x,dz=BOX.cz-MIR.z,d=Math.hypot(dx,dz)||1;
  pos.set(MIR.x,0,MIR.z);yaw=Math.atan2(-dx/d,-dz/d);pitch=-.3;vel.set(0,0);setMirador(true);
}
function irAXZ(x,z){
  terminarVuelo();salirCielo();applyMood();sitting=null;auto=false;setAutoBtn();
  pos.set(x,0,z);limitarPos();
  const[s,dd]=nearestS(pos.x,pos.z);if(dd<5){const p=pathAt(s);pos.x=p.x;pos.z=p.z;}   // si toca cerca del camino, cae sobre el camino
  vel.set(0,0);setMirador(Math.hypot(pos.x-MIR.x,pos.z-MIR.z)<14);
}
$('#bView').addEventListener('click',()=>{if(atMirador&&!cielo)irAInicio();else irAlMirador();});

/* ----- desde el cielo: todo el bosque a la vista, girando despacio; arrastrar gira e inclina, rueda o W/S acercan ----- */
const TAN=Math.tan(20*Math.PI/180);
function entrarCielo(){
  if(!items.length||cielo)return;
  terminarVuelo();
  sitting=null;auto=false;setAutoBtn();vel.set(0,0);
  const vertical=cam.aspect<1,ancho=vertical?BOX.hz:BOX.hx,fondo=vertical?BOX.hx:BOX.hz;
  const d=Math.max(ancho/(TAN*cam.aspect),fondo*.85/TAN)*1.05;
  cielo={d,max:d*1.3,quieto:0,yaw,pitch,antes:{yaw,pitch,mirador:atMirador},ultimo:null};
  yaw=vertical?Math.PI/2:0;pitch=vertical?-1:-.8;cielo.yaw=yaw;
  const chico=innerWidth<560?.65:1;for(const r of ROTULOS)r.sp.scale.set(.085*chico,.032*chico,1);cielo.pitch=pitch;
  cam.fov=40;cam.far=6000;cam.updateProjectionMatrix();
  setMirador(true);updateViewBtn();applyMood();if(LEJOS)LEJOS.escala.value=1.8;
  document.body.classList.add('cielo');$('#bSky').classList.add('on');$('#bSky').textContent='Bajar';
  actualizarArboles(true);setReveal(evolF);
}
function salirCielo(){
  if(!cielo)return;
  const a=cielo.antes;cielo=null;yaw=a.yaw;pitch=a.pitch;
  cam.fov=72;cam.far=600;cam.updateProjectionMatrix();if(LEJOS)LEJOS.escala.value=1;
  for(const r of ROTULOS)r.sp.visible=false;
  document.body.classList.remove('cielo');$('#bSky').classList.remove('on');$('#bSky').textContent='Cielo';
  setMirador(a.mirador);updateViewBtn();applyMood();actualizarArboles(true);
}
function camaraCielo(dt,mx,mz){
  const c=cielo,tocado=mx||mz||yaw!==c.yaw||pitch!==c.pitch;
  c.quieto=tocado?0:c.quieto+dt;
  if(c.quieto>3&&!REDUCE)yaw+=dt*.04;
  yaw+=mx*dt*.8;c.d=Math.max(60,Math.min(c.max,c.d*(1-mz*dt*1.2)));
  pitch=Math.max(-1.3,Math.min(-.35,pitch));c.yaw=yaw;c.pitch=pitch;
  const h=Math.cos(-pitch)*c.d;
  cam.position.set(BOX.cx+Math.sin(yaw)*h,Math.sin(-pitch)*c.d,BOX.cz+Math.cos(yaw)*h);cam.lookAt(BOX.cx,0,BOX.cz);
  const L=Math.round(evolF*items.length);for(const r of ROTULOS)r.sp.visible=r.id<L;
}
addEventListener('wheel',e=>{if(cielo)cielo.d=Math.max(60,Math.min(cielo.max,cielo.d*(e.deltaY>0?1.12:.89)));},{passive:true});
$('#bSky').addEventListener('click',()=>{if(cielo)salirCielo();else entrarCielo();});

/* ----- volar: desde cualquier lugar, se avanza hacia donde se mira (Espacio sube, C baja) ----- */
const ALT_MAX=90;
function volar(){
  if(vuelo||!items.length)return;
  salirCielo();sitting=null;auto=false;setAutoBtn();vel.set(0,0);
  setMirador(false);
  vuelo={y:H(pos.x,pos.z)+11};pitch=-.25;
  $('#bFly').textContent='Aterrizar';$('#bFly').classList.add('on');document.body.classList.add('volando');updateViewBtn();applyMood();
  aviso(isTouch?'Joystick para volar: vas hacia donde mirás.':'W para volar hacia donde mirás · Espacio sube · C baja · Shift más rápido');
}
function terminarVuelo(){
  if(!vuelo)return;
  vuelo=null;$('#bFly').textContent='Volar';$('#bFly').classList.remove('on');document.body.classList.remove('volando');updateViewBtn();applyMood();
}
function moverVuelo(dt,mx,mz){
  const rapido=keys.ShiftLeft||keys.ShiftRight?2.5:1,v=11*rapido,cp=Math.cos(pitch),sube=(keys.Space?1:0)-(keys.KeyC?1:0);
  const picada=Math.sign(pitch)*Math.max(0,Math.abs(pitch)-.3);   // mirar un poco abajo para ver el bosque no te hace bajar
  const k=Math.min(1,dt*3);   // inercia suave
  vel.x+=(mx*v-vel.x)*k;vel.y+=(mz*v-vel.y)*k;
  pos.x+=(-Math.sin(yaw)*cp*vel.y+Math.cos(yaw)*vel.x)*dt;pos.z+=(-Math.cos(yaw)*cp*vel.y-Math.sin(yaw)*vel.x)*dt;
  limitarPos();
  vuelo.y=Math.max(H(pos.x,pos.z)+5,Math.min(ALT_MAX,vuelo.y+(Math.sin(picada)*vel.y*1.4+sube*8*rapido)*dt));
}
let avisoT=0;
function aviso(txt){const t=$('#tuto');t.innerHTML=`<p>${txt}</p>`;t.classList.add('show');t.onclick=()=>t.classList.remove('show');clearTimeout(avisoT);avisoT=setTimeout(()=>t.classList.remove('show'),5000);}
addEventListener('keydown',e=>{if(vuelo&&e.code==='Space')e.preventDefault();});   // que Espacio no apriete el botón enfocado
addEventListener('keyup',e=>{if(vuelo&&e.code==='Space')e.preventDefault();});
$('#bFly').addEventListener('click',e=>{
  e.currentTarget.blur();
  if(vuelo){terminarVuelo();irAXZ(pos.x,pos.z);}else volar();
});

/* ----- evolución del bosque (en el mirador): los árboles aparecen en orden cronológico ----- */
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
function evolTxt(){
  const L=Math.round(evolF*items.length);
  if(!items.length||L>=items.length)return cielo?isTouch?'Todo tu bosque · arrastrá para girar, joystick para acercar':'Todo tu bosque · arrastrá para girar, rueda para acercar':'En el mirador · cada color del sendero es un año';
  return 'Evolución: '+cap(mfmt.format(items[Math.max(0,L-1)].p.d))+' · '+L+' árboles';
}
function setReveal(f){
  evolF=f;const L=Math.round(f*items.length);
  actualizarArboles(true);   // los árboles posteriores a la fecha todavía no existen
  if(atMirador){tl.value=Math.round(f*1000);tll.textContent=evolTxt();where.textContent=evolTxt();where.style.display='block';}
}
function setMirador(v){
  if(v===atMirador)return;
  atMirador=v;playing=false;document.body.classList.toggle('mirador',v);$('#bEvol').textContent='Evolución ▶';updateViewBtn();applyMood();
  setReveal(1);
  if(!v)tll.textContent='Línea de tiempo';
}
let evolT=0;
function tickEvol(dt){
  if(!playing)return;
  evolF=Math.min(1,evolF+dt/Math.min(45,Math.max(12,items.length/16)));   // ~26 s para 420 árboles; nunca más de 45 s
  evolT+=dt;if(evolT>.1||evolF>=1){evolT=0;setReveal(evolF);}
  if(evolF>=1){playing=false;$('#bEvol').textContent='Evolución ▶';}
}
$('#bEvol').addEventListener('click',()=>{
  if(playing)playing=false;else{if(evolF>=1)setReveal(0);playing=true;}
  $('#bEvol').textContent=playing?'Pausa':'Evolución ▶';
});

/* ----- cronología (ventana con el gráfico mes a mes y año a año) ----- */
const cron=$('#cron');
function mostrarCronologia(){
  if(document.exitPointerLock)document.exitPointerLock();
  dibujarCronologia($('#cronCv'),cronData,yi=>colorAnioCSS(yi));cron.classList.add('show');
}
$('#bCron').addEventListener('click',mostrarCronologia);
$('#cronX').addEventListener('click',()=>cron.classList.remove('show'));
cron.addEventListener('pointerdown',e=>{if(e.target===cron)cron.classList.remove('show');});

/* ----- modo ambiente: sin interfaz, recorrido solo, día que avanza y sonido (para dejarlo de fondo) ----- */
let ambient=false;
function toggleAmbient(){
  ambient=!ambient;document.body.classList.toggle('ambient',ambient);
  if(document.exitPointerLock)document.exitPointerLock();
  if(ambient){
    sitting=null;moodI=NM;tAuto=28;applyMood();
    if(!sonidoActivo())$('#bSound').click();
    irAInicio();auto=true;autoS=0;setAutoBtn();
  }else{auto=false;setAutoBtn();}
}
$('#bAmb').addEventListener('click',toggleAmbient);$('#aExit').addEventListener('click',toggleAmbient);

/* ----- resumen del bosque ----- */
const sum=$('#sum'),sumBox=$('#sumBox');
function mostrarResumen(){
  if(!items.length)return;
  if(document.exitPointerLock)document.exitPointerLock();
  const r=calcularResumen(PLANTS,items),hh=r.hora==null?'':`${r.hora}:00 a ${r.hora+1}:00`;
  sumBox.innerHTML=`<h2>Tu bosque</h2><p class="sub">Desde ${esc(r.desde)}</p>
  <div class="grid"><div class="c"><b>${r.arboles}</b><span>árboles plantados</span></div><div class="c"><b>${r.horas} h</b><span>de foco</span></div>
  <div class="c"><b>${r.dias}</b><span>días con foco</span></div><div class="c"><b>${r.mejorRacha}</b><span>días seguidos, tu mejor racha</span></div></div>
  <ul>${r.mejorMes?`<li>Tu mejor mes: <b>${esc(r.mejorMes)}</b> (${r.mejorMesHoras} h)</li>`:''}${r.especie?`<li>Especie preferida: <b>${esc(r.especie)}</b></li>`:''}${r.etiqueta?`<li>Etiqueta más usada: <b>${esc(r.etiqueta)}</b></li>`:''}${hh?`<li>Hora favorita para concentrarte: <b>${hh}</b></li>`:''}<li>Sesión más larga: <b>${r.larga} min</b></li>${r.secos?`<li>Árboles secos: <b>${r.secos}</b></li>`:''}</ul>
  <button id="sumX" class="on">Seguir paseando</button>`;
  sum.classList.add('show');$('#sumX').onclick=()=>sum.classList.remove('show');
}
$('#bSum').addEventListener('click',mostrarResumen);

/* ----- Wrapped: se ve en la pizarra del mirador; la cámara se pone enfrente ----- */
function verWrapped(){
  if(!PLANTS.length||wrappedAbierto())return;
  if(!atMirador||cielo||vuelo)irAlMirador();
  if(document.exitPointerLock)document.exitPointerLock();
  for(const k in keys)keys[k]=false;
  auto=false;setAutoBtn();vel.set(0,0);
  abrirWrapped(PLANTS,pizCv);
}
$('#bWrap').addEventListener('click',verWrapped);$('#bWrapMir').addEventListener('click',e=>{e.currentTarget.blur();verWrapped();});
const rayoP=new THREE.Raycaster();let abajo=null;
canvas.addEventListener('pointerdown',e=>{abajo={x:e.clientX,y:e.clientY};if(wrappedAbierto())apretarWrapped();});
canvas.addEventListener('pointerup',e=>{
  const r=canvas.getBoundingClientRect();
  if(wrappedAbierto()){soltarWrapped((e.clientX-r.left)/r.width);return;}
  if(!abajo||!pizarra||Math.hypot(e.clientX-abajo.x,e.clientY-abajo.y)>8)return;
  const fijo=document.pointerLockElement===canvas;   // con el mouse tomado se apunta con la cruz
  rayoP.setFromCamera(fijo?{x:0,y:0}:{x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},cam);
  const h=rayoP.intersectObject(pizarra,false)[0];
  if(h&&h.distance<30)verWrapped();
});
/* mezcla la cámara del paseo con la que mira la pizarra de frente (entera, también con el celular parado) */
const pC=new THREE.Vector3(),pN=new THREE.Vector3(),pOjo=new THREE.Vector3(),pQ=new THREE.Quaternion(),pM=new THREE.Matrix4();
function camaraPizarra(dt){
  const meta=wrappedAbierto()?1:0;
  foco=REDUCE?meta:foco+(meta-foco)*Math.min(1,dt*4);
  if(foco<.002||!pizarra){foco=0;return;}
  pizarra.getWorldPosition(pC);pizarra.getWorldDirection(pN);
  const tg=Math.tan(cam.fov*Math.PI/360),dist=Math.max(1.8/tg/.78,3.2/(tg*cam.aspect)/.96);   // deja lugar abajo para los botones
  pOjo.copy(pC).addScaledVector(pN,dist);
  pQ.setFromRotationMatrix(pM.lookAt(pOjo,pC,cam.up));
  cam.position.lerp(pOjo,foco);cam.quaternion.slerp(pQ,foco);
}
sum.addEventListener('pointerdown',e=>{if(e.target===sum)sum.classList.remove('show');});

/* ----- modo foto: oculta la interfaz y guarda una captura ----- */
function togglePhoto(){photo=!photo;document.body.classList.toggle('photo',photo);if(photo&&document.exitPointerLock)document.exitPointerLock();}
$('#bPhoto').addEventListener('click',togglePhoto);$('#pExit').addEventListener('click',togglePhoto);
$('#pShot').addEventListener('click',()=>{
  renderer.render(scene,cam);   // en la misma tarea: el buffer todavía tiene la imagen
  canvas.toBlob(b=>{if(!b)return;const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='bosque-'+new Date().toISOString().slice(0,10)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);});
  const f=$('#flash');f.classList.remove('go');void f.offsetWidth;f.classList.add('go');
});

/* ----- línea de tiempo ----- */
const tl=$('#tl'),tll=$('#tll');
tl.addEventListener('input',()=>{
  if(!items.length)return;
  if(atMirador){playing=false;$('#bEvol').textContent='Evolución ▶';setReveal(tl.value/1000);return;}   // en el mirador la barra es la evolución
  terminarVuelo();tlDrag=true;sitting=null;auto=false;setAutoBtn();
  const s=S0+tl.value/1000*(items[items.length-1].s-S0),p=pathAt(s);
  pos.set(p.x,0,p.z);yaw=Math.atan2(-p.tx,-p.tz);pitch=-.05;vel.set(0,0);updateWhere();
});
tl.addEventListener('change',()=>{tlDrag=false;tl.blur();});

/* ----- menú plegable (celular y pantallas angostas) ----- */
const bMenu=$('#bMenu'),menuAbierto=()=>document.body.classList.contains('menu-open');
function setMenu(o){document.body.classList.toggle('menu-open',o);bMenu.setAttribute('aria-expanded',String(o));}
bMenu.addEventListener('click',()=>setMenu(!menuAbierto()));
$('#btns').addEventListener('click',e=>{const x=e.target.closest('button');if(x&&x.dataset.close!==undefined)setMenu(false);});   // las acciones grandes cierran el menú
addEventListener('pointerdown',e=>{if(menuAbierto()&&!e.target.closest('#btns,#bMenu'))setMenu(false);});

/* ----- tutorial de la primera visita ----- */
function tutorial(){
  if(localStorage.getItem('bosqueTuto'))return;localStorage.setItem('bosqueTuto','1');
  const t=$('#tuto'),k=isTouch?'Tocá':'E';
  t.innerHTML=`<h3>Cómo recorrer tu bosque</h3><p>${isTouch?'Joystick para caminar; arrastrá el otro dedo para mirar.':'Click para mirar, WASD para caminar, Shift para correr.'}</p>
  <p>Apuntá a un árbol para ver su sesión: cuanto más alto, más tiempo estudiaste. Cada fogata es un descanso (${k} para sentarte). <b>Paseo</b> te lleva solo por el sendero y el <b>Menú</b> de arriba tiene hora, clima, sonido y más. El mapa te lleva al <b>Mirador</b>, donde se ve cada año de lejos: el sendero cambia de color con cada año.</p><p><small>Tocá para cerrar</small></p>`;
  t.classList.add('show');const off=()=>t.classList.remove('show');t.onclick=off;setTimeout(off,15000);
}

/* ================= mirar un árbol ================= */
const ray=new THREE.Raycaster();ray.far=16;
const info=$('#info'),where=$('#where');
const dfmt=new Intl.DateTimeFormat('es-AR',{weekday:'short',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const mfmt=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric'});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let lastPick=-2;
function pick(){
  ray.setFromCamera({x:0,y:0},cam);
  const hit=ray.intersectObjects(pickables,false)[0];
  const idx=hit?hit.object.userData.ids[hit.instanceId]:-1;
  if(idx===lastPick)return;lastPick=idx;
  if(idx<0){info.style.display='none';return;}
  const it=items[idx],p=it.p;
  info.innerHTML=`<h3>${esc(it.dead?'Árbol seco':p.species)}</h3>
  <p>${esc(dfmt.format(p.d))}</p>
  <p><b>${p.min} min</b>${p.tag?` · <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${it.tc||'#999'}"></span> ${esc(p.tag)}`:''}${p.trees>1?' · '+p.trees+' árboles':''}</p>
  ${it.dead?'<p class="dead">Sesión abandonada</p>':''}${p.note?`<p class="note">“${esc(p.note)}”</p>`:''}
  <p class="n">Árbol ${idx+1} de ${items.length}</p>`;
  info.style.display='block';
}
function itemAt(s){   // árbol más cercano a la distancia s del sendero (items está ordenado por s)
  let lo=0,hi=items.length-1;while(lo<hi){const m=(lo+hi)>>1;if(items[m].s<s)lo=m+1;else hi=m;}
  return lo>0&&Math.abs(items[lo-1].s-s)<Math.abs(items[lo].s-s)?lo-1:lo;
}
function updateWhere(){
  if(!items.length||cielo)return;
  if(!vuelo)setMirador(Math.hypot(pos.x-MIR.x,pos.z-MIR.z)<14);
  if(atMirador){where.textContent=evolTxt();where.style.display='block';return;}
  const[s,d]=nearestS(pos.x,pos.z);
  if(d>(vuelo?16:7)){where.style.display='none';return;}
  const i=itemAt(s),t=mfmt.format(items[i].p.d);
  where.textContent=(vuelo?'Volando sobre ':'Caminando por ')+t+' · '+Math.round(i/(items.length-1||1)*100)+'%';where.style.display='block';
  tll.textContent=t.charAt(0).toUpperCase()+t.slice(1);
  if(!tlDrag)tl.value=Math.round(Math.max(0,Math.min(1,(items[i].s-S0)/((items[items.length-1].s-S0)||1)))*1000);
}

/* ================= bucle ================= */
const clock=new THREE.Clock();let acc=0,acc2=0;
function animParticles(dt,t){
  const m=MN;
  if(fireflies.visible){for(let i=0;i<NF;i++){const f=ffSeed[i];
    if(!f.set||Math.hypot(f.x-pos.x,f.z-pos.z)>24){const a=Math.random()*6.28,d=3+Math.random()*20;f.x=pos.x+Math.cos(a)*d;f.z=pos.z+Math.sin(a)*d;f.y=H(f.x,f.z)+.4+Math.random()*2;f.set=true;}
    const k=t*.6+f.p;ffPos[i*3]=f.x+Math.sin(k)*f.r;ffPos[i*3+1]=f.y+Math.sin(k*1.7)*.3;ffPos[i*3+2]=f.z+Math.cos(k*.8)*f.r;}
    ffGeo.attributes.position.needsUpdate=true;fireflies.material.opacity=.6+.4*Math.sin(t*3);}
  for(let i=0;i<NL;i++){const l=lfS[i];
    if(l.y<H(l.x,l.z)||Math.hypot(l.x-pos.x,l.z-pos.z)>20){const a=Math.random()*6.28,d=3+Math.random()*16;l.x=pos.x+Math.cos(a)*d;l.z=pos.z+Math.sin(a)*d;l.y=H(l.x,l.z)+2+Math.random()*4;}
    l.y-=l.v*dt;l.x+=Math.sin(t*1.3+l.p)*.5*dt+.25*dt;l.z+=Math.cos(t*.9+l.p)*.4*dt;
    lfPos[i*3]=l.x;lfPos[i*3+1]=l.y;lfPos[i*3+2]=l.z;}
  lfGeo.attributes.position.needsUpdate=true;leaves.visible=!m.night;
}
let fpsT=0,fpsN=0;
function loop(){
  const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;U.time.value=t;
  let mx=0,mz=0;
  if(keys.KeyW||keys.ArrowUp)mz+=1;if(keys.KeyS||keys.ArrowDown)mz-=1;
  if(keys.KeyD||keys.ArrowRight)mx+=1;if(keys.KeyA||keys.ArrowLeft)mx-=1;
  if(joyId!==null){mx+=jx;mz-=jy;}
  if(wrappedAbierto()){mx=0;mz=0;vel.set(0,0);}
  const enIntro=$('#intro').style.display!=='none';
  if(sitting&&Math.abs(mx)+Math.abs(mz)>.25)stand();
  if(auto&&(Math.abs(mx)+Math.abs(mz)>.15)){auto=false;setAutoBtn();}
  let speed=0;
  if(vuelo&&!enIntro){moverVuelo(dt,mx,mz);}
  else if(sitting||cielo){vel.set(0,0);}   // sentado: no camina
  else if(auto&&PATH){
    autoS+=2.1*dt;if(autoS>=PATH.len-2){if(ambient){irAInicio();autoS=0;}else{auto=false;setAutoBtn();mostrarResumen();}}
    const p=pathAt(autoS);const tx=p.x,tz=p.z;pos.x+=(tx-pos.x)*Math.min(1,dt*3);pos.z+=(tz-pos.z)*Math.min(1,dt*3);
    const ty=Math.atan2(-p.tx,-p.tz);let dy=ty-yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));yaw+=dy*Math.min(1,dt*2);pitch+=(-.04-pitch)*Math.min(1,dt*1.5);speed=2.1;
  }else{
    const run=keys.ShiftLeft||keys.ShiftRight?2:1,m=Math.min(1,Math.hypot(mx,mz));
    const tx=m?mx/Math.hypot(mx,mz)*m*3.6*run:0,tz=m?mz/Math.hypot(mx,mz)*m*3.6*run:0;
    vel.x+=(tx-vel.x)*Math.min(1,dt*8);vel.y+=(tz-vel.y)*Math.min(1,dt*8);
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);
    pos.x+=(fx*vel.y+rx*vel.x)*dt;pos.z+=(fz*vel.y+rz*vel.x)*dt;speed=vel.length();
  }
  if(!vuelo)limitarPos();   // se puede subir a las colinas del mirador
  bob+=speed*dt*2.3;const st=Math.floor(bob/Math.PI);if(st!==lastStep&&speed>.5){lastStep=st;step();}
  const by=!REDUCE&&speed>.3?Math.abs(Math.sin(bob))*.038*Math.min(1,speed/3):0;
  eyeH+=((sitting?1.15:1.62)-eyeH)*Math.min(1,dt*5);
  const resp=sitting&&!REDUCE?Math.sin(t*1.3)*.012:0;   // sentado la cámara respira apenas
  cam.position.set(pos.x,vuelo?vuelo.y:H(pos.x,pos.z)+eyeH+by+resp,pos.z);cam.rotation.set(pitch,yaw,resp*.3);
  if(enIntro){   // detrás de la pantalla de inicio la cámara sobrevuela el bosque
    tOrb+=REDUCE?0:dt;const a=tOrb*.05,r=Math.max(BOX.hx,BOX.hz)*.8+14;
    cam.position.set(BOX.cx+Math.cos(a)*r,34,BOX.cz+Math.sin(a)*r);cam.lookAt(BOX.cx,3,BOX.cz);
  }
  if(cielo&&!enIntro)camaraCielo(dt,mx,mz);
  if(tickWrapped(dt)&&pizarra)pizarra.material.map.needsUpdate=true;
  camaraPizarra(dt);
  sky.position.copy(cam.position);
  const sd=skyU.sunD.value;sun.position.set(cam.position.x+sd.x*90,cam.position.y+sd.y*90,cam.position.z+sd.z*90);sun.target.position.copy(cam.position);
  lamp.position.set(cam.position.x,cam.position.y+.4,cam.position.z);
  animParticles(dt,t);
  fauna.update(dt,t,pos,!MN.night);clima.update(dt,cam.position);humo.update(dt,t,cam.position,flames);updateFireLights(t);
  for(const f of flames){const k=Math.sin(t*9+f.p)*.5+.5;f.a.scale.set(1,.8+k*.5,1);f.a.rotation.y+=dt*2;f.b.scale.set(1,.8+(1-k)*.5,1);f.g.material.opacity=(MN.night?.65:.35)+k*.15;}
  tickEvol(dt);
  if(moodI===NM){tAuto+=dt;mAcc+=dt;if(mAcc>.25){mAcc=0;applyMood();}}
  acc+=dt;if(acc>.12){acc=0;if(cielo){info.style.display='none';lastPick=-2;}else pick();if(enIntro||cielo||vuelo)hint.hidden=true;else updateHint();mapa.dibujar(pos,yaw);
    let fk=0,ak=0;   // cercanía a una fogata / a un lago → sonido
    for(const f of flames)fk=Math.max(fk,1-Math.hypot(f.g.position.x-pos.x,f.g.position.z-pos.z)/20);
    for(const l of LAGOS)ak=Math.max(ak,1-(Math.hypot(l.x-pos.x,l.z-pos.z)-l.r)/18);
    setCerca(Math.max(0,fk),Math.max(0,ak));}
  acc2+=dt;if(acc2>.5){acc2=0;if(PATH)updateWhere();}
  actualizarArboles();
  actualizarVisibles(cam,170);   // solo se dibujan las celdas de modelos cercanas y a la vista
  renderer.render(scene,cam);
  /* resolución adaptativa: si baja de ~45 fps reduce la resolución; si sobra, la sube */
  fpsT+=dt;fpsN++;
  if(fpsT>=1.5){const fps=fpsN/fpsT;fpsT=0;fpsN=0;
    let np=pr;if(fps<45&&pr>.6)np=Math.max(.6,pr-.2);else if(fps>57&&pr<PR_MAX)np=Math.min(PR_MAX,pr+.1);
    if(np!==pr){pr=np;renderer.setPixelRatio(pr);renderer.setSize(innerWidth,innerHeight,false);}}
  requestAnimationFrame(loop);
}

/* ================= carga ================= */
/* el bosque nunca espera mucho a las descargas: si los modelos tardan, se planta con árboles simples
   y al terminar de bajar se vuelve a plantar en el mismo lugar */
const bosqueDemo=()=>Object.assign(normalize(demoPlants()),{demo:true});
let pedido=0,pack=null,andando=false;
const carga=(h,t)=>{const c=$('#carga');c.hidden=!(t&&h<t);if(!c.hidden)c.textContent=`Cargando árboles 3D… ${h}/${t}`;};
const pausa=ms=>new Promise(r=>setTimeout(r,ms));
async function plantar(plants,n,espera){
  const todo=Promise.all([pack,cargarModelos(new Set(plants.map(p=>p.species)),matModelo,carga)]);
  const aTiempo=await Promise.race([todo.then(()=>true),pausa(espera).then(()=>false)]);
  if(n!==pedido)return false;   // mientras cargaba se eligió otro archivo
  build(plants);lastPick=-2;
  if(!andando){andando=true;loop();}
  if(!aTiempo)todo.then(()=>{if(n===pedido)reconstruir();});
  return true;
}
function reconstruir(){
  const p=pos.clone(),enCielo=!!cielo,y=enCielo?cielo.antes.yaw:yaw,pt=enCielo?cielo.antes.pitch:pitch,a=auto,as=autoS,alto=vuelo&&vuelo.y;
  build(PLANTS);
  pos.copy(p);yaw=y;pitch=pt;auto=a;autoS=as;setAutoBtn();lastPick=-2;
  if(enCielo)entrarCielo();else if(alto){volar();vuelo.y=alto;pitch=pt;}
}
async function start(plants){
  cerrarWrapped();
  if(!plants.length){$('#err').textContent='No encontré sesiones en ese archivo.';$('#intro').style.display='grid';return;}
  $('#stats').textContent='Plantando tu bosque…';
  if(await plantar(plants,++pedido,2500)){$('#intro').style.display='none';tutorial();}
}
/* el archivo se guarda solo en este navegador (localStorage); no se sube a ningún lado */
const KEY='bosque3d.datos';
function cargarTexto(t,guardar){
  const plantas=leerArchivo(t);
  if(guardar){try{localStorage.setItem(KEY,t);}catch(e){}}
  $('#bForget').hidden=false;return start(plantas);
}
function readFile(f){
  if(!f)return;const r=new FileReader();
  r.onload=()=>{try{cargarTexto(String(r.result),true);}catch(e){$('#err').textContent='No pude leer el archivo: '+e.message;$('#intro').style.display='grid';}};
  r.readAsText(f);
}
$('#file').addEventListener('change',e=>readFile(e.target.files[0]));
$('#file2').addEventListener('change',e=>readFile(e.target.files[0]));
$('#demo').addEventListener('click',()=>start(bosqueDemo()));
$('#bForget').addEventListener('click',()=>{try{localStorage.removeItem(KEY);}catch(e){}location.reload();});

await cargarCatalogo();   // nombres de especies → modelos .glb, y colores de suelo (si falla, usa los procedurales)
pack=cargarAssets(matAsset).catch(e=>console.warn('modelos del pack:',e));   // pasto, flores, rocas y losas
/* si ya cargó su archivo antes, el bosque se abre solo; si no, detrás del inicio se ve el de ejemplo */
let guardado=null;try{guardado=localStorage.getItem(KEY);}catch(e){}
if(guardado){try{await cargarTexto(guardado,false);}catch(e){console.warn(e);try{localStorage.removeItem(KEY);}catch(_){}guardado=null;}}
if(!guardado)await plantar(bosqueDemo(),pedido,1200);

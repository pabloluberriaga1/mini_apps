/* ===== catálogo de modelos y suelos =====
   Lee catalogo.json y carga de assets/ los .glb de las especies que aparecen en tus sesiones.
   Cada modelo queda como UNA geometría + un material con su textura, para dibujarlo instanciado
   y con viento. Si una especie no tiene modelo, se usa el árbol procedural. */

/* colores del suelo (HSL, 0..1); catalogo.json → "suelo" los pisa */
export const SUELO={terreno:{h:.25,s:.45,l:.34},sendero:{h:.1,s:.22,l:.68}};   // sendero: vereda clara; su h además es el color del 1.er año

const porNombre=new Map();   // nombre de especie normalizado → entrada del catálogo
const modelos=new Map();     // ruta del modelo → {geo,mat,hoja} (null si no cargó)
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();

export async function cargarCatalogo(url='catalogo.json'){
  let cfg;
  try{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)return;cfg=await r.json();}
  catch(e){console.warn('catalogo.json no disponible:',e);return;}
  if(cfg.suelo){for(const k of ['terreno','sendero'])if(cfg.suelo[k])Object.assign(SUELO[k],cfg.suelo[k]);}
  for(const e of cfg.especies||[])if(e&&e.modelo)for(const n of e.nombres||[])porNombre.set(norm(n),e);
}

/* descarga los modelos de esas especies (cada uno una sola vez). hacerMat(textura,conColor) crea su material */
export async function cargarModelos(especies,hacerMat,avance=()=>{}){
  if(!THREE.GLTFLoader){console.warn('GLTFLoader no cargó: se usan árboles procedurales.');return;}
  const faltan=new Set();
  for(const s of especies){const e=porNombre.get(norm(s));if(e&&!modelos.has(e.modelo))faltan.add(e);}
  const loader=new THREE.GLTFLoader();
  let hechos=0;const total=faltan.size;if(total)avance(0,total);
  await Promise.all([...faltan].map(async e=>{
    try{
      const gltf=await new Promise((ok,no)=>loader.load('assets/'+e.modelo,ok,undefined,no));
      modelos.set(e.modelo,aModelo(gltf.scene,e.altura||3,hacerMat));
    }catch(err){modelos.set(e.modelo,null);console.warn('No pude cargar el modelo',e.modelo,err);}
    avance(++hechos,total);
  }));
}

/* devuelve el modelo {geo,mat,hoja} de esa especie, o null si no hay */
export function modeloPara(especie){
  const e=porNombre.get(norm(especie));
  return e&&modelos.get(e.modelo)||null;
}

/* escena glTF → una geometría apoyada en y=0, de la altura pedida y no más ancha que ANCHO_MAX */
const ANCHO_MAX=3.6;
function aModelo(root,altura,hacerMat){
  root.updateMatrixWorld(true);
  // se copia vértice por vértice: el toNonIndexed() de three r128 lee mal los atributos entrelazados
  const P=[],UV=[],C=[],I=[];let mapa=null,conColor=false;
  root.traverse(o=>{
    if(!o.isMesh||!o.geometry.attributes.position)return;
    const a=o.geometry.attributes,p=a.position,uv=a.uv,vc=a.color,ind=o.geometry.index,m=Array.isArray(o.material)?o.material[0]:o.material;
    const base=P.length/3,v=new THREE.Vector3();
    mapa=mapa||m.map;conColor=conColor||!!vc;
    for(let i=0;i<p.count;i++){
      v.set(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(o.matrixWorld);
      P.push(v.x,v.y,v.z);UV.push(uv?uv.getX(i):0,uv?uv.getY(i):0);
      C.push(vc?vc.getX(i):1,vc?vc.getY(i):1,vc?vc.getZ(i):1);
    }
    const n=ind?ind.count:p.count;
    for(let i=0;i<n;i++)I.push(base+(ind?ind.getX(i):i));
  });
  if(!P.length)throw new Error('el modelo no tiene mallas');
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  if(conColor)geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  geo.setIndex(I);
  geo.computeBoundingBox();
  const bb=geo.boundingBox,alto=(bb.max.y-bb.min.y)||1,ancho=Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z)||1;
  const k=Math.min(altura/alto,ANCHO_MAX/ancho);
  geo.translate(-(bb.max.x+bb.min.x)/2,-bb.min.y,-(bb.max.z+bb.min.z)/2);
  geo.scale(k,k,k);
  geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
  geo.userData.shape='glb';
  if(mapa){mapa.encoding=THREE.LinearEncoding;mapa.anisotropy=4;}   // el resto del mundo usa colores sin gamma
  return {geo,mat:hacerMat(mapa,conColor),hoja:colorDeCopa(geo,mapa)};
}

/* color promedio de la parte alta del modelo: con ese color se dibuja de lejos */
function colorDeCopa(geo,mapa){
  const verde=new THREE.Color(.3,.55,.25),p=geo.attributes.position,uv=geo.attributes.uv,vc=geo.attributes.color,corte=geo.boundingBox.max.y*.45;
  try{
    let d=null;const N=128;
    if(mapa&&mapa.image){const cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d');g.drawImage(mapa.image,0,0,N,N);d=g.getImageData(0,0,N,N).data;}
    else if(!vc)return verde;
    let r=0,gg=0,b=0,n=0;
    for(let i=0;i<p.count;i+=3){
      if(p.getY(i)<corte)continue;
      if(d){
        const x=Math.min(N-1,Math.max(0,Math.floor(uv.getX(i)*N))),y=Math.min(N-1,Math.max(0,Math.floor(uv.getY(i)*N))),j=(y*N+x)*4;
        r+=d[j]/255;gg+=d[j+1]/255;b+=d[j+2]/255;
      }else{r+=vc.getX(i);gg+=vc.getY(i);b+=vc.getZ(i);}
      n++;
    }
    return n?new THREE.Color(r/n,gg/n,b/n):verde;
  }catch(e){return verde;}
}

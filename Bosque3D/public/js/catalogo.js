/* ===== catálogo de modelos y suelos =====
   Lee catalogo.json y carga los .glb de assets/. Cada modelo se convierte en UNA geometría
   (con color por vértice) para poder dibujarlo instanciado y con viento, igual que los
   árboles procedurales. Si una especie no tiene modelo, se usa el árbol procedural. */
import {merge} from './arboles.js';

/* colores del suelo (HSL, 0..1); catalogo.json → "suelo" los pisa */
export const SUELO={terreno:{h:.25,s:.45,l:.34},sendero:{h:.1,s:.22,l:.68}};   // sendero: vereda clara; su h además es el color del 1.er año

const reglas=[];            // {re, key, altura}
const geos=new Map();       // key (ruta del modelo) → BufferGeometry

export async function cargarCatalogo(url='catalogo.json'){
  let cfg;
  try{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)return;cfg=await r.json();}
  catch(e){console.warn('catalogo.json no disponible:',e);return;}
  if(cfg.suelo){for(const k of ['terreno','sendero'])if(cfg.suelo[k])Object.assign(SUELO[k],cfg.suelo[k]);}
  const lista=(cfg.especies||[]).filter(e=>e&&e.match&&e.modelo);
  if(!lista.length)return;
  if(!THREE.GLTFLoader){console.warn('GLTFLoader no cargó: se usan árboles procedurales.');return;}
  const loader=new THREE.GLTFLoader();
  await Promise.all(lista.map(async e=>{
    try{
      if(!geos.has(e.modelo)){
        const gltf=await new Promise((ok,no)=>loader.load('assets/'+e.modelo,ok,undefined,no));
        geos.set(e.modelo,aGeometria(gltf.scene,e.altura||3));
      }
      reglas.push({re:new RegExp(e.match,'i'),key:e.modelo});
    }catch(err){console.warn('No pude cargar el modelo',e.modelo,err);}
  }));
}

/* devuelve la geometría del modelo para esa especie, o null si no hay */
export function modeloPara(especie){
  const r=reglas.find(r=>r.re.test(especie));
  return r?geos.get(r.key):null;
}

/* escena glTF → una BufferGeometry (position, normal, color), apoyada en y=0 y de la altura pedida */
function aGeometria(root,altura){
  root.updateMatrixWorld(true);
  const partes=[],c=new THREE.Color();
  root.traverse(o=>{
    if(!o.isMesh||!o.geometry.attributes.position)return;
    let g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);
    if(g.index)g=g.toNonIndexed();
    if(!g.attributes.normal)g.computeVertexNormals();
    const n=g.attributes.position.count,C=new Float32Array(n*3),vc=g.attributes.color;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    const matDe=i=>{
      for(const gr of g.groups)if(i>=gr.start&&i<gr.start+gr.count)return mats[gr.materialIndex]||mats[0];
      return mats[0];
    };
    for(let i=0;i<n;i++){
      const m=matDe(i);
      c.copy(m&&m.color?m.color:{r:1,g:1,b:1});
      if(c.convertLinearToSRGB)c.convertLinearToSRGB();   // el resto del mundo usa colores sin gamma
      let r=c.r,gg=c.g,b=c.b;
      if(vc){r*=vc.getX(i);gg*=vc.getY(i);b*=vc.getZ(i);}
      C[i*3]=r;C[i*3+1]=gg;C[i*3+2]=b;
    }
    const f=new THREE.BufferGeometry();
    f.setAttribute('position',g.attributes.position);f.setAttribute('normal',g.attributes.normal);
    f.setAttribute('color',new THREE.BufferAttribute(C,3));
    partes.push(f);
  });
  if(!partes.length)throw new Error('el modelo no tiene mallas');
  const geo=merge(partes);
  geo.computeBoundingBox();
  const bb=geo.boundingBox,alto=(bb.max.y-bb.min.y)||1;
  geo.translate(-(bb.max.x+bb.min.x)/2,-bb.min.y,-(bb.max.z+bb.min.z)/2);
  geo.scale(altura/alto,altura/alto,altura/alto);
  geo.computeBoundingSphere();
  geo.userData.shape='glb';
  return geo;
}

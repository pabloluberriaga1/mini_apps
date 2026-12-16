/* ===== modelos del pack "Stylized Nature MegaKit" (Quaternius, CC0) =====
   Carga los glTF de assets/nature/ conservando sus texturas (hojas y pasto con transparencia) y los dibuja
   instanciados, agrupados por celdas de 48 unidades: cada celda se muestra solo si está cerca y a la vista.
   Si algo no carga (sin internet, archivo faltante), simplemente no hay modelos y el resto del bosque sigue igual. */
const BASE='assets/nature/';
export const NOMBRES=[
  'RockPath_Square_Wide','RockPath_Square_Thin','RockPath_Square_Small_1','RockPath_Square_Small_2','RockPath_Square_Small_3',
  'Pebble_Round_1','Pebble_Round_2','Pebble_Round_3','Pebble_Round_4','Pebble_Round_5','Pebble_Square_1','Pebble_Square_2','Pebble_Square_3','Pebble_Square_4','Pebble_Square_5','Pebble_Square_6',
  'Rock_Medium_1','Rock_Medium_2','Rock_Medium_3','Grass_Common_Short','Grass_Common_Tall','Grass_Wispy_Short','Grass_Wispy_Tall',
  'Flower_3_Group','Flower_3_Single','Flower_4_Single','Fern_1','Clover_1','Clover_2','Mushroom_Common',
  'Petal_1','Petal_2','Petal_3','Petal_4','Petal_5','Bush_Common_Flowers','Plant_1','Plant_7'];

const MOD=new Map();          // nombre → [{geo, mat}]
const grupos=[];              // celdas dibujadas: {im, esfera}
export const hayAssets=()=>MOD.size>0;
export const tiene=n=>MOD.has(n);

export async function cargarAssets(hacerMat){
  if(!THREE.GLTFLoader){console.warn('GLTFLoader no cargó: sin modelos del pack.');return;}
  const loader=new THREE.GLTFLoader();
  await Promise.all(NOMBRES.map(n=>new Promise(ok=>{
    loader.load(BASE+n+'.gltf',g=>{try{MOD.set(n,aPartes(g.scene,n,hacerMat));}catch(e){console.warn('modelo',n,e);}ok();},undefined,()=>{console.warn('no cargó',n);ok();});
  })));
}

/* escena glTF → piezas (geometría con la transformación aplicada + color blanco por vértice + material) */
function aPartes(root,nombre,hacerMat){
  root.updateMatrixWorld(true);const partes=[];
  root.traverse(o=>{
    if(!o.isMesh||!o.geometry.attributes.position)return;
    const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);
    if(!g.attributes.normal)g.computeVertexNormals();
    g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
    g.computeBoundingSphere();
    partes.push({geo:g,mat:hacerMat(Array.isArray(o.material)?o.material[0]:o.material,nombre)});
  });
  if(!partes.length)throw new Error('sin mallas');
  return partes;
}

/* dibuja `lista` [{x,y,z,s,sy?,ry?,c?}] con el modelo `nombre`, en celdas que se ocultan solas */
export function instanciar(world,nombre,lista,{celda=48,sombra=false,recibe=false}={}){
  const partes=MOD.get(nombre);if(!partes||!lista.length)return;
  const cel=new Map();
  for(const o of lista){const k=Math.floor(o.x/celda)*10007+Math.floor(o.z/celda);let a=cel.get(k);if(!a){a=[];cel.set(k,a);}a.push(o);}
  const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0),P=new THREE.Vector3(),S=new THREE.Vector3();
  for(const arr of cel.values()){
    let cx=0,cy=0,cz=0,smax=0;for(const o of arr){cx+=o.x;cy+=o.y;cz+=o.z;smax=Math.max(smax,o.s);}cx/=arr.length;cy/=arr.length;cz/=arr.length;
    let rad=0;for(const o of arr)rad=Math.max(rad,Math.hypot(o.x-cx,o.z-cz));
    for(const p of partes){
      const im=new THREE.InstancedMesh(p.geo,p.mat,arr.length);
      arr.forEach((o,j)=>{
        Q.setFromAxisAngle(Y,o.ry||0);P.set(o.x,o.y,o.z);S.set(o.s,o.sy||o.s,o.s);M.compose(P,Q,S);im.setMatrixAt(j,M);
        if(o.c)im.setColorAt(j,o.c);
      });
      im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;
      im.frustumCulled=false;im.castShadow=!!sombra;im.receiveShadow=!!recibe;
      world.add(im);
      grupos.push({im,esfera:new THREE.Sphere(new THREE.Vector3(cx,cy,cz),rad+(p.geo.boundingSphere?p.geo.boundingSphere.radius:1)*smax+1)});
    }
  }
}

/* cada cuadro: solo se dibujan las celdas dentro del alcance (la niebla ya oculta lo lejano) y a la vista */
const fr=new THREE.Frustum(),mv=new THREE.Matrix4();
export function actualizarVisibles(cam,alcance=160){
  if(!grupos.length)return;
  cam.updateMatrixWorld();mv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse.copy(cam.matrixWorld).invert());fr.setFromProjectionMatrix(mv);
  const p=cam.position;
  for(const g of grupos){
    const e=g.esfera,d=Math.hypot(e.center.x-p.x,e.center.z-p.z)-e.radius;
    g.im.visible=d<alcance&&fr.intersectsSphere(e);
  }
}
export function limpiarAssets(){grupos.length=0;}

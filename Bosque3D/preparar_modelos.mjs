// Genera las versiones web de los árboles: toma modelos/arboles/3d_optimizados/*.glb y deja en
// public/assets/arboles/ una copia liviana (pocos triángulos, solo la textura de color a 1024 px
// o el color en los vértices, sin compresión especial) porque en el bosque se dibujan miles a la vez. Los originales no se tocan.
//
//   npm install -g @gltf-transform/cli   (una sola vez)
//   node preparar_modelos.mjs [triángulos=8000]
import {createRequire} from 'node:module';
import {execSync} from 'node:child_process';
import {readdirSync, mkdirSync, statSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const req = createRequire(join(execSync('npm root -g').toString().trim(), '@gltf-transform/cli/package.json'));
const usar = n => import(pathToFileURL(req.resolve(n)).href);
const {NodeIO} = await usar('@gltf-transform/core');
const {ALL_EXTENSIONS} = await usar('@gltf-transform/extensions');
const {dequantize, weld, compactPrimitive, textureCompress, prune} = await usar('@gltf-transform/functions');
const {MeshoptDecoder, MeshoptSimplifier} = await usar('meshoptimizer');
const sharp = req('sharp');

const AQUI = dirname(fileURLToPath(import.meta.url));
const ORIGEN = join(AQUI, 'modelos/arboles/3d_optimizados');
const DESTINO = process.argv[3] || join(AQUI, 'public/assets/arboles');
const OBJETIVO = Number(process.argv[2]) || 8000;

// ajustes por ID, para los que se veían borrosos con las reglas generales
const OBJETIVOS = {'016': 30000, '032': 24000};   // 016: árbol de Navidad (ya liviano, no se reduce); 032: esfera de flores
const PERMISIVOS = new Set(['048', '051', '052',   // tortas que pierden el detalle sin su textura
  '009', '013', '021', '059']);   // con costuras, pero conservan la textura sin mancharse

await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder});
mkdirSync(DESTINO, {recursive: true});

const triangulos = doc => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives())
  .reduce((a, p) => a + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0);

/* reducción normal (conserva la textura). Devuelve false si las costuras no dejan acercarse al objetivo */
function reducir(d, meta, opciones = []) {
  let llego = true;
  for (const p of d.getRoot().listMeshes().flatMap(m => m.listPrimitives())) {
    const I = new Uint32Array(p.getIndices().getArray());
    const pos = new Float32Array(p.getAttribute('POSITION').getArray());
    const uv = new Float32Array(p.getAttribute('TEXCOORD_0').getArray());
    const [salida] = MeshoptSimplifier.simplifyWithAttributes(I, pos, 3, uv, 2, [0.5, 0.5], null, Math.min(I.length, meta * 3), 1, opciones);
    if (salida.length > meta * 3 * 1.3) llego = false;
    p.getIndices().setArray(salida);
    compactPrimitive(p);
  }
  return llego;
}

/* color de la textura -> color por vértice, soldando solo por posición */
async function hornear(d,meta){
  for(const p of d.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){
    const tex=p.getMaterial().getBaseColorTexture();
    // una pieza sin textura trae un color liso (en lineal: se pasa a sRGB, que es lo que usa la app)
    const liso=p.getMaterial().getBaseColorFactor().slice(0,3).map(c=>Math.pow(c,1/2.2));
    const {data,info}=tex?await sharp(tex.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true}):{};
    const P=p.getAttribute('POSITION').getArray(),U=p.getAttribute('TEXCOORD_0')?.getArray(),I=p.getIndices().getArray();
    const n=P.length/3,mapa=new Map(),re=new Uint32Array(n),pos=[],col=[],cnt=[];
    for(let i=0;i<n;i++){
      const k=P[i*3].toFixed(4)+','+P[i*3+1].toFixed(4)+','+P[i*3+2].toFixed(4);
      let j=mapa.get(k);if(j===undefined){j=cnt.length;mapa.set(k,j);pos.push(P[i*3],P[i*3+1],P[i*3+2]);col.push(0,0,0);cnt.push(0);}
      re[i]=j;
      if(!tex){for(let c=0;c<3;c++)col[j*3+c]+=liso[c];cnt[j]++;continue;}
      const x=Math.min(info.width-1,Math.max(0,Math.floor(U[i*2]*info.width))),y=Math.min(info.height-1,Math.max(0,Math.floor(U[i*2+1]*info.height))),o=(y*info.width+x)*3;
      for(let c=0;c<3;c++)col[j*3+c]+=data[o+c]/255;cnt[j]++;
    }
    for(let j=0;j<cnt.length;j++)for(let c=0;c<3;c++)col[j*3+c]/=cnt[j];
    const pf=new Float32Array(pos),cf=new Float32Array(col),idx=new Uint32Array(I.length);for(let i=0;i<I.length;i++)idx[i]=re[I[i]];
    const metaI=Math.min(idx.length,meta*3),simplificar=f=>MeshoptSimplifier.simplifyWithAttributes(idx,pf,3,cf,3,[0.3,0.3,0.3],null,metaI,1,f)[0];
    let out=simplificar([]);
    // "Prune" descarta pedacitos sueltos: solo se acepta si no se lleva media copa (hojas separadas)
    if(out.length>metaI*1.5){const podado=simplificar(['Prune']);if(podado.length>metaI*0.7)out=podado;}
    p.setAttribute('TEXCOORD_0',null).setAttribute('POSITION',d.createAccessor().setType('VEC3').setArray(pf))
     .setAttribute('COLOR_0',d.createAccessor().setType('VEC3').setArray(cf));
    p.getIndices().setArray(out);compactPrimitive(p);p.getMaterial().setBaseColorTexture(null).setBaseColorFactor([1,1,1,1]);
  }
}
async function leer(f) {
  const d = await io.read(join(ORIGEN, f));
  for (const e of d.getRoot().listExtensionsUsed())
    if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
  for (const m of d.getRoot().listMaterials())
    m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
  // sin normales (las calcula la app): así weld() une más vértices y el archivo pesa menos
  for (const p of d.getRoot().listMeshes().flatMap(m => m.listPrimitives()))
    for (const s of p.listSemantics()) if (s !== 'POSITION' && s !== 'TEXCOORD_0') p.setAttribute(s, null);
  await d.transform(dequantize(), weld());
  return d;
}

// solo los archivos "ID_Nombre.glb" (deja afuera las segundas versiones, p. ej. *_meshopt.glb)
const archivos = readdirSync(ORIGEN).filter(f => /^\d{3}_.*\.glb$/.test(f) && !/_(webp|simplified|meshopt)/.test(f));
let total = 0;
for (const f of archivos) {
  let doc = await leer(f);
  const antes = triangulos(doc);
  let modo = 'textura';
  const id = f.slice(0, 3), meta = OBJETIVOS[id] ?? OBJETIVO;
  const conLisos = doc.getRoot().listMaterials().some(m => !m.getBaseColorTexture());
  let llego = !conLisos && (antes <= meta || reducir(doc, meta, PERMISIVOS.has(id) ? ['Permissive'] : []));
  if (!llego) {
    doc = await leer(f);
    await hornear(doc, meta);
    modo = 'color por vértice';
  }
  await doc.transform(prune(), textureCompress({encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88}));
  const salida = join(DESTINO, f);
  await io.write(salida, doc);
  total += statSync(salida).size;
  console.log(f.padEnd(40), String(antes).padStart(7), '->', String(triangulos(doc)).padStart(6), 'tri', modo, (statSync(salida).size / 1024).toFixed(0), 'KB');
}
console.log(`${archivos.length} modelos, ${(total / 1048576).toFixed(1)} MB en ${DESTINO}`);

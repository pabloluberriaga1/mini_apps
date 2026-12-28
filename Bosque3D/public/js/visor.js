/* ===== visor de árboles: elegir un modelo y mirarlo girando (para revisar cómo quedaron) =====
   El botón "Ver árbol" aparece en el bosque de ejemplo (o con ?arboles en la dirección). */
const $=s=>document.querySelector(s);
let renderer,escena,cam,pivote,lista=null,abierto=false,giro=0,incl=.15,zoom=1,quieto=9,radio=1,pedido=0;

async function cargarLista(){
  const cfg=await(await fetch('catalogo.json',{cache:'no-cache'})).json();
  lista=cfg.especies.map(e=>{const id=(/(\d{3})_/.exec(e.modelo)||[])[1]||'';return {id,nombre:e.nombres[0]||e.modelo,url:'assets/'+e.modelo};}).sort((a,b)=>a.id.localeCompare(b.id));
  $('#vSel').innerHTML=lista.map((a,i)=>`<option value="${i}">${a.id} · ${a.nombre.replace(/</g,'&lt;')}</option>`).join('');
}
function crear(){
  renderer=new THREE.WebGLRenderer({canvas:$('#vCv'),antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  escena=new THREE.Scene();cam=new THREE.PerspectiveCamera(32,1,.01,200);
  escena.add(new THREE.HemisphereLight(0xffffff,0x777755,.85));
  const luz=new THREE.DirectionalLight(0xfff4e0,.5);luz.position.set(1,2,3);cam.add(luz);escena.add(cam);
  pivote=new THREE.Group();escena.add(pivote);
}
function mostrar(url,titulo){
  const n=++pedido;$('#vInfo').textContent='Cargando…';
  new THREE.GLTFLoader().load(url,g=>{
    if(n!==pedido)return;
    for(const o of [...pivote.children]){pivote.remove(o);o.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.map&&m.material.map.dispose();m.material.dispose();}});}
    let tri=0;
    g.scene.traverse(o=>{
      if(!o.isMesh)return;const geo=o.geometry,m=o.material;
      if(!geo.attributes.normal)geo.computeVertexNormals();
      if(m.map)m.map.encoding=THREE.LinearEncoding;   // mismos colores que en el bosque
      o.material=new THREE.MeshLambertMaterial({map:m.map||null,color:m.map?0xffffff:m.color,vertexColors:!!geo.attributes.color,side:THREE.DoubleSide});
      tri+=(geo.index?geo.index.count:geo.attributes.position.count)/3;
    });
    const bb=new THREE.Box3().setFromObject(g.scene),c=bb.getCenter(new THREE.Vector3()),t=bb.getSize(new THREE.Vector3());
    g.scene.position.sub(c);pivote.add(g.scene);radio=t.length()/2||1;giro=0;zoom=1;quieto=9;
    $('#vInfo').textContent=`${titulo} · ${Math.round(tri).toLocaleString('es-AR')} triángulos`;
  },undefined,e=>{console.warn(e);if(n===pedido)$('#vInfo').textContent='No pude abrir ese modelo (si está comprimido con meshopt, probá con el original).';});
}
let antes=0;
function cuadro(t){
  if(!abierto)return;
  const dt=Math.min(.05,(t-antes)/1000||0);antes=t;
  const cv=$('#vCv'),w=cv.clientWidth,h=cv.clientHeight;
  if(cv.width!==Math.floor(w*renderer.getPixelRatio())||cv.height!==Math.floor(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
  quieto+=dt;if(quieto>2)giro+=dt*.5;
  const d=radio/Math.sin(cam.fov*Math.PI/360)*zoom/Math.min(1,cam.aspect);
  cam.position.set(Math.sin(giro)*Math.cos(incl)*d,Math.sin(incl)*d,Math.cos(giro)*Math.cos(incl)*d);cam.lookAt(0,0,0);
  renderer.render(escena,cam);requestAnimationFrame(cuadro);
}
function elegir(i){
  if(!lista||!lista.length)return;
  i=(i+lista.length)%lista.length;$('#vSel').value=i;mostrar(lista[i].url,lista[i].nombre);
}
async function abrir(){
  if(document.exitPointerLock)document.exitPointerLock();
  $('#visor').classList.add('show');
  if(!renderer)crear();
  abierto=true;requestAnimationFrame(cuadro);
  if(!lista){try{await cargarLista();elegir(0);}catch(e){$('#vInfo').textContent='No pude leer el catálogo.';}}
}
function cerrar(){abierto=false;$('#visor').classList.remove('show');}

if(new URLSearchParams(location.search).has('arboles'))document.body.classList.add('ver-arboles');
$('#bSee').addEventListener('click',abrir);$('#vX').addEventListener('click',cerrar);
$('#vSel').addEventListener('change',e=>{elegir(+e.target.value);e.target.blur();});
$('#vAnt').addEventListener('click',()=>elegir(+$('#vSel').value-1));$('#vSig').addEventListener('click',()=>elegir(+$('#vSel').value+1));
$('#vFile').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f);mostrar(u,f.name);e.target.value='';setTimeout(()=>URL.revokeObjectURL(u),60000);
});
addEventListener('keydown',e=>{if(!abierto)return;if(e.code==='Escape')cerrar();else if(e.code==='ArrowLeft'){e.preventDefault();elegir(+$('#vSel').value-1);}else if(e.code==='ArrowRight'){e.preventDefault();elegir(+$('#vSel').value+1);}});
const cv=$('#vCv');let px=null,py=0;
cv.addEventListener('pointerdown',e=>{px=e.clientX;py=e.clientY;cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',e=>{if(px===null)return;giro-=(e.clientX-px)*.01;incl=Math.max(-1.3,Math.min(1.3,incl+(e.clientY-py)*.008));px=e.clientX;py=e.clientY;quieto=0;});
cv.addEventListener('pointerup',()=>px=null);cv.addEventListener('pointercancel',()=>px=null);
cv.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();zoom=Math.max(.4,Math.min(2.5,zoom*(e.deltaY>0?1.1:.9)));},{passive:false});

// con ?arboles en la dirección, el visor se abre solo
if(document.body.classList.contains('ver-arboles'))abrir();

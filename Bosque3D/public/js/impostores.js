/* ===== árboles lejanos =====
   De cada especie se saca una "foto" de su modelo (todas en una sola textura) y de lejos se dibuja esa imagen
   sobre un plano que siempre mira a la cámara: se reconoce cada árbol y todo el bosque cuesta una sola llamada. */
const PX=256,MAX=256;   // fotos de 256 px; la textura crece según cuántas especies haya (hasta 16x16 = 4096 px)

/* modelos: [{geo,mat,w,h}] → textura con una foto por modelo, en ese orden */
export function sacarFotos(renderer,modelos){
  const n=Math.min(modelos.length,MAX);
  let LADO=1;while(LADO*LADO<n)LADO*=2;
  const rt=new THREE.WebGLRenderTarget(LADO*PX,LADO*PX,{minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter});
  rt.texture.generateMipmaps=false;
  const escena=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,100);
  escena.add(new THREE.HemisphereLight(0xffffff,0x999988,.95));
  const luz=new THREE.DirectionalLight(0xffffff,.3);luz.position.set(.4,.8,1);escena.add(luz);
  const color=renderer.getClearColor(new THREE.Color()).clone(),alfa=renderer.getClearAlpha();
  renderer.setClearColor(0x000000,0);
  for(let i=0;i<n;i++){
    const m=modelos[i],x=(i%LADO)*PX,y=Math.floor(i/LADO)*PX;
    const mat=new THREE.MeshLambertMaterial({map:m.mat.map||null,vertexColors:m.mat.vertexColors,side:THREE.DoubleSide});
    const malla=new THREE.Mesh(m.geo,mat);malla.frustumCulled=false;escena.add(malla);
    cam.left=-m.w/2;cam.right=m.w/2;cam.top=m.h;cam.bottom=0;cam.position.set(0,0,20);cam.updateProjectionMatrix();
    rt.viewport.set(x,y,PX,PX);rt.scissor.set(x,y,PX,PX);rt.scissorTest=true;
    if(i===n-1)rt.texture.generateMipmaps=true;   // una sola vez, con todas las fotos puestas
    renderer.setRenderTarget(rt);renderer.render(escena,cam);
    escena.remove(malla);mat.dispose();
  }
  renderer.setRenderTarget(null);renderer.setClearColor(color,alfa);
  rt.lado=LADO;
  return rt;
}

/* una InstancedMesh para `total` árboles lejanos. Por instancia: matriz (posición y tamaño) y celda de la foto */
export function crearLejanos(rt,total){
  const geo=new THREE.PlaneGeometry(1,1).translate(0,.5,0);
  const nor=geo.attributes.normal;for(let i=0;i<nor.count;i++)nor.setXYZ(i,0,1,0);   // se iluminan como el suelo: siguen la hora del día
  const celda=new THREE.InstancedBufferAttribute(new Float32Array(total*2),2);geo.setAttribute('celda',celda);
  const mat=new THREE.MeshLambertMaterial({map:rt.texture,alphaTest:.35}),escala={value:1};
  const LADO=rt.lado;
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uEscala=escala;sh.uniforms.uLado={value:LADO};
    sh.vertexShader='attribute vec2 celda;\nuniform float uEscala;\nuniform float uLado;\n'+sh.vertexShader
      .replace('#include <uv_vertex>',`#include <uv_vertex>
      vUv=vUv/uLado+celda;`)
      .replace('#include <project_vertex>',`vec3 pie=instanceMatrix[3].xyz;
      vec3 lado=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));   // derecha de la cámara (r128 no actualiza cameraPosition en este material)
      vec3 arriba=normalize(mix(vec3(0.,1.,0.),vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),.75));   // vista desde arriba: se inclina hacia la cámara
      vec3 mundo=pie+uEscala*(lado*position.x*length(instanceMatrix[0].xyz)+arriba*position.y*length(instanceMatrix[1].xyz));
      vec4 mvPosition=viewMatrix*vec4(mundo,1.);
      gl_Position=projectionMatrix*mvPosition;`);
  };
  const im=new THREE.InstancedMesh(geo,mat,total);
  const blanco=new THREE.Color(1,1,1);for(let i=0;i<total;i++)im.setColorAt(i,blanco);
  im.frustumCulled=false;
  return {im,celda,escala,poner(j,matriz,color,foto){
    im.setMatrixAt(j,matriz);im.setColorAt(j,color);celda.setXY(j,(foto%LADO)/LADO,Math.floor(foto/LADO)/LADO);
  },listo(n){im.count=n;im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true;celda.needsUpdate=true;}};
}

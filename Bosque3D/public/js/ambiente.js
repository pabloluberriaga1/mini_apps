/* ===== ambiente cálido: humo y chispas de las fogatas más cercanas ===== */
export function crearHumo(scene,{Q,DOT}){
  const NS=Q.humo,NC=Math.round(NS*.55);
  const mk=(n,size,color)=>{
    const pos=new Float32Array(n*3),col=new Float32Array(n*3),g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));
    const pts=new THREE.Points(g,new THREE.PointsMaterial({map:DOT,size,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
    pts.frustumCulled=false;pts.visible=false;scene.add(pts);
    const S=[];for(let i=0;i<n;i++)S.push({age:Math.random(),v:.12+Math.random()*.12,ox:(Math.random()-.5)*.3,oz:(Math.random()-.5)*.3,ph:Math.random()*10});
    return {pts,pos,col,g,S,color};
  };
  const humo=mk(NS,.85,[.2,.19,.18]),chispas=mk(NC,.11,[1,.55,.15]);
  const paso=(sys,dt,t,near,alto,deriva,rapido)=>{
    const {pos,col,S,color}=sys;
    for(let i=0;i<S.length;i++){
      const p=S[i],f=near[i%near.length].f.g.position;
      p.age+=dt*p.v*rapido;
      if(p.age>=1){p.age=0;p.ox=(Math.random()-.5)*.3;p.oz=(Math.random()-.5)*.3;}
      const k=p.age;
      pos[i*3]=f.x+p.ox+Math.sin(t*.7+p.ph)*k*deriva+k*.6;
      pos[i*3+1]=f.y+.1+k*alto;
      pos[i*3+2]=f.z+p.oz+Math.cos(t*.6+p.ph)*k*deriva*.7;
      const a=Math.min(1,k*6)*Math.pow(1-k,rapido>1?2:1.2);   // aparece rápido y se apaga despacio
      col[i*3]=color[0]*a;col[i*3+1]=color[1]*a;col[i*3+2]=color[2]*a;
    }
    sys.g.attributes.position.needsUpdate=true;sys.g.attributes.color.needsUpdate=true;
  };
  return {
    /* flames: [{g: sprite con la posición de la fogata}] · solo anima las 3 fogatas a menos de 45 unidades */
    update(dt,t,cam,flames){
      const near=flames.map(f=>({f,d:Math.hypot(f.g.position.x-cam.x,f.g.position.z-cam.z)})).filter(o=>o.d<45).sort((a,b)=>a.d-b.d).slice(0,3);
      humo.pts.visible=chispas.pts.visible=near.length>0;
      if(!near.length)return;
      paso(humo,dt,t,near,3.6,.9,1);
      paso(chispas,dt,t,near,2.2,.5,3);
    }
  };
}

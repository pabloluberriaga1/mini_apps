/* ===== fauna: aves en el cielo y mariposas cerca del suelo (solo de día) ===== */
export function crearFauna(scene,{H,Q,DOT}){
  /* aves: una malla instanciada con forma de V; el aleteo es escalar Y con un seno */
  const bg=new THREE.BufferGeometry();
  bg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([
    .55,0,0, -.35,.22,-1.1, -.15,0,0,
    .55,0,0, -.15,0,0,      -.35,.22,1.1]),3));
  const aves=new THREE.InstancedMesh(bg,new THREE.MeshBasicMaterial({color:0x2c3a44,side:THREE.DoubleSide}),Math.max(1,Q.aves));
  aves.frustumCulled=false;aves.count=Q.aves;scene.add(aves);
  const A=[];for(let i=0;i<Q.aves;i++)A.push({a:Math.random()*6.28,r:12+Math.random()*50,h:18+Math.random()*22,
    w:(.1+Math.random()*.16)*(Math.random()<.5?-1:1),f:Math.random()*6,fs:6+Math.random()*3,s:1+Math.random()*.6});
  const M=new THREE.Matrix4(),Qt=new THREE.Quaternion(),P=new THREE.Vector3(),Sc=new THREE.Vector3(),Y=new THREE.Vector3(0,1,0);
  let cx=0,cz=0,init=false;

  /* mariposas: puntos de colores que revolotean alrededor de quien camina */
  const N=Q.mariposas,pp=new Float32Array(N*3),pc=new Float32Array(N*3),Bf=[];
  const cols=[new THREE.Color(0xffa94d),new THREE.Color(0xfff3a0),new THREE.Color(0xffffff),new THREE.Color(0x9fd4ff),new THREE.Color(0xff9ec4)];
  for(let i=0;i<N;i++){const c=cols[i%cols.length];pc.set([c.r,c.g,c.b],i*3);
    Bf.push({x:0,z:0,a:Math.random()*6.28,v:.5+Math.random()*.9,p:Math.random()*10,hy:Math.random()*.9,set:false});}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pp,3));g.setAttribute('color',new THREE.BufferAttribute(pc,3));
  const maripo=new THREE.Points(g,new THREE.PointsMaterial({map:DOT,size:.2,vertexColors:true,transparent:true,depthWrite:false,alphaTest:.05}));
  maripo.frustumCulled=false;scene.add(maripo);

  return {
    update(dt,t,pos,dia){
      aves.visible=maripo.visible=dia;
      if(!dia)return;
      if(!init){cx=pos.x;cz=pos.z;init=true;}
      cx+=(pos.x-cx)*Math.min(1,dt*.4);cz+=(pos.z-cz)*Math.min(1,dt*.4);
      for(let i=0;i<A.length;i++){const b=A[i];
        b.a+=b.w*dt;b.f+=b.fs*dt;
        const sg=b.w<0?-1:1;
        P.set(cx+Math.cos(b.a)*b.r,b.h+Math.sin(b.f*.3)*.8,cz+Math.sin(b.a)*b.r);
        Qt.setFromAxisAngle(Y,-b.a-sg*Math.PI/2);
        Sc.set(b.s,Math.sin(b.f),b.s);
        M.compose(P,Qt,Sc);aves.setMatrixAt(i,M);}
      aves.instanceMatrix.needsUpdate=true;
      for(let i=0;i<N;i++){const b=Bf[i];
        if(!b.set||Math.hypot(b.x-pos.x,b.z-pos.z)>22){const a=Math.random()*6.28,d=3+Math.random()*17;b.x=pos.x+Math.cos(a)*d;b.z=pos.z+Math.sin(a)*d;b.set=true;}
        b.a+=Math.sin(t*1.7+b.p)*2.2*dt;
        b.x+=Math.cos(b.a)*b.v*dt;b.z+=Math.sin(b.a)*b.v*dt;
        pp[i*3]=b.x;pp[i*3+1]=H(b.x,b.z)+.5+b.hy+Math.sin(t*4+b.p)*.18;pp[i*3+2]=b.z;}
      g.attributes.position.needsUpdate=true;
    }
  };
}

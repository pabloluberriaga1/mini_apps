/* ===== clima: despejado, niebla y lluvia =====
   fog: multiplicador de la distancia de niebla · luz: multiplicador de la luz · lluvia: 0/1 */
export const CLIMAS=[
  {id:'despejado',fog:1,  luz:1,   lluvia:0},
  {id:'niebla',   fog:.35,luz:.85, lluvia:0},
  {id:'lluvia',   fog:.55,luz:.62, lluvia:1},
];

export function crearClima(scene,{Q}){
  const N=Q.lluvia,pos=new Float32Array(N*6),D=[];
  for(let i=0;i<N;i++)D.push({x:0,y:-99,z:0,v:16+Math.random()*8,set:false});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const lluvia=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xbcd0e8,transparent:true,opacity:.5,fog:false,depthWrite:false}));
  lluvia.frustumCulled=false;lluvia.visible=false;scene.add(lluvia);
  let i=0;
  return {
    actual:()=>CLIMAS[i],
    ciclar(){i=(i+1)%CLIMAS.length;lluvia.visible=!!CLIMAS[i].lluvia;return CLIMAS[i];},
    update(dt,cam){
      if(!lluvia.visible)return;
      for(let k=0;k<N;k++){const d=D[k];
        if(!d.set||d.y<cam.y-3){d.x=cam.x+(Math.random()-.5)*28;d.z=cam.z+(Math.random()-.5)*28;d.y=cam.y+Math.random()*14;d.set=true;}
        d.y-=d.v*dt;
        pos[k*6]=d.x;pos[k*6+1]=d.y;pos[k*6+2]=d.z;
        pos[k*6+3]=d.x+.04;pos[k*6+4]=d.y+.75;pos[k*6+5]=d.z;}
      g.attributes.position.needsUpdate=true;
    }
  };
}

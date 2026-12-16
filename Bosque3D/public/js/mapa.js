/* ===== minimapa: el sendero coloreado por año, lagos, descansos, mirador y vos.
   Tocar el mapa te lleva a ese punto. ===== */
export function crearMapa(cv,irA){
  const ctx=cv.getContext('2d'),S=cv.width;
  let base=null,sc=1,cx=0,cz=0;
  const w2c=(x,z)=>[S/2+(x-cx)*sc,S/2+(z-cz)*sc];

  function montar({PATH,caja,colorTramo,descansos,mirador,lagos,plaza}){
    cx=caja.cx;cz=caja.cz;
    sc=(S/2-10)/(Math.max(caja.hx,caja.hz)+50);
    base=document.createElement('canvas');base.width=base.height=S;
    const g=base.getContext('2d');
    g.fillStyle='rgba(22,50,32,.62)';g.beginPath();g.arc(S/2,S/2,S/2-1,0,6.283);g.fill();
    const[x0,z0]=w2c(caja.cx-caja.hx,caja.cz-caja.hz);
    g.fillStyle='rgba(140,190,110,.3)';g.fillRect(x0,z0,caja.hx*2*sc,caja.hz*2*sc);
    g.fillStyle='#6cc0e8';
    for(const l of lagos){const[x,y]=w2c(l.x,l.z);g.beginPath();g.arc(x,y,Math.max(2,l.r*1.07*sc),0,6.283);g.fill();}
    g.lineWidth=2.6;g.lineCap='round';
    for(let i=1;i<PATH.n;i++){
      const[a,b]=w2c(PATH.x[i-1],PATH.z[i-1]),[c,d]=w2c(PATH.x[i],PATH.z[i]);
      g.strokeStyle=colorTramo(i);g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke();
    }
    {const[x,y]=w2c(plaza.x,plaza.z);g.fillStyle='#e8dcc0';g.beginPath();g.arc(x,y,Math.max(3,plaza.r*sc),0,6.283);g.fill();}
    g.fillStyle='#ffb703';
    for(const d of descansos){const[x,y]=w2c(d.x,d.z);g.beginPath();g.arc(x,y,2.8,0,6.283);g.fill();}
    if(mirador){const[x,y]=w2c(mirador.x,mirador.z);g.fillStyle='#fff';g.beginPath();g.moveTo(x,y-5);g.lineTo(x+4.5,y+3.5);g.lineTo(x-4.5,y+3.5);g.closePath();g.fill();}
  }

  function dibujar(pos,yaw){
    ctx.clearRect(0,0,S,S);
    if(base)ctx.drawImage(base,0,0);
    const[px,py]=w2c(pos.x,pos.z),fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    ctx.fillStyle='#fff';ctx.strokeStyle='#163220';ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(px+fx*7,py+fz*7);
    ctx.lineTo(px-fx*4-fz*4.5,py-fz*4+fx*4.5);
    ctx.lineTo(px-fx*4+fz*4.5,py-fz*4-fx*4.5);
    ctx.closePath();ctx.fill();ctx.stroke();
  }

  /* irA(dx,dz,u): píxeles desde el centro del mapa y unidades de mundo por píxel */
  cv.addEventListener('pointerdown',e=>{
    e.preventDefault();e.stopPropagation();
    const r=cv.getBoundingClientRect(),k=S/r.width;
    irA((e.clientX-r.left)*k-S/2,(e.clientY-r.top)*k-S/2,1/sc);
  });
  return {montar,dibujar};
}

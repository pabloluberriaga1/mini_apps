/* ===== cronología: horas de foco por mes (barras) y árboles acumulados (línea), con los años
   del mismo color que el borde del sendero. Se dibuja en un canvas (ventana y cartel del mirador). ===== */
const INI=['E','F','M','A','M','J','J','A','S','O','N','D'];

/* meses seguidos desde la primera hasta la última sesión (los vacíos quedan en 0) */
export function mesesDe(plants){
  if(!plants.length)return[];
  const f=plants[0].d,l=plants[plants.length-1].d,k0=f.getFullYear()*12+f.getMonth(),k1=l.getFullYear()*12+l.getMonth();
  const out=[];for(let k=k0;k<=k1;k++)out.push({y:Math.floor(k/12),m:k%12,min:0,n:0});
  for(const p of plants){const o=out[p.d.getFullYear()*12+p.d.getMonth()-k0];o.min+=p.min;o.n+=Math.max(0,p.trees-p.dead);}
  return out;
}

/* colorAnio(indiceDeAño) → color CSS */
export function dibujarCronologia(cv,meses,colorAnio){
  const g=cv.getContext('2d'),W=cv.width,H=cv.height;
  g.clearRect(0,0,W,H);
  g.fillStyle='#fffdf6';g.fillRect(0,0,W,H);
  g.strokeStyle='#6b4420';g.lineWidth=Math.max(4,W/160);g.strokeRect(0,0,W,H);
  g.textBaseline='alphabetic';
  const s=W/1024,f=(px,w=800)=>`${w} ${Math.round(px*s)}px Nunito, system-ui, sans-serif`;
  g.fillStyle='#163220';g.font=f(34,900);g.textAlign='left';g.fillText('Cronología de tu bosque',36*s,52*s);
  if(!meses.length){g.font=f(22);g.fillText('Todavía no hay sesiones.',36*s,100*s);return;}
  g.font=f(18,700);g.fillStyle='#456';g.fillText('Barras: horas de foco por mes · Línea: árboles acumulados',36*s,80*s);

  const L=64*s,R=60*s,T=104*s,B=92*s,pw=W-L-R,ph=H-T-B,n=meses.length,bw=pw/n,y0=meses[0].y;
  const hs=meses.map(m=>m.min/60),maxH=Math.max(1,...hs),totalN=meses.reduce((a,m)=>a+m.n,0)||1;

  g.strokeStyle='rgba(22,50,32,.12)';g.lineWidth=1;g.fillStyle='#678';g.font=f(15,700);g.textAlign='right';
  for(let i=0;i<=4;i++){const y=T+ph*(1-i/4);g.beginPath();g.moveTo(L,y);g.lineTo(W-R,y);g.stroke();g.fillText(Math.round(maxH*i/4)+' h',L-8*s,y+5*s);}

  for(let i=0;i<n;i++){
    const bh=ph*hs[i]/maxH,x=L+i*bw+bw*.12;
    g.fillStyle=colorAnio(meses[i].y-y0);g.fillRect(x,T+ph-bh,bw*.76,bh);
  }
  /* línea de árboles acumulados */
  g.strokeStyle='#163220';g.lineWidth=3*s;g.lineJoin='round';g.beginPath();
  let cum=0;for(let i=0;i<n;i++){cum+=meses[i].n;const x=L+(i+.5)*bw,y=T+ph*(1-cum/totalN);i?g.lineTo(x,y):g.moveTo(x,y);}
  g.stroke();
  g.fillStyle='#163220';g.font=f(18,800);g.textAlign='right';g.fillText(totalN+' árboles',W-R,T-8*s);

  /* eje: iniciales de mes (si entran) y años */
  g.textAlign='center';
  if(bw>=14*s){g.font=f(14,700);g.fillStyle='#567';for(let i=0;i<n;i++)g.fillText(INI[meses[i].m],L+(i+.5)*bw,T+ph+20*s);}
  let a=0;
  while(a<n){
    let b=a;while(b+1<n&&meses[b+1].y===meses[a].y)b++;
    const x0=L+a*bw,x1=L+(b+1)*bw;
    g.fillStyle=colorAnio(meses[a].y-y0);g.fillRect(x0+2*s,T+ph+32*s,Math.max(2,x1-x0-4*s),6*s);
    g.fillStyle='#163220';g.font=f(22,900);g.fillText(String(meses[a].y),(x0+x1)/2,T+ph+66*s);
    a=b+1;
  }
}

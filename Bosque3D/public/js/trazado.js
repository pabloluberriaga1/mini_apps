/* ===== trazado del sendero =====
   En vez de una espiral, el sendero va en filas largas con curvas suaves y vueltas en U (como un
   valle que se recorre de punta a punta): se camina casi en línea recta, se ve lejos y cada fila
   queda como una franja de tiempo. Devuelve el eje del sendero muestreado cada 0,5 unidades. */
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

export function generarSendero(necesario,{G=26,R0=4.6,LEAD=10,paso=.5,AMP=2.2,margen=14}={}){
  /* cantidad de filas y largo de cada una: lo más cuadrado posible, filas de 40 o más */
  let n=1,Lr=Math.max(40,necesario-LEAD);
  for(let k=2;k<=40;k++){
    const L=(necesario-LEAD-(k-1)*Math.PI*G/2)/k;
    if(L<40)break;
    n=k;Lr=L;if(L/(k*G)<=1.7)break;
  }
  const zF=[];for(let k=0;k<n;k++)zF.push((k-(n-1)/2)*G);

  /* polilínea densa: filas con leve ondulación (nula en los extremos) unidas por semicírculos */
  const raw=[];
  for(let k=0;k<n;k++){
    const dir=k%2?-1:1;
    const xa=k===0?-Lr/2-LEAD:(dir>0?-Lr/2:Lr/2),xb=dir>0?Lr/2:-Lr/2;
    const m=Math.max(2,Math.ceil(Math.abs(xb-xa)/.25));
    for(let i=k===0?0:1;i<=m;i++){
      const x=xa+(xb-xa)*i/m,d=Math.min(Math.abs(x-xa),Math.abs(x-xb));
      raw.push(x,zF[k]+AMP*Math.sin(x*.05+k*1.7)*smooth(0,14,d));
    }
    if(k<n-1){
      const cx=xb,cz=zF[k]+G/2,Rt=G/2,m2=Math.ceil(Math.PI*Rt/.25);
      for(let i=1;i<=m2;i++){const f=-Math.PI/2+Math.PI*i/m2;raw.push(cx+dir*Rt*Math.cos(f),cz+Rt*Math.sin(f));}
    }
  }

  /* remuestreo uniforme cada `paso` */
  const N=raw.length/2,cum=new Float64Array(N);
  for(let i=1;i<N;i++)cum[i]=cum[i-1]+Math.hypot(raw[2*i]-raw[2*i-2],raw[2*i+1]-raw[2*i-1]);
  const total=cum[N-1],cnt=Math.floor(total/paso)+1,xs=new Array(cnt),zs=new Array(cnt);
  let j=0;
  for(let q=0;q<cnt;q++){
    const s=q*paso;while(j<N-2&&cum[j+1]<s)j++;
    const d=(cum[j+1]-cum[j])||1,u=Math.min(1,(s-cum[j])/d);
    xs[q]=raw[2*j]+(raw[2*j+2]-raw[2*j])*u;zs[q]=raw[2*j+1]+(raw[2*j+3]-raw[2*j+1])*u;
  }
  const tx=new Array(cnt),tz=new Array(cnt);
  for(let q=0;q<cnt;q++){
    const a=Math.max(0,q-1),b=Math.min(cnt-1,q+1),dx=xs[b]-xs[a],dz=zs[b]-zs[a],l=Math.hypot(dx,dz)||1;
    tx[q]=dx/l;tz[q]=dz/l;
  }

  /* plaza al comienzo (antes del primer tramo) y caja jugable que lo abarca todo */
  const plaza={x:xs[0]-tx[0]*(R0+.3),z:zs[0]-tz[0]*(R0+.3),r:R0};
  let x0=plaza.x-R0,x1=plaza.x+R0,z0=plaza.z-R0,z1=plaza.z+R0;
  for(let q=0;q<cnt;q++){x0=Math.min(x0,xs[q]);x1=Math.max(x1,xs[q]);z0=Math.min(z0,zs[q]);z1=Math.max(z1,zs[q]);}
  const caja={cx:(x0+x1)/2,cz:(z0+z1)/2,hx:(x1-x0)/2+margen,hz:(z1-z0)/2+margen};

  /* distancia al sendero: exacta hasta 16 unidades (si no, 99). Grilla de celdas de 8. */
  const CELL=8,grid=new Map(),key=(i,k)=>(i+5000)*10000+(k+5000);
  for(let q=0;q<cnt;q++){const kk=key(Math.floor(xs[q]/CELL),Math.floor(zs[q]/CELL));let a=grid.get(kk);if(!a){a=[];grid.set(kk,a);}a.push(q);}
  const dist=(x,z)=>{
    const ci=Math.floor(x/CELL),cj=Math.floor(z/CELL);let b=1e9;
    for(let di=-2;di<=2;di++)for(let dj=-2;dj<=2;dj++){
      const a=grid.get(key(ci+di,cj+dj));if(!a)continue;
      for(const q of a){const dx=xs[q]-x,dz=zs[q]-z,d=dx*dx+dz*dz;if(d<b)b=d;}
    }
    return b>=1e9?99:Math.min(99,Math.sqrt(b));
  };

  return {x:xs,z:zs,tx,tz,n:cnt,len:(cnt-1)*paso,filas:n,Lr,G,zFilas:zF,plaza,caja,dist};
}

/* ===== estadísticas del bosque: resumen final y rachas ===== */
const diaN=d=>Math.round(new Date(d.getFullYear(),d.getMonth(),d.getDate())/864e5);
const mayor=(mapa)=>{let k=null,v=-1;for(const[a,b]of mapa)if(b>v){k=a;v=b;}return k;};
const sumar=(m,k,n=1)=>m.set(k,(m.get(k)||0)+n);

/* rachas de días seguidos con al menos una sesión: [{n, fin: número de día}] */
export function rachas(plants,minimo=5){
  const dias=[...new Set(plants.map(p=>diaN(p.d)))].sort((a,b)=>a-b),out=[];
  let ini=0;
  for(let i=1;i<=dias.length;i++){
    if(i===dias.length||dias[i]!==dias[i-1]+1){
      const n=i-ini;if(n>=minimo)out.push({n,fin:dias[i-1]});
      ini=i;
    }
  }
  return out;
}
export const diaDe=diaN;

export function calcularResumen(plants,items){
  const meses=new Map(),especies=new Map(),etiquetas=new Map(),horas=new Map(),dias=new Set();
  let total=0,larga=null;
  for(const p of plants){
    total+=p.min;dias.add(diaN(p.d));
    sumar(meses,p.d.getFullYear()*12+p.d.getMonth(),p.min);
    if(p.ok){sumar(especies,p.species);}
    if(p.tag)sumar(etiquetas,p.tag);
    sumar(horas,p.d.getHours());
    if(!larga||p.min>larga.min)larga=p;
  }
  const mk=mayor(meses),mf=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric'});
  const rs=rachas(plants,1),mejorRacha=rs.reduce((a,r)=>Math.max(a,r.n),0);
  const secos=items.filter(i=>i.dead).length;
  return {
    arboles:items.length-secos,secos,horas:Math.round(total/60),dias:dias.size,mejorRacha,
    mejorMes:mk==null?'':mf.format(new Date(Math.floor(mk/12),mk%12,1)),
    mejorMesHoras:mk==null?0:Math.round(meses.get(mk)/60),
    especie:mayor(especies)||'',etiqueta:mayor(etiquetas)||'',
    hora:mayor(horas),larga:larga?larga.min:0,
    desde:plants.length?mf.format(plants[0].d):'',
  };
}

import {rngOf} from './util.js';
/* ===== datos: bosque de ejemplo y normalización del JSON de Forest ===== */
const DEMO_SPECIES=['Cedar','Oak','Pine','Sunflower','Cherry Blossom','Cactus','Bush','Palm','Lavender','Rose','Maple','Mushroom','Apple Tree','Birch','Berry Bush','Wisteria'];
const DEMO_TAGS=['Estudio','Trabajo','Lectura','Clases','Proyecto'];
function demoPlants(){
  const out=[];let t=new Date(2026,0,5,9).getTime();const r=rngOf(7);
  for(let i=0;i<420;i++){
    t+=(r()<.25?86400000*(1+Math.floor(r()*2)):0)+(30+r()*200)*60000;
    const m=[10,25,25,30,45,60,90,120][Math.floor(r()*8)];const ok=r()>.08;
    out.push({start:new Date(t).toISOString(),minutes:m,species:DEMO_SPECIES[Math.floor(r()*DEMO_SPECIES.length)],
      tag:DEMO_TAGS[Math.floor(r()*DEMO_TAGS.length)],note:r()<.15?'Repaso para el parcial':'',ok,trees:m>=90&&r()<.4?2:1,dead:ok?0:1});
  }
  return out;
}
function normalize(raw){
  const arr=Array.isArray(raw)?raw:(raw.plants||raw.data||[]);
  return arr.map(p=>{
    const ds=new Date(p.start||p.start_time),e=p.end||p.end_time;
    let min=p.minutes;if(min==null&&e)min=Math.round((new Date(e)-ds)/60000);
    const trees=Array.isArray(p.trees)?p.trees.length:(p.trees||1);
    const dead=Array.isArray(p.trees)?p.trees.filter(t=>t.is_dead).length:(p.dead||0);
    const ok=p.ok!=null?!!p.ok:(p.is_success!=null?!!p.is_success:true);
    return {d:ds,min:Math.max(1,min||25),species:String(p.species||p.tree_type_title||('Especie '+(p.gid??p.tree_type_gid??'?'))),
      tag:String(p.tag_title||p.tag||''),note:String(p.note||''),ok,trees:Math.max(1,trees),dead:dead||(ok?0:1)};
  }).filter(p=>!isNaN(p.d)).sort((a,b)=>a.d-b.d);
}

/* ===== CSV exportado desde la app de Forest (Ajustes > perfil > Exportar datos) ===== */
function parseCSV(txt){
  const rows=[];let row=[],f='',q=false;txt=txt.replace(/^\uFEFF/,'');
  for(let i=0;i<txt.length;i++){
    const c=txt[i];
    if(q){if(c==='"'){if(txt[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
    else if(c==='"')q=true;
    else if(c===','){row.push(f);f='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&txt[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x!==''))rows.push(row);row=[];}
    else f+=c;
  }
  row.push(f);if(row.some(x=>x!==''))rows.push(row);
  return rows;
}
const MESES={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
// "Wed Jul 30 15:53:58 GMT-03:00 2025" (o cualquier fecha que entienda el navegador)
function parseFecha(t){
  const m=/([A-Za-z]{3})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+GMT([+-])(\d{2}):?(\d{2})\s+(\d{4})/.exec(t||'');
  if(m&&MESES[m[1].toLowerCase()]!=null){
    const off=(m[6]==='-'?-1:1)*(+m[7]*60+ +m[8]);
    return new Date(Date.UTC(+m[9],MESES[m[1].toLowerCase()],+m[2],+m[3],+m[4],+m[5])-off*60000);
  }
  return new Date(t);
}
function csvToPlants(txt){
  const rows=parseCSV(txt);if(rows.length<2)return [];
  const h=rows[0].map(x=>x.trim().toLowerCase());
  const ix=(re,def)=>{const i=h.findIndex(x=>re.test(x));return i>=0?i:def;};
  const iS=ix(/start|inicio/,0),iE=ix(/end|fin/,1),iT=ix(/tag|etiqueta/,2),iN=ix(/note|nota/,3),iY=ix(/tree|árbol|arbol|especie/,4),iOk=ix(/success|éxito|exito/,5);
  return rows.slice(1).map(r=>{
    const d=parseFecha(r[iS]),e=parseFecha(r[iE]);
    return {start:d,minutes:Math.round((e-d)/60000),species:r[iY]||'',tag:r[iT]||'',note:r[iN]||'',ok:!/^(false|no|0)$/i.test((r[iOk]||'').trim())};
  });
}
/* texto de un archivo (CSV de Forest o JSON) -> sesiones normalizadas */
function leerArchivo(t){
  const plantas=normalize(/^\s*[\[{]/.test(t)?JSON.parse(t):csvToPlants(t));
  if(!plantas.length)throw new Error('No encontré sesiones en ese archivo.');
  return plantas;
}
export {demoPlants,normalize,leerArchivo};

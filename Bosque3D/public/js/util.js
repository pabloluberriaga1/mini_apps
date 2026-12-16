export const $=s=>document.querySelector(s);
const rngOf=seed=>{let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
const col=h=>new THREE.Color(h);
const hsl=(a,b,c)=>new THREE.Color().setHSL(((a%1)+1)%1,b,c);
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
/* corrimiento de tono del sendero por año (el 1.º año no cambia): se ve a lo lejos desde el mirador */
export const tonoAnio=yi=>yi*.11;
/* color estable por etiqueta */
export const colorTag=tag=>new THREE.Color().setHSL((hash(tag)%360)/360,.6,.55);
export {rngOf,hash,col,hsl,smooth};

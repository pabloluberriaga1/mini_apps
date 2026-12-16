import {rngOf,hash,col,hsl} from './util.js';
/* ===== árboles procedurales low-poly (respaldo cuando no hay modelo .glb en el catálogo) ===== */
function jitter(g,amt,rng){
  const p=g.attributes.position,m=new Map();
  for(let i=0;i<p.count;i++){
    const k=p.getX(i).toFixed(3)+','+p.getY(i).toFixed(3)+','+p.getZ(i).toFixed(3);
    let o=m.get(k);if(!o){o=[(rng()-.5)*amt,(rng()-.5)*amt,(rng()-.5)*amt];m.set(k,o);}
    p.setXYZ(i,p.getX(i)+o[0],p.getY(i)+o[1],p.getZ(i)+o[2]);
  }
  return g;
}
// facetado + color por cara con oclusión falsa (las caras de abajo más oscuras)
function paint(g,c,rng,ao=.45,vary=.07){
  g=g.index?g.toNonIndexed():g;g.computeVertexNormals();
  const n=g.attributes.normal,a=new Float32Array(n.count*3),t=new THREE.Color();
  for(let i=0;i<n.count;i+=3){
    const ny=(n.getY(i)+n.getY(i+1)+n.getY(i+2))/3;
    t.copy(c).multiplyScalar(((1-ao)+ao*(ny*.5+.5))*(1+(rng()-.5)*vary*2));
    for(let j=0;j<3;j++){a[(i+j)*3]=t.r;a[(i+j)*3+1]=t.g;a[(i+j)*3+2]=t.b;}
  }
  g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;
}
function merge(list){
  let n=0;for(const g of list)n+=g.attributes.position.count;
  const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;
  for(const g of list){P.set(g.attributes.position.array,o);N.set(g.attributes.normal.array,o);C.set(g.attributes.color.array,o);o+=g.attributes.position.count*3;g.dispose();}
  const m=new THREE.BufferGeometry();
  m.setAttribute('position',new THREE.BufferAttribute(P,3));m.setAttribute('normal',new THREE.BufferAttribute(N,3));m.setAttribute('color',new THREE.BufferAttribute(C,3));
  m.computeBoundingSphere();return m;
}
function trunk(rng,h,r0,r1,c,lean=.1){const g=new THREE.CylinderGeometry(r1,r0,h,7,3);g.translate(0,h/2,0);jitter(g,r0*.4,rng);g.rotateZ((rng()-.5)*lean);g.rotateX((rng()-.5)*lean);return paint(g,c,rng,.3);}
function blob(rng,r,x,y,z,c,det=1,sq=.85){const g=new THREE.IcosahedronGeometry(r,det);jitter(g,r*.3,rng);g.scale(1,sq,1);g.translate(x,y,z);return paint(g,c,rng,.55);}
function stick(rng,len,r,x,y,z,rz,ry,c){const g=new THREE.CylinderGeometry(r*.55,r,len,5);g.translate(0,len/2,0);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z);return paint(g,c,rng,.3);}
const vary=(c,rng,l=.08,h=.02)=>c.clone().offsetHSL((rng()-.5)*h,0,(rng()-.5)*l);

const B={
  round(rng,p){
    const P=[trunk(rng,1.5,.19,.11,p.bark)];
    for(let i=0;i<3;i++)P.push(stick(rng,.75,.07,0,.95+i*.22,0,(i%2?1:-1)*(.6+rng()*.35),rng()*6.28,p.bark));
    const pick=()=>p.alt&&rng()<.3?p.alt:vary(p.leaf,rng);
    P.push(blob(rng,.85,0,2.2,0,p.leaf.clone().offsetHSL(0,0,.04)));
    const n=5+Math.floor(rng()*3);
    for(let i=0;i<n;i++){const a=i/n*6.28+rng()*.6,d=.6+rng()*.25;P.push(blob(rng,.42+rng()*.22,Math.cos(a)*d,1.75+rng()*.6,Math.sin(a)*d,pick()));}
    for(let i=0;i<3;i++){const a=rng()*6.28;P.push(blob(rng,.38+rng()*.15,Math.cos(a)*.3,2.65+rng()*.25,Math.sin(a)*.3,pick()));}
    if(p.fruit)for(let i=0;i<10;i++){const a=rng()*6.28,e=rng()*1.1-.35,R=1.0;P.push(blob(rng,.09,Math.cos(a)*Math.cos(e)*R,2.05+Math.sin(e)*R*.85,Math.sin(a)*Math.cos(e)*R,p.fruit,0,1));}
    return merge(P);
  },
  cone(rng,p){
    const P=[trunk(rng,1.0,.16,.08,p.bark,.05)];const L=4+(rng()<.5?1:0);
    for(let i=0;i<L;i++){const r=1.08-i*.18,h=.95-i*.07;const g=new THREE.ConeGeometry(r,h,9,1);g.translate(0,.5+i*.43+h/2,0);g.rotateY(rng()*6);jitter(g,.14,rng);P.push(paint(g,p.leaf.clone().offsetHSL(0,0,i*.025-.03),rng,.55));}
    return merge(P);
  },
  flower(rng,p){
    const P=[],h=1.0+rng()*.25;
    P.push(paint(new THREE.CylinderGeometry(.035,.055,h,5).translate(0,h/2,0),p.stem,rng,.2));
    for(const s of[1,-1]){const g=new THREE.SphereGeometry(.22,6,3);g.scale(1,.16,.45);g.translate(.2,0,0);g.rotateZ(s*.45);if(s<0)g.rotateY(Math.PI);g.translate(0,.3+rng()*.25,0);P.push(paint(g,p.stem.clone().offsetHSL(0,0,.07),rng,.3));}
    const n=p.petals;
    for(let i=0;i<n;i++){const g=new THREE.SphereGeometry(.24,7,4);g.scale(1,.28,.55);g.translate(.24,0,0);g.rotateZ(.35);g.rotateY(i/n*6.28);g.translate(0,h,0);P.push(paint(g,vary(p.leaf,rng,.07),rng,.35));}
    P.push(paint(new THREE.SphereGeometry(.14,8,5).scale(1,.7,1).translate(0,h+.05,0),p.center,rng,.3));
    const m=merge(P);m.rotateX((rng()-.5)*.25);return m;
  },
  bush(rng,p){
    const P=[];const n=6+Math.floor(rng()*3);
    for(let i=0;i<n;i++){const a=rng()*6.28,d=rng()*.5;P.push(blob(rng,.36+rng()*.2,Math.cos(a)*d,.32+rng()*.35,Math.sin(a)*d,vary(p.leaf,rng)));}
    if(p.fruit)for(let i=0;i<12;i++){const a=rng()*6.28;P.push(blob(rng,.065,Math.cos(a)*.66,.35+rng()*.45,Math.sin(a)*.66,p.fruit,0,1));}
    return merge(P);
  },
  cactus(rng,p){
    const P=[],H=1.3+rng()*.45;
    const body=(r,h,x,y)=>{P.push(paint(new THREE.CylinderGeometry(r,r*1.05,h,8).translate(x,y+h/2,0),p.leaf,rng,.35));P.push(paint(new THREE.SphereGeometry(r,8,4,0,6.283,0,Math.PI/2).translate(x,y+h,0),p.leaf.clone().offsetHSL(0,0,.05),rng,.35));};
    body(.25,H,0,0);
    for(const s of[1,-1]){if(rng()<.2)continue;const y=.45+rng()*.45,L=.3;P.push(paint(new THREE.CylinderGeometry(.12,.12,L,7).rotateZ(Math.PI/2).translate(s*(L/2+.16),y,0),p.leaf,rng,.35));body(.12,.3+rng()*.3,s*(L+.16),y-.03);}
    if(p.fruit)P.push(blob(rng,.13,0,H+.26,0,p.fruit,0,.7));
    P.push(paint(new THREE.CylinderGeometry(.5,.62,.12,9).translate(0,.06,0),p.bark,rng,.2));
    const m=merge(P);m.rotateY(rng()*6.28);return m;
  },
  palm(rng,p){
    const P=[];let x=0,y=0;const bend=.06+rng()*.05;
    for(let i=0;i<7;i++){const h=.42,a=i*bend*.6;const g=new THREE.CylinderGeometry(.1,.135,h,6);g.translate(0,h/2,0);g.rotateZ(-a);g.translate(x,y,0);P.push(paint(g,p.bark.clone().offsetHSL(0,0,(i%2)*.06),rng,.25));x+=Math.sin(a)*h;y+=Math.cos(a)*h;}
    for(let i=0;i<9;i++){const g=new THREE.ConeGeometry(.27,1.75,4);g.scale(1,1,.18);g.translate(0,.87,0);g.rotateZ(-(1.1+rng()*.55));g.rotateY(i/9*6.28+rng()*.3);g.translate(x,y,0);P.push(paint(g,vary(p.leaf,rng),rng,.4));}
    for(let i=0;i<3;i++){const a=i*2.1;P.push(blob(rng,.11,x+Math.cos(a)*.15,y-.12,Math.sin(a)*.15,col(0x6b4a2a),0,1));}
    const m=merge(P);m.rotateY(rng()*6.28);return m;
  },
  mush(rng,p){
    const P=[paint(new THREE.CylinderGeometry(.13,.19,.65,8).translate(0,.325,0),p.center,rng,.25)];
    const cap=new THREE.SphereGeometry(.56,10,5,0,6.283,0,Math.PI/2);cap.scale(1,.72,1);cap.translate(0,.58,0);jitter(cap,.05,rng);P.push(paint(cap,p.leaf,rng,.45));
    for(let i=0;i<8;i++){const a=rng()*6.28,e=.3+rng()*1.0;P.push(blob(rng,.07,Math.cos(a)*Math.cos(e)*.56,.58+Math.sin(e)*.56*.72,Math.sin(a)*Math.cos(e)*.56,col(0xfff6e6),0,.5));}
    return merge(P);
  },
  dead(rng){
    const c=col(0x6e5a48);const P=[trunk(rng,1.4,.15,.06,c,.25)];
    for(let i=0;i<4;i++)P.push(stick(rng,.4+rng()*.4,.045,0,.6+rng()*.6,0,(rng()<.5?1:-1)*(.5+rng()*.6),rng()*6.28,c));
    P.push(paint(new THREE.CylinderGeometry(.32,.4,.1,7).translate(0,.05,0),col(0x5a4636),rng,.2));
    return merge(P);
  }
};
const SIZE={flower:1.3,mush:1.5,bush:1.25,cactus:1.1};

function paletteOf(name){
  const n=name.toLowerCase(),h=hash(name),r=rngOf(h);
  let shape='round',bark=hsl(.07+r()*.03,.45,.25+r()*.06),leaf=hsl(.24+r()*.12,.5+r()*.2,.33+r()*.1),fruit=null,alt=null,stem=hsl(.3,.5,.32),center=hsl(.12,.8,.5),petals=6;
  if(/pine|cedar|fir|spruce|christmas|pino|cedro|abeto|conif|sequoia|cypress|cipr/.test(n)){shape='cone';leaf=hsl(.36+r()*.06,.45,.24+r()*.08);}
  else if(/cact|saguaro/.test(n)){shape='cactus';leaf=hsl(.3+r()*.05,.38,.36);bark=hsl(.1,.35,.62);if(r()<.6)fruit=hsl(.93,.7,.65);}
  else if(/palm|coconut|palmera|coco/.test(n)){shape='palm';bark=hsl(.08,.4,.42);leaf=hsl(.28,.55,.36);}
  else if(/mushroom|hongo|seta|fungi/.test(n)){shape='mush';leaf=hsl(r()<.7?0:.08,.72,.5);center=hsl(.1,.3,.88);}
  else if(/sunflower|girasol/.test(n)){shape='flower';leaf=hsl(.13,.9,.55);center=hsl(.07,.6,.22);petals=12;}
  else if(/flower|rose|lavender|tulip|daisy|lotus|flor|rosa|lavanda|marg|orchid|lily|hydrangea|carnation/.test(n)){
    shape='flower';const hues={rose:.97,rosa:.97,lavender:.76,lavanda:.76,lotus:.92,tulip:.02,orchid:.83,lily:.05,hydrangea:.62};
    let hu=[.95,.13,.75,.02,.58][h%5];for(const k in hues)if(n.includes(k))hu=hues[k];
    leaf=/daisy|marg/.test(n)?hsl(0,0,.95):hsl(hu,.65,.64);petals=5+h%4;}
  else if(/bush|shrub|grass|arbusto|hierba|clover|tr[eé]bol|fern|helecho|berry|baya/.test(n)){shape='bush';if(/berry|baya/.test(n)||r()<.4)fruit=hsl(r()<.5?.98:.62,.7,.45);}
  else if(/blossom|sakura|cherry|cerezo|wisteria|glicina|jacaranda|plum|ciruelo|peach|durazno/.test(n)){
    alt=hsl(.95,.3,.93);leaf=/wisteria|glicina|jacaranda/.test(n)?hsl(.74,.5,.7):hsl(.94+r()*.03,.6,.78);}
  else if(/maple|arce|autumn|oto[nñ]o|ginkgo/.test(n)){leaf=/ginkgo/.test(n)?hsl(.13,.85,.55):hsl(.03+r()*.05,.8,.5);}
  else if(/apple|manzan|lemon|lim[oó]n|orange|naranj|fruit|fruta|pear|pera/.test(n)){fruit=/lemon|lim|pear|pera/.test(n)?hsl(.15,.85,.55):(/orange|naranj/.test(n)?hsl(.08,.9,.55):hsl(0,.75,.48));}
  else if(/birch|abedul|willow|sauce|aspen/.test(n)){bark=hsl(.1,.08,.86);leaf=hsl(.2,.6,.47);}
  else shape=['round','round','cone','bush'][h%4];
  return {shape,leaf,bark,fruit,alt,stem,center,petals};
}
export {jitter,paint,merge,blob,B,SIZE,paletteOf};

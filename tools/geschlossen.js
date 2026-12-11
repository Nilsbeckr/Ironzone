// Entwickler-Werkzeug: findet offene Stellen in den Waffenmodellen (man sieht durch das Modell hindurch).
// Jedes Modell wird aus 26 Richtungen einmal einseitig und einmal doppelseitig gerendert; Bildpunkte, die nur doppelseitig
// bedeckt sind, zeigen auf eine Rückseite = Loch. Der Strahl dorthin nennt das Bauteil (Datei:Zeile des Erzeugers).
// Testkarte öffnen:  const T = await import('/tools/geschlossen.js'); T.scanAll()
import * as THREE from 'three';
import { buildGunModel } from '../src/combat/guns/index.js';
import { FITS } from '../src/combat/attachments.js';
import { WEAPONS } from '../src/combat/weapons.js';
import { Kit } from '../src/combat/guns/kit.js';
const G = window.G;
if(!Kit.prototype.__om){ Kit.prototype.__om=Kit.prototype.mesh; Kit.prototype.mesh=function(...a){ const m=this.__om(...a); if(m) m.name=(new Error().stack.split('\n').slice(2,4).map(l=>l.replace(/.*\/src\//,'').replace(/\).*/,'')).join(' < ')); return m; }; }
const R=G.renderer, N=320, rt=new THREE.WebGLRenderTarget(N,N), buf=new Uint8Array(N*N*4);
const mF=new THREE.MeshBasicMaterial({color:0xffffff, side:THREE.FrontSide}), mD=new THREE.MeshBasicMaterial({color:0xffffff, side:THREE.DoubleSide});
const scene=new THREE.Scene(); scene.background=new THREE.Color(0);
const dirs=[]; for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++) if(i||j||k) dirs.push(new THREE.Vector3(i,j,k).normalize());
const ray=new THREE.Raycaster();
export const scanObj=(g)=>{ g.traverse(m=>{ if(m.isMesh){ const mt=Array.isArray(m.material)?m.material[0]:m.material; if(mt.transparent||mt.blending===THREE.AdditiveBlending||m.userData.retDot||mt.side===THREE.DoubleSide) m.visible=false; } });
  const par=g.parent; scene.add(g); g.updateMatrixWorld(true); const bb=new THREE.Box3().setFromObject(g), c=bb.getCenter(new THREE.Vector3()), r=bb.getSize(new THREE.Vector3()).length()/2;
  const cam=new THREE.OrthographicCamera(-r,r,r,-r,0.001,r*4); const culprits=new Map(); let total=0; const samples=[];
  for(const d of dirs){ cam.position.copy(c).addScaledVector(d,r*2); cam.up.set(Math.abs(d.y)>0.9?1:0, Math.abs(d.y)>0.9?0:1, 0); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const masks=[]; for(const om of [mF,mD]){ scene.overrideMaterial=om; R.setRenderTarget(rt); R.setClearColor(0,1); R.clear(); R.render(scene,cam); R.readRenderTargetPixels(rt,0,0,N,N,buf); masks.push(buf.slice()); }
    R.setRenderTarget(null); scene.overrideMaterial=null;
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const i=(y*N+x)*4; if(masks[1][i]>128 && masks[0][i]<128){ total++; if(samples.length<4000) samples.push([x,y,cam.clone()]); } } }
  const saved=[]; g.traverse(m=>{ if(m.isMesh&&m.visible){ saved.push([m,m.material]); m.material=mD; } });
  for(const [x,y,cm] of samples){ ray.setFromCamera(new THREE.Vector2((x+0.5)/N*2-1,(y+0.5)/N*2-1), cm); const h=ray.intersectObject(g,true).find(h=>h.object.visible); if(!h) continue;
    const key=h.object.uuid; const e=culprits.get(key)||{n:0, obj:h.object, p:h.point.clone()}; e.n++; culprits.set(key,e); }
  for(const [m,mt] of saved) m.material=mt; scene.remove(g); if(par) par.add(g);
  const list=[...culprits.values()].sort((a,b)=>b.n-a.n).slice(0,4).map(e=>({n:e.n, type:e.obj.geometry.type, at:e.p.toArray().map(v=>+v.toFixed(3)), src:e.obj.name}));
  return {total, list}; };
export const scanAll=()=>{ const out=[]; for(const [id,w] of Object.entries(WEAPONS)){ const f=FITS[id]||{}; const sets=[{}]; for(const s of ['optic','muzzle','under','side']) for(const o of f[s]||[]) sets.push({[s]:o});
 for(const a of sets){ const r=scanObj(buildGunModel(w.model,true,false,a,false)); if(r.total>0) out.push({m:w.model, a:Object.values(a)[0]||'-', px:r.total, parts:r.list}); } } return out; };

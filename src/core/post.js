import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

/** Kantenglättung nur dort, wo Geometrie gezeichnet wird: Szene und Ego-Waffe gehen in einen eigenen 4×-MSAA-Puffer und werden dann in die
 *  normalen Puffer der Nachbearbeitung kopiert. (Liefen alle Vollbild-Schritte in MSAA-Puffern, kostete das ein Vielfaches.) */
class MSAA {
  constructor(w, h, samples) { this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false })); this.q.material.uniforms.opacity.value = 1; }
  copy(renderer, from, to) { this.q.material.uniforms.tDiffuse.value = from.texture; renderer.setRenderTarget(to); this.q.render(renderer); }
  setSize(w, h) { this.rt.setSize(w, h); }
  dispose() { this.rt.dispose(); this.q.material.dispose(); this.q.dispose(); }
}
class ScenePass extends Pass {
  constructor(scene, camera, ms) { super(); this.scene = scene; this.camera = camera; this.ms = ms; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    const old = renderer.autoClear; renderer.autoClear = false; const t = this.ms ? this.ms.rt : readBuffer;
    renderer.setRenderTarget(t); renderer.clear(); renderer.render(this.scene, this.camera); if (this.ms) this.ms.copy(renderer, t, readBuffer);
    renderer.autoClear = old;
  }
}
/** Rendert die Ego-Waffe über die Szene (eigener Tiefenpuffer -> steckt nie in Wänden) */
class ViewModelPass extends Pass {
  constructor(get, ms) { super(); this.get = get; this.ms = ms; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    const v = this.get(); if (!v) return;
    const old = renderer.autoClear; renderer.autoClear = false;
    const t = this.ms ? this.ms.rt : readBuffer; if (this.ms) this.ms.copy(renderer, readBuffer, t);
    renderer.setRenderTarget(t);
    renderer.clearDepth();
    renderer.render(v.scene, v.cam);
    if (this.ms) this.ms.copy(renderer, t, readBuffer);
    renderer.autoClear = old;
  }
}

/** Farbkorrektur: Sättigung, Kontrast, Tönung, Vignette, Treffer-/Unterdrückungseffekt */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uSat: { value: 1.0 }, uContrast: { value: 1.0 }, uVignette: { value: 0.24 }, toneMappingExposure: { value: 1 }, uSharp: { value: 0.4 }, uTime: { value: 0 }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uTint: { value: new THREE.Vector3(1.02, 1.0, 0.97) }, uHurt: { value: 0 }, uSupp: { value: 0 }, uFlash: { value: 0 },
    uScope: { value: 0 }, uScopeR: { value: 0.33 }, uScopeOff: { value: new THREE.Vector2() }, uAspect: { value: 16 / 9 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uContrast, uVignette, uHurt, uSupp, uFlash, uTime, uSharp, uScope, uScopeR, uAspect; uniform vec3 uTint; uniform vec2 uPx, uScopeOff; varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main(){
      // Objektiv: winzige Farbquerfehler zum Bildrand, leichte Schärfung
      // Zielfernrohr: Bild nur im Okular (Radius in Bildhöhen), zum Rand hin Verzeichnung und Farbsaum,
      // Austrittspupille wandert mit dem Auge (Schattenrand bei Wackeln, Rückstoß, Bewegung)
      vec2 uv = vUv, sp = (vUv - 0.5) * vec2(uAspect, 1.0); float sr = length(sp) / uScopeR;
      vec2 dc = vUv - 0.5, cofs = dc * dot(dc, dc) * 0.0018;
      if (uScope > 0.0) {
        uv = 0.5 + sp * (1.0 - 0.07 * sr * sr) / vec2(uAspect, 1.0);   // leichte Tonnenverzeichnung zum Rand des Sehfelds
        cofs = sp / vec2(uAspect, 1.0) * smoothstep(0.5, 1.0, sr) * 0.008;   // Farbsaum am Rand (Rot außen, Blau innen)
      }
      vec4 c = texture2D(tDiffuse, uv);
      c.r = texture2D(tDiffuse, uv + cofs).r; c.b = texture2D(tDiffuse, uv - cofs).b;
      // kontrastabhängige Schärfung (gleicht die niedrigere interne Auflösung aus, ohne Säume an harten Kanten)
      vec3 n1 = texture2D(tDiffuse, uv + vec2(uPx.x, 0.0)).rgb, n2 = texture2D(tDiffuse, uv - vec2(uPx.x, 0.0)).rgb, n3 = texture2D(tDiffuse, uv + vec2(0.0, uPx.y)).rgb, n4 = texture2D(tDiffuse, uv - vec2(0.0, uPx.y)).rgb;
      vec3 mn = min(c.rgb, min(min(n1, n2), min(n3, n4))), mx = max(c.rgb, max(max(n1, n2), max(n3, n4)));
      float lo = dot(mn, vec3(0.3333)), hi = dot(mx, vec3(0.3333)), amt = uSharp * (1.0 - smoothstep(0.35, 0.95, (hi - lo) / (hi + 0.02)));
      c.rgb = clamp(c.rgb + (c.rgb - (n1 + n2 + n3 + n4) * 0.25) * amt * 1.6, mn * 0.85, mx * 1.12);
      vec3 col = c.rgb * uTint;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat * (1.0 - uHurt * 0.65 - uSupp * 0.4));
      col = max((col - 0.18) * uContrast + 0.18, 0.0);
      vec2 d = vUv - 0.5; float r = length(d * vec2(1.25, 1.0));
      col *= mix(1.0, smoothstep(0.95, 0.25, r), uVignette + uSupp * 0.3 + uHurt * 0.2);
      col = mix(col, col * vec3(1.35, 0.5, 0.45), uHurt * smoothstep(0.2, 0.75, r));
      col += uFlash;
      if (uScope > 0.0) {
        // Rohr (fest) und Austrittspupille (verschoben): sichtbar ist die Schnittmenge, mit weichem Rand und Abschattung innen
        float tube = smoothstep(1.0, 0.965, sr);
        float pr = length(sp - uScopeOff) / (uScopeR * 0.985);
        float pupil = smoothstep(1.0, 0.8, pr);
        col *= tube * pupil * mix(1.0, 0.62, smoothstep(0.62, 1.0, sr)) * 0.94;
        // Okularfassung: dunkler Ring knapp außerhalb, oben links ein schwacher Lichtreflex auf der Fassung
        float rim = smoothstep(1.0, 1.02, sr) * smoothstep(1.11, 1.04, sr);
        col += rim * vec3(0.022, 0.024, 0.027) * (0.6 + 0.8 * max(0.0, dot(normalize(sp + 1e-5), vec2(-0.6, 0.8))));
        col = mix(vec3(0.0), col, clamp(uScope * 1.6 - 0.25, 0.0, 1.0));   // Einblenden beim Ansetzen
      }
      // Filmkorn (in dunklen Bereichen stärker sichtbar, wie Sensorrauschen)
      float gr = hash(vUv * 1000.0 + fract(uTime) * 61.0) - 0.5;
      col += gr * 0.035 * (0.25 + sqrt(max(l, 0.0)) * 0.5);
      // Abbildung auf den Bildschirm: AgX (fotografisch, Lichter laufen weich aus) mit etwas mehr Kontrast und Farbe, dann sRGB
      col = AgXToneMapping(max(col, 0.0));
      float tl = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(tl), col, 1.26);
      col = pow(max(col, 0.0), vec3(1.34)) * 1.17;
      gl_FragColor = sRGBTransferOETF(vec4(clamp(col, 0.0, 1.0), 1.0));
    }`,
};

export const QUALITY_NAMES = ['Niedrig', 'Mittel', 'Hoch', 'Ultra'];

export class Post {
  constructor(renderer) { this.r = renderer; this.composer = null; this.q = -1; }

  setup(q, scene, camera, getVM) {
    this.dispose();
    this.q = q;
    if (q <= 0) return;
    const r = this.r, pr = r.getPixelRatio(), w = innerWidth, h = innerHeight;
    const rt = new THREE.WebGLRenderTarget(Math.floor(w * pr), Math.floor(h * pr), { type: THREE.HalfFloatType });
    // Ultra: 4× MSAA auf der Geometrie; Hoch: SMAA am Ende (glättet auch Laub und Gras, kostet nur einen Bruchteil)
    const ms = this.ms = q >= 3 ? new MSAA(Math.floor(w * pr), Math.floor(h * pr), 4) : null;
    const c = this.composer = new EffectComposer(r, rt);
    c.setPixelRatio(pr); c.setSize(w, h);
    c.addPass(new ScenePass(scene, camera, ms));
    if (q >= 2) {   // Umgebungsverdeckung: auf „Hoch“ in halber Auflösung, auf „Ultra“ voll
      const as = q >= 3 ? 1 : 0.5; this.aoScale = as;
      this.gtao = new GTAOPass(scene, camera, Math.floor(w * pr * as), Math.floor(h * pr * as));
      // Laub, Gras und andere Alpha-Flächen nicht in die Tiefenvorlage der Umgebungsverdeckung zeichnen (sonst dunkle Rechtecke)
      const ov = this.gtao.overrideVisibility.bind(this.gtao);
      this.gtao.overrideVisibility = function () { ov(); this.scene.traverse((o) => { if (o.userData.noAO || (o.material && (o.material.transparent || o.material.alphaTest > 0))) o.visible = false; }); };
      const ss = this.gtao.setSize.bind(this.gtao); this.gtao.setSize = (W, H) => ss(Math.max(1, Math.round(W * as)), Math.max(1, Math.round(H * as)));   // (der Composer ruft setSize selbst mit voller Größe auf)
      this.gtao.output = GTAOPass.OUTPUT.Default;
      this.gtao.blendIntensity = 0.85;
      this.gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: q >= 3 ? 12 : 8, distanceFallOff: 0.6 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: q >= 3 ? 12 : 8 });
      c.addPass(this.gtao);
    }
    c.addPass(new ViewModelPass(getVM, ms));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.34, 0.5, 1.15);
    this.bloom.highPassUniforms.smoothWidth.value = 2.6;   // weicher Einsatz: sonst entsteht am hellen Himmel eine harte Kante
    c.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.grade.material.uniforms.uPx.value.set(1 / (w * pr), 1 / (h * pr));
    this.grade.material.toneMapped = false;
    c.addPass(this.grade);
    if (q === 2) c.addPass(new SMAAPass(w * pr, h * pr));
    if (q === 1) {
      this.fxaa = new ShaderPass(FXAAShader);
      this.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
      c.addPass(this.fxaa);
    }
  }

  setSize(w, h) {
    if (!this.composer) return;
    const pr = this.r.getPixelRatio();
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h); if (this.ms) this.ms.setSize(Math.floor(w * pr), Math.floor(h * pr));
    if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
    if (this.grade) this.grade.material.uniforms.uPx.value.set(1 / (w * pr), 1 / (h * pr));
  }

  /** Zielfernrohr-Durchsicht: on (0…1), Radius in Bildhöhen, Versatz der Austrittspupille (Bildhöhen) */
  setScope(on, r, ox, oy) {
    if (!this.grade) return false;
    const u = this.grade.material.uniforms; u.uScope.value = on; u.uScopeR.value = r; u.uScopeOff.value.set(ox, oy); u.uAspect.value = innerWidth / innerHeight;
    return true;
  }

  setEffects(hurt, supp, flash) {
    if (!this.grade) return;
    const u = this.grade.material.uniforms;
    u.uHurt.value = hurt; u.uSupp.value = supp; u.uFlash.value = flash;
  }

  render(dt) { if (this.grade) { const u = this.grade.material.uniforms; u.uTime.value += dt; u.toneMappingExposure.value = this.r.toneMappingExposure; u.uSharp.value = this.sharp ?? 0.4; } this.composer.render(dt); }

  dispose() {
    if (!this.composer) return;
    for (const p of this.composer.passes) if (p.dispose) p.dispose();
    if (this.ms) { this.ms.dispose(); this.ms = null; }
    this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose();
    this.composer = null; this.gtao = null; this.fxaa = null; this.grade = null; this.bloom = null;
  }
}

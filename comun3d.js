// Motor 3D compartido: Three.js desde la CDN, un mundo con luces y sombras, y utilidades
// para pasar de las coordenadas lógicas de cada juego (360 de ancho) al espacio 3D y de vuelta.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
export { THREE };
window.__motor3d = true;

const materiales = new Map();
export function mat(color, extra = {}){
  const k = color + JSON.stringify(extra);
  if (!materiales.has(k)) materiales.set(k, new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...extra }));
  return materiales.get(k);
}
export function malla(geo, material, sombra = true){
  const m = new THREE.Mesh(geo, material); m.castShadow = sombra; m.receiveShadow = sombra; return m;
}
const GEO_ESFERA = new THREE.SphereGeometry(1, 16, 12);
// Ojos que miran hacia +z (la cámara). r = radio de la cabeza.
export function ojos(r, sep = .36, alto = .12){
  const g = new THREE.Group(), blanco = mat('#ffffff', { roughness: .3 }), negro = mat('#1b1230', { roughness: .2 });
  for (const s of [-1, 1]) {
    const o = new THREE.Mesh(GEO_ESFERA, blanco); o.scale.set(r*.22, r*.26, r*.14); o.position.set(s*r*sep, r*alto, r*.86);
    const p = new THREE.Mesh(GEO_ESFERA, negro); p.scale.set(r*.12, r*.14, r*.08); p.position.set(s*r*sep, r*alto, r*.97);
    p.userData.base = p.position.clone();
    g.add(o, p); g.userData.pupilas = (g.userData.pupilas || []).concat(p);
  }
  return g;
}
export function mirar(grupoOjos, dx, dy, r){
  for (const p of grupoOjos.userData.pupilas || []) { p.position.x = p.userData.base.x + dx*r*.07; p.position.y = p.userData.base.y + dy*r*.07; }
}

export function crearMundo(L, op = {}){
  const lienzo3d = document.getElementById('lienzo3d');
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo3d, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = op.sombras !== false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = !!op.recorte;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(op.fondo || '#1b1230');
  if (op.niebla) scene.fog = new THREE.Fog(op.fondo || '#1b1230', op.niebla[0], op.niebla[1]);
  const camera = new THREE.PerspectiveCamera(op.fov || 40, 1, .1, 800);
  const hemi = new THREE.HemisphereLight(0xffffff, op.suelo || 0x50456a, op.ambiente ?? 1.5);
  const sol = new THREE.DirectionalLight(0xffffff, op.sol ?? 2.4);
  const dirSol = new THREE.Vector3(...(op.dirSol || [5, 12, 9]));
  sol.castShadow = renderer.shadowMap.enabled;
  sol.shadow.mapSize.set(1024, 1024);
  Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 24, bottom: -24, near: .5, far: 100 });
  sol.shadow.bias = -.0006;
  scene.add(hemi, sol, sol.target);
  const S = op.escala || 20, plano = op.plano || 'vertical';
  const M = { THREE, renderer, scene, camera, sol, hemi, S, L, plano, dirSol, inclinacion: op.inclinacion || 0, margen: op.margen || 1 };

  // lógico (x, y) → mundo. 'vertical': el juego vive en el plano XY. 'suelo': en el plano XZ (vista desde arriba).
  M.a3 = (x, y, z = 0) => plano === 'vertical' ? new THREE.Vector3((x - L.W/2)/S, -y/S, z) : new THREE.Vector3((x - L.W/2)/S, z, y/S);
  M.pos = (o, x, y, z = 0) => { if (plano === 'vertical') o.position.set((x - L.W/2)/S, -y/S, z); else o.position.set((x - L.W/2)/S, z, y/S); return o; };
  // Encuadra la franja lógica centrada en cy, con la cámara inclinada (radianes).
  M.camara = (cy, inclinacion = M.inclinacion, margen = M.margen) => {
    const T = M.a3(L.W/2, cy), d = (L.VH/S/2) / Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * margen;
    if (plano === 'vertical') camera.position.set(T.x, T.y + Math.sin(inclinacion)*d, T.z + Math.cos(inclinacion)*d);
    else camera.position.set(T.x, T.y + Math.cos(inclinacion)*d, T.z + Math.sin(inclinacion)*d);
    camera.lookAt(T); M.seguirSol(T);
  };
  M.seguirSol = T => { sol.position.copy(T).add(dirSol); sol.target.position.copy(T); };
  const v = new THREE.Vector3();
  M.proyectarV = w => { v.copy(w).project(camera); return { x: (v.x + 1)/2*L.W, y: (1 - v.y)/2*L.VH, detras: v.z > 1 }; };
  M.proyectar = (x, y, z = 0) => M.proyectarV(M.a3(x, y, z));
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), golpe = new THREE.Vector3();
  const pl = new THREE.Plane(plano === 'vertical' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), 0);
  // punto de la pantalla (lógico) → punto del plano del juego (lógico)
  M.alPlano = (p, altura = 0) => {
    ndc.set(p.x/L.W*2 - 1, -(p.y/L.VH*2 - 1)); ray.setFromCamera(ndc, camera); pl.constant = -altura;
    if (!ray.ray.intersectPlane(pl, golpe)) return null;
    return plano === 'vertical' ? { x: golpe.x*S + L.W/2, y: -golpe.y*S } : { x: golpe.x*S + L.W/2, y: golpe.z*S };
  };
  // Conjunto reutilizable de mallas: inicio(), tomar() por cada objeto visible, fin() oculta el resto.
  M.pool = (crear, padre = scene) => {
    const lista = []; let i = 0;
    return { lista, inicio(){ i = 0; }, tomar(){ let m = lista[i]; if (!m) { m = crear(); lista.push(m); padre.add(m); } m.visible = true; i++; return m; }, fin(){ for (let k = i; k < lista.length; k++) lista[k].visible = false; } };
  };
  // Fondo degradado
  const cf = document.createElement('canvas'); cf.width = 2; cf.height = 256;
  const xf = cf.getContext('2d'), texF = new THREE.CanvasTexture(cf); texF.colorSpace = THREE.SRGBColorSpace;
  let ultimoFondo = '';
  M.degradado = (a, b) => {
    const k = a + b; if (k === ultimoFondo) return; ultimoFondo = k;
    const g = xf.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(1, b);
    xf.fillStyle = g; xf.fillRect(0, 0, 2, 256); texF.needsUpdate = true; scene.background = texF;
  };
  // Partículas 3D
  const geoP = new THREE.IcosahedronGeometry(1, 0), parts = [];
  const poolP = M.pool(() => new THREE.Mesh(geoP, new THREE.MeshStandardMaterial({ color: '#fff', roughness: .5 })));
  M.estallar = (x, y, color, n = 10, vel = 5, z = 0, brillo = false) => {
    const o = M.a3(x, y, z);
    for (let k = 0; k < n; k++) {
      const d = new THREE.Vector3(Math.random()*2 - 1, Math.random()*2 - 1, Math.random()*2 - 1).normalize().multiplyScalar(vel*(.3 + Math.random()*.7));
      d.y += vel*.4;
      parts.push({ p: o.clone(), v: d, t: .5 + Math.random()*.4, r: .07 + Math.random()*.1, c: color, brillo });
    }
  };
  M.gravedad = op.gravedad ?? 14;
  M.particulas = dt => {
    for (const q of parts) { q.t -= dt; q.v.y -= M.gravedad*dt; q.p.addScaledVector(q.v, dt); }
    for (let k = parts.length - 1; k >= 0; k--) if (parts[k].t <= 0) parts.splice(k, 1);
    poolP.inicio();
    for (const q of parts) {
      const m = poolP.tomar(); m.position.copy(q.p); m.scale.setScalar(q.r*Math.min(1, q.t*2.5));
      m.material.color.set(q.c); m.material.emissive.set(q.brillo ? q.c : '#000000');
    }
    poolP.fin();
  };
  // Textos flotantes: viven en el mundo 3D y se dibujan en el lienzo 2D de encima.
  const textos = [];
  M.flotar = (x, y, s, color = '#fff', tam = 20, z = 0) => textos.push({ p: M.a3(x, y, z), s, c: color, tam, t: 1 });
  M.textos = (c, dt) => {
    for (const q of textos) { q.t -= dt; q.p.y += 1.6*dt; }
    for (let k = textos.length - 1; k >= 0; k--) if (textos[k].t <= 0) textos.splice(k, 1);
    for (const q of textos) { const s = M.proyectarV(q.p); c.globalAlpha = Math.min(1, q.t*2); texto(c, q.s, s.x, s.y, q.tam, q.c, '#1b1230'); }
    c.globalAlpha = 1;
  };
  M.limpiar = () => { parts.length = 0; textos.length = 0; };
  M.render = () => renderer.render(scene, camera);

  function ajustar(){
    const w = Math.round(L.W*L.escala), h = Math.round(L.VH*L.escala);
    renderer.setSize(w, h, false); lienzo3d.style.width = w + 'px'; lienzo3d.style.height = h + 'px';
    camera.aspect = w/h; camera.updateProjectionMatrix();
  }
  const previo = L.alCambiar; L.alCambiar = () => { if (previo) previo(); ajustar(); };
  ajustar();
  return M;
}

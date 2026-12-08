"use strict";
// Utilidades compartidas por todos los juegos: guardado, sonido, lienzo, efectos y pantallas.
const $ = id => document.getElementById(id);
const azar = (a, b) => a + Math.random() * (b - a);
const azarInt = (a, b) => Math.floor(azar(a, b + 1));
const elegir = lista => lista[Math.floor(Math.random() * lista.length)];
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const ruido = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const FUENTE = 'ui-rounded,"SF Pro Rounded","Nunito","Segoe UI",system-ui,sans-serif';
const FUENTE_EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

function ovalo(c, x, y, rx, ry, color){
  c.fillStyle = color; c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2); c.fill();
}
function texto(c, s, x, y, tam, color, borde){
  c.font = `900 ${tam}px ${FUENTE}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (borde) { c.lineJoin = 'round'; c.lineWidth = Math.max(3, tam / 4.5); c.strokeStyle = borde; c.strokeText(s, x, y); }
  c.fillStyle = color; c.fillText(s, x, y);
}
function emoji(c, s, x, y, tam){
  c.font = `${tam}px ${FUENTE_EMOJI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000'; c.fillText(s, x, y);
}
function hexRgb(c){ return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); }
function mezcla(a, b, t){ const x = hexRgb(a), y = hexRgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t))})`; }

// ── Guardado local (si el navegador lo bloquea, el juego sigue funcionando) ──
function guardado(clave, base){
  const d = Object.assign({}, base);
  try { Object.assign(d, JSON.parse(localStorage.getItem(clave) || '{}')); } catch (e) {}
  d.guardar = () => { try { localStorage.setItem(clave, JSON.stringify(d)); } catch (e) {} };
  return d;
}

// ── Sonido sintetizado con Web Audio ──
const Sonido = { ctx: null, maestro: null, mudo: false };
function activarAudio(){
  try {
    if (!Sonido.ctx) {
      Sonido.ctx = new (window.AudioContext || window.webkitAudioContext)();
      Sonido.maestro = Sonido.ctx.createGain(); Sonido.maestro.connect(Sonido.ctx.destination);
    }
    if (Sonido.ctx.state === 'suspended') Sonido.ctx.resume();
  } catch (e) {}
}
function tono(f0, f1, dur, tipo = 'square', vol = .1, retraso = 0){
  const a = Sonido.ctx; if (!a || Sonido.mudo) return;
  const t = a.currentTime + retraso, o = a.createOscillator(), g = a.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(Sonido.maestro); o.start(t); o.stop(t + dur + .02);
}
function ruidoSonido(dur, vol = .2, frec = 1200, retraso = 0){
  const a = Sonido.ctx; if (!a || Sonido.mudo) return;
  const t = a.currentTime + retraso, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = frec; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(Sonido.maestro); s.start(t);
}
function acorde(frecs, dur = .15, tipo = 'triangle', vol = .12, paso = .07){
  frecs.forEach((f, i) => tono(f, f, dur, tipo, vol, i * paso));
}
function vibrar(p){ try { if (!Sonido.mudo && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
function conectarSonido(datos){
  Sonido.mudo = !!datos.mudo;
  const pintar = () => document.querySelectorAll('.btnSonido').forEach(b => {
    b.textContent = Sonido.mudo ? '🔇' : '🔊'; b.setAttribute('aria-label', Sonido.mudo ? 'Activar sonido' : 'Silenciar');
  });
  document.querySelectorAll('.btnSonido').forEach(b => b.addEventListener('click', () => {
    Sonido.mudo = datos.mudo = !Sonido.mudo; datos.guardar(); activarAudio(); pintar();
  }));
  pintar();
}

// ── Lienzo con coordenadas lógicas: 360 de ancho y alto variable (L.VH) ──
function prepararLienzo(opciones = {}){
  const W = opciones.ancho || 360, proporcion = opciones.proporcion || .62;
  const escena = $('escena'), lienzo = $('lienzo'), ctx = lienzo.getContext('2d');
  const L = { W, VH: 640, escala: 1, ctx, lienzo, alCambiar: null };
  function ajustar(){
    const h = window.innerHeight, w = Math.min(window.innerWidth, Math.round(h * proporcion));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    escena.style.width = w + 'px'; escena.style.height = h + 'px';
    lienzo.style.width = w + 'px'; lienzo.style.height = h + 'px';
    lienzo.width = Math.round(w * dpr); lienzo.height = Math.round(h * dpr);
    L.escala = w / W; L.VH = h / L.escala;
    ctx.setTransform(L.escala * dpr, 0, 0, L.escala * dpr, 0, 0);
    if (L.alCambiar) L.alCambiar();
  }
  L.punto = e => { const r = lienzo.getBoundingClientRect(); return { x: (e.clientX - r.left) / L.escala, y: (e.clientY - r.top) / L.escala }; };
  window.addEventListener('resize', ajustar);
  document.addEventListener('contextmenu', e => e.preventDefault());
  ajustar();
  return L;
}
function iniciarBucle(fn){
  let anterior = 0;
  function cuadro(ms){
    requestAnimationFrame(cuadro); // se programa primero: un error en un cuadro no congela el juego
    const dt = Math.min(.05, (ms - anterior) / 1000 || 0); anterior = ms; fn(dt);
  }
  requestAnimationFrame(cuadro);
}

// ── Partículas y textos flotantes ──
function Efectos(){
  const p = [], t = [];
  return {
    estallar(x, y, color, n = 8, vel = 160, grav = 500){
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = Math.random() * vel;
        p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - vel * .3, t: azar(.35, .75), r: azar(2, 5), c: color, g: grav });
      }
    },
    flotar(x, y, s, color = '#fff', tam = 20){ t.push({ x, y, s, c: color, tam, t: 1 }); },
    actualizar(dt){
      for (const q of p) { q.t -= dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
      for (const q of t) { q.t -= dt; q.y -= 40 * dt; }
      for (let i = p.length - 1; i >= 0; i--) if (p[i].t <= 0) p.splice(i, 1);
      for (let i = t.length - 1; i >= 0; i--) if (t[i].t <= 0) t.splice(i, 1);
    },
    dibujar(c){
      for (const q of p) { c.globalAlpha = Math.min(1, q.t * 2.5); ovalo(c, q.x, q.y, q.r, q.r, q.c); }
      for (const q of t) { c.globalAlpha = Math.min(1, q.t * 2); texto(c, q.s, q.x, q.y, q.tam, q.c, '#1b1230'); }
      c.globalAlpha = 1;
    },
    limpiar(){ p.length = 0; t.length = 0; }
  };
}

// ── Pantallas ──
function mostrarCapa(id){
  document.querySelectorAll('.capa').forEach(c => c.classList.toggle('oculto', c.id !== id));
}
function mostrarFin(titulo, valor, nuevo, lista){
  $('finTitulo').textContent = titulo; $('finPuntos').textContent = valor;
  $('nuevoRecord').classList.toggle('oculto', !nuevo);
  const c = $('finDatos'); c.textContent = '';
  for (const [k, v] of lista) {
    const d = document.createElement('div'), b = document.createElement('b');
    d.className = 'dato'; d.append(k + ' '); b.textContent = v; d.append(b); c.append(d);
  }
  mostrarCapa('fin');
}

// Si el motor 3D no carga (sin conexión a la CDN), avisa en vez de dejar la pantalla congelada.
setTimeout(() => {
  if (!$('lienzo3d') || window.__motor3d) return;
  const d = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p');
  d.className = 'capa velo'; d.style.zIndex = 9; h.textContent = 'No se pudo cargar el motor 3D';
  p.className = 'ayuda'; p.textContent = 'Revisa tu conexión a internet y recarga la página.';
  d.append(h, p); $('escena').append(d);
}, 9000);

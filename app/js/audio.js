import {
  ajustes,
  instrumentoActual,
  setInstrumentoActual,
  guardarInstrumento,
  guardarAjustes,
  INSTRUMENTOS,
  SCALES,
  NOMBRES_ESCALAS,
  escalaActual,
  setEscalaActual,
  escaladorActivo,
  setEscaladorActivo
} from './config.js';
import * as Motor from './motor.js';
import { obtenerArchivoAudio } from './storage.js';
import { midiANombreArchivo } from './catalogo.js';

// Cache de AudioBuffers decodificados en memoria para mínima latencia
const cacheAudioBuffers = new Map();
let fuenteVozActual = null;
const fuentesMp3Pads = new Map(); // padIndex -> { source, gainNode }

// audio.js
export function limpiarCacheClave(clave) {
  if (clave) {
    cacheAudioBuffers.delete(clave.toLowerCase());
  }
}

export async function obtenerBufferDecodificado(clave) {
  if (!clave) return null;
  clave = clave.toLowerCase();
  if (cacheAudioBuffers.has(clave)) {
    return cacheAudioBuffers.get(clave);
  }

  const registro = await obtenerArchivoAudio(clave);
  if (!registro || !registro.buffer) return null;

  try {
    const ctx = Motor.iniciar();
    const copiaBuffer = registro.buffer.slice(0);

    const audioBuffer = await new Promise((resolve, reject) => {
      const res = ctx.decodeAudioData(
        copiaBuffer,
        (decoded) => resolve(decoded),
        (err) => reject(err)
      );
      if (res && typeof res.then === "function") {
        res.then(resolve).catch(reject);
      }
    });

    cacheAudioBuffers.set(clave, audioBuffer);
    return audioBuffer;
  } catch (err) {
    console.warn(`Error al decodificar audio ${clave}:`, err);
    return null;
  }
}

// Reproduce un aviso de voz por clave. Si la voz está desactivada (salvo forzarVoz), solo muestra el Toast.
export async function reproducirAvisoVoz(claveVoz, textoFallback = "", forzarVoz = false) {
  if (fuenteVozActual) {
    try { fuenteVozActual.stop(); } catch (_) {}
    fuenteVozActual = null;
  }

  if (!vozActiva && !forzarVoz) {
    if (textoFallback) mostrarAviso(textoFallback);
    return false;
  }

  const buffer = await obtenerBufferDecodificado(claveVoz);
  if (!buffer) {
    if (textoFallback) {
      mostrarAviso(textoFallback);
    } else {
      mostrarAviso("No hay sonido para este comando");
    }
    return false;
  }

  try {
    const ctx = Motor.iniciar();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    fuenteVozActual = source;
    source.onended = () => {
      if (fuenteVozActual === source) fuenteVozActual = null;
    };
    if (textoFallback) mostrarAviso(textoFallback);
    return true;
  } catch (err) {
    console.warn("Error reproduciendo voz:", err);
    return false;
  }
}

// Este archivo decide QUÉ suena (nota, octava, sustain, instrumento).
// El sonido en sí lo produce motor.js.

const VELOCIDAD = 100;          // intensidad de las notas (los pads no miden fuerza)

let volumeValue = 0.4;          // de 0 a 1
let octaveOffset = 0;           // Transposición en semitonos

export function getOctaveOffset() {
  return octaveOffset;
}
let sustainActive = false;
let sustainedKeys = [];         // notas retenidas por el pedal de sustain
let contadorSustain = 0;

const sonando = {};             // pads que están sonando ahora mismo

// ---------- Instrumentos ----------

function instrumentoPorId(id) {
  return INSTRUMENTOS.find((i) => i.id === id);
}

// El sintetizador tiene 16 canales y el 10 (posición 9) es de percusión, así que se salta
function canalDe(indice) {
  return indice < 9 ? indice : indice + 1;
}

// Cada instrumento tiene notas que puede tocar (el bajo, por ejemplo, no llega a las muy agudas).
// Si una nota se sale de su rango, se sube o baja una octava hasta que entre.
function ajustarARango(nota, instrumento) {
  const r = instrumento && instrumento.rango ? instrumento.rango : [21, 108];
  let n = Math.max(0, Math.min(127, nota));
  while (n > r[1]) n -= 12;
  while (n < r[0]) n += 12;
  return n;
}

// Descarga el instrumento y lo deja listo. Mientras tanto suena un tono básico.
export async function cargarInstrumentoReal(id) {
  const indice = INSTRUMENTOS.findIndex((i) => i.id === id);
  if (indice === -1) return false;
  return Motor.cargar(INSTRUMENTOS[indice], canalDe(indice));
}

export async function ciclarInstrumento(delta = 1) {
  if (INSTRUMENTOS.length === 0) return;
  const actual = INSTRUMENTOS.findIndex((i) => i.id === instrumentoActual);
  const nuevoIdx = (actual + delta + INSTRUMENTOS.length) % INSTRUMENTOS.length;
  const nuevo = INSTRUMENTOS[nuevoIdx];

  setInstrumentoActual(nuevo.id);
  guardarInstrumento(nuevo.id);
  const selector = document.getElementById("select-instrumento");
  if (selector) selector.value = nuevo.id;
  actualizarBarraEstado();

  // Reproducir aviso de voz del instrumento o aviso visual
  await reproducirAvisoVoz(`voz-${nuevo.id}.mp3`, `Instrumento: ${nuevo.nombre}`);
  await cargarInstrumentoReal(nuevo.id);
}

// ---------- Funciones de control de sistema ----------

let vozActiva = true;

export function cambiarVolumen(delta) {
  volumeValue = Math.max(0, Math.min(1, Math.round((volumeValue + delta) * 100) / 100));
  Motor.volumen(volumeValue);
  actualizarBarraEstado();
  reproducirAvisoVoz("voz-volumen.mp3", `Volumen: ${Math.round(volumeValue * 100)}%`);
}

export function cambiarOctava(delta) {
  octaveOffset += delta * 12;
  octaveOffset = Math.max(-36, Math.min(36, octaveOffset)); // Limitar entre -3 y +3 octavas
  const numOctavas = octaveOffset / 12;
  const signo = numOctavas > 0 ? "+" : "";
  const claveVoz = delta > 0 ? "voz-octava-mas.mp3" : "voz-octava-menos.mp3";
  actualizarBarraEstado();
  reproducirAvisoVoz(claveVoz, `Octava: ${signo}${numOctavas}`);
}

export function cambiarTonalidad(delta) {
  octaveOffset += delta;
  octaveOffset = Math.max(-36, Math.min(36, octaveOffset));
  const signo = octaveOffset > 0 ? "+" : "";
  actualizarBarraEstado();
  reproducirAvisoVoz("voz-tonalidad.mp3", `Tonalidad: ${signo}${octaveOffset} st`);
}

export function toggleVoz(activo) {
  vozActiva = activo !== undefined ? activo : !vozActiva;
  if (!vozActiva && fuenteVozActual) {
    try { fuenteVozActual.stop(); } catch (_) {}
    fuenteVozActual = null;
  }
  actualizarBarraEstado();
  const claveVoz = vozActiva ? "voz-activada.mp3" : "voz-desactivada.mp3";
  reproducirAvisoVoz(claveVoz, `Voz: ${vozActiva ? "Activada" : "Desactivada"}`, true);
  return vozActiva;
}

export function toggleSustain(activo) {
  const nuevoEstado = activo !== undefined ? activo : !sustainActive;
  if (nuevoEstado === sustainActive) return;
  sustainActive = nuevoEstado;
  actualizarBarraEstado();
  const claveVoz = sustainActive ? "voz-sustain-on.mp3" : "voz-sustain-off.mp3";
  reproducirAvisoVoz(claveVoz, `Sustain: ${sustainActive ? "ON" : "OFF"}`);

  if (!sustainActive) {
    // Si se desactiva el sustain, se apagan todas las notas retenidas
    sustainedKeys.forEach((clave) => Motor.parar(clave));
    sustainedKeys = [];
  }
}

// Sistema de aviso flotante / toast en pantalla
let avisoTimeout = null;
export function mostrarAviso(mensaje) {
  let avisoEl = document.getElementById("toast-aviso");
  if (!avisoEl) {
    avisoEl = document.createElement("div");
    avisoEl.id = "toast-aviso";
    avisoEl.className = "toast-aviso";
    document.body.appendChild(avisoEl);
  }
  avisoEl.textContent = mensaje;
  avisoEl.classList.add("visible");

  if (avisoTimeout) clearTimeout(avisoTimeout);
  avisoTimeout = setTimeout(() => {
    avisoEl.classList.remove("visible");
  }, 1200);
}

// ---------- Reproducción de notas ----------

export async function empezarSonido(i) {
  if (sonando[i]) return;
  const padData = ajustes[i];
  if (!padData) return;

  const instrumento = instrumentoPorId(instrumentoActual) || INSTRUMENTOS[0];
  const notaMidi = ajustarARango(padData.nota + octaveOffset, instrumento);

  // 1. Intentar reproducir muestra MP3 si el instrumento tiene notas MP3 (ej. piano/C4.mp3)
  const claveMp3 = `${instrumentoActual}/${midiANombreArchivo(notaMidi)}`.toLowerCase();
  const bufferMp3 = await obtenerBufferDecodificado(claveMp3);

  if (bufferMp3) {
    const ctx = Motor.iniciar();
    const source = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(volumeValue, ctx.currentTime);

    source.buffer = bufferMp3;
    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start(0);

    fuentesMp3Pads.set(i, { source, gainNode });
    sonando[i] = true;
    return;
  }

  // 2. Intentar tocar con el sintetizador SpessaSynth (SF2 / SF3)
  const sonoConExito = Motor.tocar(i, notaMidi, instrumento ? instrumento.id : "", VELOCIDAD);
  if (sonoConExito) {
    sonando[i] = true;
  } else {
    // Si no hay archivo ni sintetizador disponible, avisar con Toast y mantener silencio
    mostrarAviso("No hay sonido para esta nota");
  }
}

const mp3Retenidos = [];

export function pararSonido(i) {
  if (!sonando[i]) return;
  delete sonando[i];

  if (fuentesMp3Pads.has(i)) {
    const entrada = fuentesMp3Pads.get(i);
    fuentesMp3Pads.delete(i);
    if (sustainActive) {
      mp3Retenidos.push(entrada);
      return;
    }
    apagarFuenteMp3(entrada);
    return;
  }

  if (sustainActive) {
    const clave = "sustain-" + ++contadorSustain;
    Motor.renombrar(i, clave);
    sustainedKeys.push(clave);
    return;
  }
  Motor.parar(i);
}

function apagarFuenteMp3({ source, gainNode }) {
  try {
    const ctx = Motor.iniciar();
    gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
    setTimeout(() => { try { source.stop(); } catch (_) {} }, 60);
  } catch (_) {}
}

//NEW
// Equivalente a MIDIOFF_FIX(currentInstrument, 0, 127)
export function apagarTodasLasNotas() {
  Object.keys(sonando).forEach((k) => delete sonando[k]);

  fuentesMp3Pads.forEach(({ source, gainNode }) => {
    try {
      const ctx = Motor.iniciar();
      gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.02);
      setTimeout(() => { try { source.stop(); } catch (_) {} }, 30);
    } catch (_) {}
  });
  fuentesMp3Pads.clear();

  sustainedKeys = [];
  Motor.pararTodo();
}

// Equivalente a set_allPadNote_scale(int scale) + restauración cuando el toggle está OFF
export function aplicarEscalaAPads(indiceEscala = escalaActual, baseMidi = 60, anunciar = true) {
  apagarTodasLasNotas();
  const idx = setEscalaActual(indiceEscala);
  const patron = SCALES[idx];

  let numPadNota = 0;
  for (let i = 0; i < ajustes.length; i++) {
    if (ajustes[i].tipo === "control") continue;

    // Guardar la nota libre original la primera vez
    if (typeof ajustes[i].notaBase !== "number") {
      ajustes[i].notaBase = ajustes[i].nota;
    }

    if (escaladorActivo) {
      const octavaExtra = Math.floor(numPadNota / patron.length) * 12;
      const semitono = patron[numPadNota % patron.length];
      ajustes[i].nota = Math.max(0, Math.min(127, baseMidi + semitono + octavaExtra));
    } else {
      ajustes[i].nota = ajustes[i].notaBase;
    }
    numPadNota++;
  }

  guardarAjustes();
  actualizarBarraEstado();
  if (anunciar) {
    const texto = escaladorActivo
      ? `Escalador ON · ${NOMBRES_ESCALAS[idx]}`
      : "Escalador OFF";
    reproducirAvisoVoz("voz-escala.mp3", texto);
  }
}

export function toggleEscalador(forzarEstado) {
  const nuevo = forzarEstado !== undefined ? Boolean(forzarEstado) : !escaladorActivo;
  setEscaladorActivo(nuevo);
  aplicarEscalaAPads(escalaActual, 60, true);
  return escaladorActivo;
}

export function cambiarEscala(delta = 1) {
  // Si el usuario pulsa Esc ▲ / Esc ▼ estando apagado, se activa automáticamente
  if (!escaladorActivo) setEscaladorActivo(true);
  aplicarEscalaAPads(escalaActual + delta, 60, true);
}

export function actualizarBarraEstado() {
  const inst = instrumentoPorId(instrumentoActual);
  const nombreInst = inst ? inst.nombre : instrumentoActual;

  const elInst = document.getElementById("ind-instrumento");
  if (elInst) {
    elInst.textContent = `Inst: ${nombreInst}`;
    elInst.classList.add("activo");
  }

  const elEscala = document.getElementById("ind-escala");
  if (elEscala) {
    const nombreEsc = NOMBRES_ESCALAS[escalaActual] || "Mayor";
    elEscala.textContent = escaladorActivo ? `Escala: ${nombreEsc}` : "Escalador: OFF";
    elEscala.classList.toggle("activo", escaladorActivo);
  }

  const elTon = document.getElementById("ind-tonalidad");
  if (elTon) {
    const signo = octaveOffset > 0 ? "+" : "";
    elTon.textContent = `Ton: ${signo}${octaveOffset} st`;
    elTon.classList.toggle("activo", octaveOffset !== 0);
  }

  const elSust = document.getElementById("ind-sustain");
  if (elSust) {
    elSust.textContent = `Sustain: ${sustainActive ? "ON" : "OFF"}`;
    elSust.classList.toggle("activo", sustainActive);
  }

  const elVoz = document.getElementById("ind-voz");
  if (elVoz) {
    elVoz.textContent = `Voz: ${vozActiva ? "ON" : "OFF"}`;
    elVoz.classList.toggle("activo", vozActiva);
  }

  const elVol = document.getElementById("ind-volumen");
  if (elVol) {
    elVol.textContent = `Vol: ${Math.round(volumeValue * 100)}%`;
  }
}
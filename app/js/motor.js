// motor.js - motor de sonido de HENAR Lite
import { obtenerArchivoAudio } from "./storage.js";
//
// Toca los instrumentos reales (archivos .sf3 de la carpeta instrumentos/ o SoundFonts de IndexedDB) con la librería
// spessasynth (carpeta lib/). Todo está en el propio repo: no hace falta internet.
//
// Si falta un sonido, no suena tono sintético artificial: se notifica con Toast en pantalla.
//
// Cada instrumento usa su propio "canal" del sintetizador, así se puede cambiar de
// instrumento sin cortar las notas que todavía suenan.

// Los instrumentos de este banco salen con poco volumen. Esta ganancia lo compensa, y un
// limitador evita que se distorsione si varias notas suenan a la vez o el volumen está al máximo.
const GANANCIA = 4;

let ctx = null;            // el contexto de audio del navegador
let salida = null;         // volumen general
let sintetizador = null;   // el sintetizador de instrumentos reales
let promesaSintetizador = null;
let volumenActual = 0.4;

const cargados = {};       // id del instrumento -> { canal }
const cargando = {};       // id del instrumento -> promesa
const fallidos = {};       // id del instrumento -> true si no se pudo cargar
const sonando = {};        // clave (número de pad) -> nota que está sonando

// ----- Contexto de audio -----

// Los navegadores solo dejan sonar después de un toque o una tecla. Por eso se llama
// también en cada pulsación: crea o reactiva el audio.
export function iniciar() {
  if (!ctx) {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    ctx = new Contexto({ latencyHint: "interactive" });

    salida = ctx.createGain();
    salida.gain.value = volumenActual * GANANCIA;

    const limitador = ctx.createDynamicsCompressor();
    limitador.threshold.value = -10;
    limitador.knee.value = 6;
    limitador.ratio.value = 12;
    limitador.attack.value = 0.003;
    limitador.release.value = 0.15;

    salida.connect(limitador);
    limitador.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

// v de 0 a 1
export function volumen(v) {
  volumenActual = v;
  if (ctx) salida.gain.setTargetAtTime(v * GANANCIA, ctx.currentTime, 0.02);
}

// ----- Instrumentos reales -----

function prepararSintetizador() {
  if (!promesaSintetizador) {
    promesaSintetizador = (async () => {
      iniciar();
      const libreria = await import("../lib/spessasynth.js");
      await ctx.audioWorklet.addModule(new URL("../lib/spessasynth_processor.min.js", import.meta.url).href);
      const s = new libreria.WorkletSynthesizer(ctx);
      s.connect(salida);
      await s.isReady;
      sintetizador = s;
      return s;
    })();
  }
  return promesaSintetizador;
}

// Descarga un instrumento y lo deja listo en su canal. Devuelve true si salió bien.
// inst = { id, programa, archivo }
export function cargar(inst, canal) {
  if (cargados[inst.id]) return Promise.resolve(true);
  if (cargando[inst.id]) return cargando[inst.id];

  cargando[inst.id] = (async () => {
    try {
      const s = await prepararSintetizador();
      // Intentar cargar SoundFont desde IndexedDB primero
      const registro = await obtenerArchivoAudio(`instrumentos/${inst.archivo}`.toLowerCase());
      let datos;
      if (registro && registro.buffer) {
        datos = registro.buffer;
      } else {
        // Fallback a la carga tradicional desde la carpeta del proyecto
        const respuesta = await fetch(new URL(`../instrumentos/${inst.archivo}`, import.meta.url));
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        datos = await respuesta.arrayBuffer();
      }
      await s.soundBankManager.addSoundBank(datos, inst.id);
      cargados[inst.id] = { canal, programa: inst.programa };
      delete fallidos[inst.id];
      // Al añadir un banco nuevo, el sintetizador puede reiniciar el instrumento de los canales
      // (los que ya estaban cargados pasarían a sonar como piano). Por eso se vuelven a asignar todos.
      for (const id in cargados) s.programChange(cargados[id].canal, cargados[id].programa);
      return true;
    } catch (error) {
      console.warn(`No se pudo cargar el instrumento ${inst.id}:`, error);
      fallidos[inst.id] = true;
      return false;
    } finally {
      delete cargando[inst.id];
    }
  })();
  return cargando[inst.id];
}

// "listo", "cargando", "error" o "pendiente"
export function estado(id) {
  if (cargados[id]) return "listo";
  if (cargando[id]) return "cargando";
  if (fallidos[id]) return "error";
  return "pendiente";
}

// ----- Tono básico (si no hay instrumento listo) -----

function frecuencia(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function empezarTono(clave, midi) {
  const oscilador = ctx.createOscillator();
  oscilador.type = "triangle";
  oscilador.frequency.value = frecuencia(midi);

  const envolvente = ctx.createGain();
  envolvente.gain.setValueAtTime(0, ctx.currentTime);
  envolvente.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.02); // entrada suave

  oscilador.connect(envolvente);
  envolvente.connect(salida);
  oscilador.start();
  sonando[clave] = { tipo: "tono", oscilador, envolvente };
}

function pararTono(nota) {
  const t = ctx.currentTime;
  nota.envolvente.gain.cancelScheduledValues(t);
  nota.envolvente.gain.setValueAtTime(nota.envolvente.gain.value, t);
  nota.envolvente.gain.linearRampToValueAtTime(0, t + 0.12); // salida suave, sin "clic"
  nota.oscilador.stop(t + 0.15);
}

// ----- Tocar y parar -----

// clave: lo que identifica a la nota (el número de pad). midi: la nota (60 = Do4).
// idInstrumento: el instrumento que debe sonar. velocidad: intensidad de 1 a 127.
export function tocar(clave, midi, idInstrumento, velocidad) {
  iniciar();
  parar(clave);
  const instrumento = cargados[idInstrumento];
  if (instrumento && sintetizador) {
    sintetizador.noteOn(instrumento.canal, midi, velocidad);
    sonando[clave] = { tipo: "instrumento", canal: instrumento.canal, midi };
    return true;
  } else {
    empezarTono(clave, midi);
    return false;
  }
}

export function parar(clave) {
  const nota = sonando[clave];
  if (!nota) return;
  delete sonando[clave];
  if (nota.tipo === "instrumento") {
    sintetizador.noteOff(nota.canal, nota.midi);
  } else {
    pararTono(nota);
  }
}

// Cambia la clave de una nota que está sonando (se usa para el pedal sustain:
// la nota queda "retenida" con otra clave y el pad puede volver a tocarse).
export function renombrar(claveVieja, claveNueva) {
  if (sonando[claveVieja]) {
    sonando[claveNueva] = sonando[claveVieja];
    delete sonando[claveVieja];
  }
}

export function pararTodo() {
  Object.keys(sonando).forEach(parar);
}

// ----- Información para diagnóstico y pruebas -----

export function latencia() {
  if (!ctx) return null;
  return {
    estado: ctx.state,
    base: ctx.baseLatency,        // puede no existir en algunos navegadores
    salida: ctx.outputLatency,    // idem
    tasa: ctx.sampleRate,
  };
}

// Solo para pruebas automáticas: punto donde sale el sonido
export function _salida() {
  return salida;
}

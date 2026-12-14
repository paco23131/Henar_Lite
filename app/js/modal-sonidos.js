// modal-sonidos.js
import { obtenerCatalogoCompleto, emparejarArchivoConHueco } from './catalogo.js';
import { guardarArchivoAudio, obtenerArchivoAudio, listarClavesAudios, eliminarArchivoAudio } from './storage.js';
import { mostrarAviso, limpiarCacheClave } from './audio.js';
import * as Motor from './motor.js';
import { leerArchivoZip } from './zip.js';

let catalogoActual = [];
let clavesEnDB = new Set();
let previewSource = null;

export async function abrirModalSonidos() {
  await refrescarEstado();
  const overlay = document.getElementById("popup-sonidos");
  if (overlay) overlay.style.display = "flex";
  renderizarLista();
}

export function cerrarModalSonidos() {
  pararPreview();
  const overlay = document.getElementById("popup-sonidos");
  if (overlay) overlay.style.display = "none";
}

async function refrescarEstado() {
  catalogoActual = obtenerCatalogoCompleto();
  const claves = await listarClavesAudios();
  clavesEnDB = new Set(claves.map((c) => (c ? c.toLowerCase() : "")));
}

function renderizarLista() {
  const contenedor = document.getElementById("sonidos-lista");
  if (!contenedor) return;
  contenedor.innerHTML = "";

  const grupos = {
    sistema: { titulo: "🔊 Avisos del Sistema", items: [] },
    instrumento_voz: { titulo: "🎤 Voces de Instrumentos", items: [] },
    soundfont: { titulo: "🎹 SoundFonts (SF2/SF3)", items: [] },
    nota_mp3: { titulo: "🎵 Notas MP3 por Instrumento", items: [] }
  };

  for (const hueco of catalogoActual) {
    if (!hueco || !hueco.clave) continue;
    const grupo = grupos[hueco.tipo] || grupos.sistema;
    grupo.items.push(hueco);
  }

  for (const [tipo, grupo] of Object.entries(grupos)) {
    if (grupo.items.length === 0) continue;

    const seccion = document.createElement("div");
    seccion.className = "sonidos-seccion";

    const cabecera = document.createElement("h4");
    cabecera.className = "sonidos-seccion-titulo";
    const cargadosEnGrupo = grupo.items.filter((h) => h.clave && clavesEnDB.has(h.clave.toLowerCase())).length;
    cabecera.textContent = `${grupo.titulo} (${cargadosEnGrupo}/${grupo.items.length})`;
    seccion.appendChild(cabecera);

    for (const hueco of grupo.items) {
      const fila = crearFilaHueco(hueco);
      seccion.appendChild(fila);
    }

    contenedor.appendChild(seccion);
  }

  actualizarIndicadorEspacio();
}

function crearFilaHueco(hueco) {
  const cargado = hueco.clave ? clavesEnDB.has(hueco.clave.toLowerCase()) : false;

  const fila = document.createElement("div");
  fila.className = "sonido-fila" + (cargado ? " cargado" : " falta");

  const badge = document.createElement("span");
  badge.className = "sonido-badge";
  badge.textContent = cargado ? "✓" : "—";
  badge.title = cargado ? "Cargado" : "Falta";
  fila.appendChild(badge);

  const etiqueta = document.createElement("span");
  etiqueta.className = "sonido-etiqueta";
  etiqueta.textContent = hueco.etiqueta;
  etiqueta.title = hueco.etiqueta;
  fila.appendChild(etiqueta);

  const claveEl = document.createElement("code");
  claveEl.className = "sonido-clave";
  claveEl.textContent = hueco.clave;
  claveEl.title = `Nombre esperado: ${hueco.clave}`;
  fila.appendChild(claveEl);

  const acciones = document.createElement("span");
  acciones.className = "sonido-acciones";

  if (cargado) {
    const btnPlay = document.createElement("button");
    btnPlay.type = "button";
    btnPlay.className = "sonido-btn";
    btnPlay.textContent = "▶";
    btnPlay.title = "Escuchar";
    btnPlay.addEventListener("click", () => previewAudio(hueco.clave));
    acciones.appendChild(btnPlay);

    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "sonido-btn sonido-btn-del";
    btnDel.textContent = "✕";
    btnDel.title = "Quitar";
    btnDel.addEventListener("click", async () => {
      await eliminarArchivoAudio(hueco.clave);
      limpiarCacheClave(hueco.clave);
      await refrescarEstado();
      renderizarLista();
      mostrarAviso("Eliminado: " + hueco.etiqueta);
    });
    acciones.appendChild(btnDel);
  }

  const btnUpload = document.createElement("button");
  btnUpload.type = "button";
  btnUpload.className = "sonido-btn";
  btnUpload.textContent = cargado ? "↻" : "+";
  btnUpload.title = cargado ? "Reemplazar" : "Cargar";
  btnUpload.addEventListener("click", () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".mp3,.sf2,.sf3,.wav,.ogg";
    inp.style.display = "none";
    document.body.appendChild(inp);

    inp.addEventListener("change", async () => {
      if (inp.files && inp.files[0]) {
        await guardarArchivoAudio(hueco.clave, inp.files[0]);
        limpiarCacheClave(hueco.clave);
        await refrescarEstado();
        renderizarLista();
        mostrarAviso("Cargado: " + hueco.etiqueta);
      }
      inp.remove();
    });
    inp.click();
  });
  acciones.appendChild(btnUpload);

  fila.appendChild(acciones);
  return fila;
}

// ----- Preview de audio -----

async function previewAudio(clave) {
  pararPreview();
  const registro = await obtenerArchivoAudio(clave);
  if (!registro || !registro.buffer) return;

  try {
    const ctx = Motor.iniciar();
    const copiaBuffer = registro.buffer.slice(0);
    const audioBuffer = await ctx.decodeAudioData(copiaBuffer);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start(0);
    previewSource = source;
    source.onended = () => { previewSource = null; };
  } catch (err) {
    console.warn("Error al previsualizar:", err);
  }
}

function pararPreview() {
  if (previewSource) {
    try { previewSource.stop(); } catch (_) {}
    previewSource = null;
  }
}

// ----- Carga masiva -----

export async function cargarArchivosMasivo(fileList) {
  const archivos = Array.from(fileList);
  if (archivos.length === 0) return;

  await refrescarEstado();
  let asignados = 0;
  let ignorados = [];

  for (const archivo of archivos) {
    if (archivo.name.toLowerCase().endsWith(".zip")) {
      try {
        const bufferZip = await archivo.arrayBuffer();
        const entradasZip = await leerArchivoZip(bufferZip);
        for (const entrada of entradasZip) {
          if (entrada.nombre.endsWith("/")) continue;
          const hueco = emparejarArchivoConHueco(entrada.nombre, catalogoActual);
          if (hueco) {
            await guardarArchivoAudio(hueco.clave, entrada.buffer);
            limpiarCacheClave(hueco.clave);
            asignados++;
          } else {
            ignorados.push(entrada.nombre);
          }
        }
      } catch (err) {
        console.warn("Error al leer ZIP:", err);
        ignorados.push(archivo.name);
      }
      continue;
    }

    const hueco = emparejarArchivoConHueco(archivo.name, catalogoActual);
    if (hueco) {
      await guardarArchivoAudio(hueco.clave, archivo);
      limpiarCacheClave(hueco.clave);
      asignados++;
    } else {
      ignorados.push(archivo.name);
    }
  }

  await refrescarEstado();
  renderizarLista();

  let msg = `${asignados} archivo(s) cargado(s).`;
  if (ignorados.length > 0) {
    msg += ` ${ignorados.length} ignorado(s): ${ignorados.slice(0, 3).join(", ")}`;
    if (ignorados.length > 3) msg += "…";
  }
  mostrarAviso(msg);
}

// ----- Indicador de espacio -----

async function actualizarIndicadorEspacio() {
  const el = document.getElementById("sonidos-espacio");
  if (!el) return;

  if (navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const usado = (est.usage / 1024 / 1024).toFixed(1);
      const cuota = (est.quota / 1024 / 1024).toFixed(0);
      el.textContent = `Espacio usado: ${usado} MB de ${cuota} MB`;
    } catch (_) {
      el.textContent = "";
    }
  }
}

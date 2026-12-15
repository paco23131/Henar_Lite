import { configRejilla, guardarRejilla, instrumentoActual, setInstrumentoActual, guardarInstrumento, ajustes, exportarDatosAjustes, importarDatosAjustes, INSTRUMENTOS, cargarListaInstrumentos, cambiarModoPro, esModoProActivo, COLORES, guardarAjustes, restaurarAjustesPorDefectoActual, escalaActual } from './config.js';
import { cargarInstrumentoReal, mostrarAviso, reproducirAvisoVoz, aplicarEscalaAPads, actualizarBarraEstado } from './audio.js';
import { dibujarPads, activarPad, soltarPad, soltarTodos, hayColision, nombreNota, ETIQUETAS_ACCION } from './pads.js';
import { abrirModal, getEsperandoTeclaModal, setEsperandoTeclaModal, setTemporalTecla } from './modal.js';
import { abrirModalSonidos, cerrarModalSonidos, cargarArchivosMasivo } from './modal-sonidos.js';
import { abrirDB } from './storage.js';
import { crearArchivoZip, leerArchivoZip } from './zip.js';
import { listarClavesAudios, obtenerArchivoAudio, guardarArchivoAudio, limpiarTodosLosAudios } from './storage.js';

// --- EVENTOS DE EXPORTAR E IMPORTAR ---
const btnExportar = document.getElementById("btnExportar");
const btnImportarTrigger = document.getElementById("btnImportarTrigger");
const fileInput = document.getElementById("fileInput");

// --- MODO EDICIÓN UNIFICADO ---
let modoEdicionActivo = false;
const btnModoAjustes = document.getElementById("btnModoAjustes");
const bottomPianoBar = document.getElementById("bottom-piano-bar");
const dockColorPicker = document.getElementById("dockColorPicker");
const dockControls = document.getElementById("dockControls");
const dockPianoContainer = document.getElementById("dockPianoContainer");
const dockPiano = document.getElementById("dockPiano");
const btnPianoScrollIzq = document.getElementById("btnPianoScrollIzq");
const btnPianoScrollDer = document.getElementById("btnPianoScrollDer");
const contenedorPads = document.getElementById("pads");

let colorNuevoPad = COLORES[0] || "#ffffff";

function obtenerModoEdicion() {
  return modoEdicionActivo;
}

function redibujarApp() {
  dibujarPads(
    obtenerModoEdicion,
    (i) => abrirModal(i, redibujarApp),
    redibujarApp
  );
}

function toggleModoEdicion(activo) {
  modoEdicionActivo = activo !== undefined ? activo : !modoEdicionActivo;
  document.body.classList.toggle("modo-edicion-activo", modoEdicionActivo);
  if (btnModoAjustes) {
    btnModoAjustes.classList.toggle("activo", modoEdicionActivo);
    btnModoAjustes.textContent = modoEdicionActivo ? "✓" : "🛠";
  }
  if (bottomPianoBar) {
    bottomPianoBar.style.display = modoEdicionActivo ? "flex" : "none";
    if (modoEdicionActivo && dockPiano && dockPianoContainer) {
      // Centrar la vista en la octava 4 (C4, MIDI 60) al abrir la barra de edición
      const c4Key = dockPiano.querySelector('[data-midi="60"]');
      if (c4Key) {
        dockPianoContainer.scrollLeft = Math.max(0, c4Key.offsetLeft - 60);
      }
    }
  }
  redibujarApp();
}

if (btnModoAjustes) {
  btnModoAjustes.addEventListener("click", () => toggleModoEdicion());
}

/** Arrastra un elemento (tecla del piano o botón de control) desde el dock hacia la rejilla. */
function iniciarArrastreDesdeDock(e, { html, esControl, color }, crearPadFn) {
  e.preventDefault();
  soltarTodos();

  const rectPadsInit = contenedorPads.getBoundingClientRect();
  const cellWInit = rectPadsInit.width / configRejilla.cols;
  const cellHInit = rectPadsInit.height / configRejilla.rows;

  const ghost = document.createElement("div");
  ghost.className = esControl ? "drag-ghost control-surface" : "drag-ghost";
  ghost.style.width = `${Math.max(36, cellWInit * 2 - 4)}px`;
  ghost.style.height = `${Math.max(44, cellHInit * 3 - 4)}px`;
  ghost.innerHTML = html;

  if (!esControl && color) {
    ghost.style.backgroundColor = color;
    if (color.toLowerCase() === "#222222") {
      ghost.style.color = "#ffffff";
    }
  }
  document.body.appendChild(ghost);

  const moverGhost = (pe) => {
    ghost.style.left = `${pe.clientX - ghost.offsetWidth / 2}px`;
    ghost.style.top = `${pe.clientY - ghost.offsetHeight / 2}px`;
  };
  moverGhost(e);

  const onPointerMove = (pe) => {
    moverGhost(pe);
  };

  const onPointerUp = (pe) => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    ghost.remove();

    const rectPads = contenedorPads.getBoundingClientRect();
    if (
      pe.clientX >= rectPads.left &&
      pe.clientX <= rectPads.right &&
      pe.clientY >= rectPads.top &&
      pe.clientY <= rectPads.bottom
    ) {
      const cellW = rectPads.width / configRejilla.cols;
      const cellH = rectPads.height / configRejilla.rows;
      let targetX = Math.floor((pe.clientX - rectPads.left) / cellW);
      let targetY = Math.floor((pe.clientY - rectPads.top) / cellH);

      targetX = Math.max(0, Math.min(targetX, configRejilla.cols - 2));
      targetY = Math.max(0, Math.min(targetY, configRejilla.rows - 3));

      if (!hayColision(targetX, targetY, 2, 3, -1, ajustes, configRejilla.cols, configRejilla.rows)) {
        ajustes.push(crearPadFn(targetX, targetY));
        guardarAjustes();
        redibujarApp();
      } else {
        mostrarAviso("Espacio ocupado");
      }
    }
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
}

const CONTROLES_DOCK = [
  { accion: "sustain", texto: "Sustain", titulo: "Mantener nota (Sustain)" },
  { accion: "voz_toggle", texto: "Voz", titulo: "Activar / desactivar voz" },
  { accion: "instrumento_mas", texto: "Inst ▲", titulo: "Siguiente instrumento" },
  { accion: "instrumento_menos", texto: "Inst ▼", titulo: "Instrumento anterior" },
  { accion: "subir", texto: "Vol +", titulo: "Subir volumen" },
  { accion: "bajar", texto: "Vol -", titulo: "Bajar volumen" },
  { accion: "tonalidad_mas", texto: "Ton ▲", titulo: "Subir tonalidad" },
  { accion: "tonalidad_menos", texto: "Ton ▼", titulo: "Bajar tonalidad" },
  { accion: "escala_mas", texto: "Esc ▲", titulo: "Subir escala / octava" },
  { accion: "escala_menos", texto: "Esc ▼", titulo: "Bajar escala / octava" },
  { accion: "escalador", texto: "Escalador", titulo: "Escalador" }
];

// Inicializar el Dock Piano (11 octavas completas), Botones de Control y Selector de Color
function inicializarDockPiano() {
  if (!dockColorPicker || !dockPiano) return;

  // Picker de colores
  dockColorPicker.innerHTML = "";
  COLORES.forEach((col) => {
    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "color-swatch is-round" + (col.toLowerCase() === colorNuevoPad.toLowerCase() ? " selected" : "");
    sw.style.backgroundColor = col;
    sw.setAttribute("aria-label", col);
    sw.addEventListener("click", () => {
      colorNuevoPad = col;
      document.querySelectorAll(".color-swatch.is-round").forEach((s) => s.classList.remove("selected"));
      sw.classList.add("selected");
    });
    dockColorPicker.appendChild(sw);
  });

  // Botones de funciones del piano arrastrables
  if (dockControls) {
    dockControls.innerHTML = "";
    CONTROLES_DOCK.forEach((ctrl) => {
      const btn = document.createElement("div");
      btn.className = "control-surface";
      btn.textContent = ctrl.texto;
      btn.title = ctrl.titulo;
      btn.dataset.accion = ctrl.accion;

      btn.addEventListener("pointerdown", (e) => {
        const htmlGhost = ETIQUETAS_ACCION[ctrl.accion] || ctrl.texto;
        iniciarArrastreDesdeDock(
          e,
          { html: htmlGhost, esControl: true },
          (targetX, targetY) => ({
            tipo: "control",
            accion: ctrl.accion,
            tecla: "",
            gridX: targetX,
            gridY: targetY
          })
        );
      });

      dockControls.appendChild(btn);
    });
  }

  // Piano completo inferior: 11 octavas MIDI (-1 a 9, notas MIDI 0 a 127) con nombre de nota y octava
  dockPiano.innerHTML = "";
  const notasPiano = [
    { n: "C", semi: 0, negra: false },
    { n: "C#", semi: 1, negra: true },
    { n: "D", semi: 2, negra: false },
    { n: "D#", semi: 3, negra: true },
    { n: "E", semi: 4, negra: false },
    { n: "F", semi: 5, negra: false },
    { n: "F#", semi: 6, negra: true },
    { n: "G", semi: 7, negra: false },
    { n: "G#", semi: 8, negra: true },
    { n: "A", semi: 9, negra: false },
    { n: "A#", semi: 10, negra: true },
    { n: "B", semi: 11, negra: false }
  ];

  const OCTAVAS_COMPLETAS = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const WHITE_WIDTH = 30;
  const BLACK_WIDTH = 20;
  let whiteIndex = 0;

  OCTAVAS_COMPLETAS.forEach((octava) => {
    notasPiano.forEach((nota) => {
      const midi = (octava + 1) * 12 + nota.semi;
      if (midi < 0 || midi > 127) return;

      const el = document.createElement("div");
      const etiqueta = nombreNota(midi);

      if (!nota.negra) {
        el.className = "dock-key-white" + (nota.semi === 0 ? " dock-key-c" : "");
        el.textContent = etiqueta;
        el.title = etiqueta;
        el.dataset.midi = midi;
        whiteIndex++;
        dockPiano.appendChild(el);
      } else {
        el.className = "dock-key-black";
        el.innerHTML = `<span>${nota.n}</span><span>${octava}</span>`;
        el.title = etiqueta;
        el.dataset.midi = midi;
        el.style.left = `${(whiteIndex * WHITE_WIDTH) - (BLACK_WIDTH / 2)}px`;
        dockPiano.appendChild(el);
      }

      // Drag and drop hacia la rejilla
      el.addEventListener("pointerdown", (e) => {
        iniciarArrastreDesdeDock(
          e,
          { html: etiqueta, esControl: false, color: colorNuevoPad },
          (targetX, targetY) => ({
            tipo: "nota",
            tecla: "",
            nota: midi,
            gridX: targetX,
            gridY: targetY,
            color: colorNuevoPad
          })
        );
      });
    });
  });

  dockPiano.style.width = `${whiteIndex * WHITE_WIDTH}px`;
}

if (dockPianoContainer) {
  dockPianoContainer.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      dockPianoContainer.scrollLeft += e.deltaY;
    }
  }, { passive: false });
}

if (btnPianoScrollIzq && dockPianoContainer) {
  btnPianoScrollIzq.addEventListener("click", () => {
    dockPianoContainer.scrollBy({ left: -210, behavior: "smooth" });
  });
}

if (btnPianoScrollDer && dockPianoContainer) {
  btnPianoScrollDer.addEventListener("click", () => {
    dockPianoContainer.scrollBy({ left: 210, behavior: "smooth" });
  });
}

inicializarDockPiano();

// --- POPUPS DE LA BARRA SUPERIOR ---
const btnRestaurarDefecto = document.getElementById("btnRestaurarDefecto");

function actualizarTextoBotonRestaurar() {
  if (!btnRestaurarDefecto) return;
  const esPro = esModoProActivo();
  btnRestaurarDefecto.textContent = esPro
    ? "Restaurar Modo Pro por defecto"
    : "Restaurar Modo Básico por defecto";
}

function abrirPopup(id) {
  const popup = document.getElementById(id);
  if (!popup) return;
  soltarTodos();
  if (id === "popup-ajustes") actualizarTextoBotonRestaurar();
  popup.style.display = "flex";
}

function cerrarPopup(id) {
  if (id === "popup-sonidos") {
    cerrarModalSonidos();
    return;
  }
  const popup = document.getElementById(id);
  if (popup) popup.style.display = "none";
}

const popupsMap = {
  "btn-popup-instrumento": "popup-instrumento",
  "btn-popup-rejilla": "popup-rejilla",
  "btn-popup-respaldo": "popup-respaldo",
  "btn-popup-ajustes": "popup-ajustes",
  "btn-popup-sonidos": "popup-sonidos"
};

Object.entries(popupsMap).forEach(([btnId, popupId]) => {
  const btn = document.getElementById(btnId);
  if (btn) btn.addEventListener("click", () => abrirPopup(popupId));

  const overlay = document.getElementById(popupId);
  if (overlay) {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) cerrarPopup(popupId);
    });
  }
});

document.querySelectorAll("[data-close-popup]").forEach((btn) => {
  btn.addEventListener("click", () => cerrarPopup(btn.dataset.closePopup));
});

// --- TEMA CLARO / OSCURO Y CONFLICTO DE TECLAS ---
const CLAVE_TEMA = "henar-lite-tema-v1";
const CLAVE_CONFLICTO = "henar-lite-conflicto-tecla-v1";
const selectTema = document.getElementById("select-tema");
const selectConflictoTecla = document.getElementById("select-conflicto-tecla");

function aplicarTema(tema) {
  document.body.classList.toggle("tema-claro", tema === "claro");
  if (selectTema) selectTema.value = tema;
}

let temaGuardado = "oscuro";
try {
  temaGuardado = localStorage.getItem(CLAVE_TEMA) || "oscuro";
} catch (e) {}
aplicarTema(temaGuardado);

if (selectTema) {
  selectTema.addEventListener("change", () => {
    const tema = selectTema.value;
    aplicarTema(tema);
    try {
      localStorage.setItem(CLAVE_TEMA, tema);
    } catch (e) {}
  });
}

if (selectConflictoTecla) {
  try {
    selectConflictoTecla.value = localStorage.getItem(CLAVE_CONFLICTO) || "preguntar";
  } catch (e) {}
  selectConflictoTecla.addEventListener("change", () => {
    try {
      localStorage.setItem(CLAVE_CONFLICTO, selectConflictoTecla.value);
    } catch (e) {}
  });
}

actualizarTextoBotonRestaurar();
if (btnRestaurarDefecto) {
  btnRestaurarDefecto.addEventListener("click", () => {
    const esPro = esModoProActivo();
    const nombreModo = esPro ? "Modo Pro" : "Modo Básico";
    if (!confirm(`¿Restaurar el piano de ${nombreModo} a los valores por defecto? Se perderán las teclas personalizadas de este modo.`)) {
      return;
    }
    restaurarAjustesPorDefectoActual();
    redibujarApp();
    cerrarPopup("popup-ajustes");
    mostrarAviso(`${nombreModo} restaurado por defecto`);
  });
}

// --- TOGGLE MODO BÁSICO / MODO PRO ---
const modeToggle = document.getElementById("modeToggle");

function aplicarModoPro(esPro) {
  document.body.classList.toggle("modo-pro", esPro);
  if (modeToggle) modeToggle.checked = esPro;
}

if (modeToggle) {
  const esProGuardado = esModoProActivo();
  aplicarModoPro(esProGuardado);

  modeToggle.addEventListener("change", () => {
    const esPro = modeToggle.checked;
    aplicarModoPro(esPro);
    cambiarModoPro(esPro);
    if (esPro) aplicarEscalaAPads(escalaActual, 60, false);
    redibujarApp();
    reproducirAvisoVoz(
      esPro ? "voz-modo-pro.mp3" : "voz-modo-basico.mp3",
      esPro ? "Modo Pro" : "Modo Básico"
    );
  });
}

// --- INPUTS DE REJILLA ---
const inputCols = document.getElementById("input-cols");
const inputFilas = document.getElementById("input-filas");

if (inputCols && inputFilas) {
  inputCols.value = configRejilla.cols;
  inputFilas.value = configRejilla.rows;

  const actualizarConfigRejilla = () => {
    configRejilla.cols = Math.max(5, parseInt(inputCols.value) || 26);
    configRejilla.rows = Math.max(5, parseInt(inputFilas.value) || 9);
    guardarRejilla();
    redibujarApp();
  };
  inputCols.addEventListener("input", actualizarConfigRejilla);
  inputFilas.addEventListener("input", actualizarConfigRejilla);
}

// Control del Teclado Global
window.addEventListener("keydown", (e) => {
  if (getEsperandoTeclaModal()) {
    e.preventDefault();
    if (e.code !== "Escape") {
      setTemporalTecla(e.code);
    }
    setEsperandoTeclaModal(false);
    const modalKeyBtn = document.getElementById("modalKeyBtn");
    if (modalKeyBtn) modalKeyBtn.classList.remove("esperando");
    return;
  }

  const i = ajustes.findIndex((a) => a.tecla === e.code);
  if (i === -1) return;
  e.preventDefault();
  if (e.repeat) return;
  activarPad(i);
});

window.addEventListener("keyup", (e) => {
  const i = ajustes.findIndex((a) => a.tecla === e.code);
  if (i !== -1) soltarPad(i);
});

window.addEventListener("blur", soltarTodos);

window.addEventListener("resize", () => {
  redibujarApp();
});

// Selector de Instrumento
const selectInstrumento = document.getElementById("select-instrumento");

function rellenarSelectorInstrumentos() {
  if (!selectInstrumento) return;
  selectInstrumento.innerHTML = "";
  INSTRUMENTOS.forEach((inst) => {
    const opcion = document.createElement("option");
    opcion.value = inst.id;
    opcion.textContent = inst.nombre;
    selectInstrumento.appendChild(opcion);
  });
  selectInstrumento.value = instrumentoActual;
}

if (selectInstrumento) {
  selectInstrumento.addEventListener("change", async () => {
    const nuevoVal = selectInstrumento.value;
    setInstrumentoActual(nuevoVal);
    guardarInstrumento(nuevoVal);
    actualizarBarraEstado();
    await cargarInstrumentoReal(nuevoVal);
  });
}

// --- GESTOR DE SONIDOS ---
const btnPopupSonidos = document.getElementById("btn-popup-sonidos");
if (btnPopupSonidos) {
  // Sobreescribir el comportamiento genérico: usar abrirModalSonidos
  btnPopupSonidos.addEventListener("click", (e) => {
    e.stopPropagation();
    abrirModalSonidos();
  });
}

const btnCargarMasivo = document.getElementById("btnCargarMasivo");
const inputSonidosMasivo = document.getElementById("inputSonidosMasivo");
if (btnCargarMasivo && inputSonidosMasivo) {
  btnCargarMasivo.addEventListener("click", () => inputSonidosMasivo.click());
  inputSonidosMasivo.addEventListener("change", async () => {
    if (inputSonidosMasivo.files.length > 0) {
      await cargarArchivosMasivo(inputSonidosMasivo.files);
    }
    inputSonidosMasivo.value = "";
  });
}

// --- IMPORTAR Y EXPORTAR ---
if (btnExportar) {
  btnExportar.addEventListener("click", () => {
    const nombreSugerido = `henar-config-${new Date().toISOString().slice(0, 10)}`;
    const nombreUsuario = prompt("Introduce un nombre para el archivo de configuración:", nombreSugerido);

    if (nombreUsuario !== null) {
      exportarDatosAjustes(nombreUsuario);
    }
  });
}

if (btnImportarTrigger && fileInput) {
  btnImportarTrigger.addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", (e) => {
    const archivo = e.target.files[0];
    if (archivo) {
      importarDatosAjustes(archivo, () => {
        if (inputCols) inputCols.value = configRejilla.cols;
        if (inputFilas) inputFilas.value = configRejilla.rows;
        redibujarApp();
      });
    }
    fileInput.value = "";
  });
}

// --- EXPORTAR / IMPORTAR PAQUETE ZIP COMPLETO ---
const btnExportarZip = document.getElementById("btnExportarZip");
const btnImportarZipTrigger = document.getElementById("btnImportarZipTrigger");
const fileInputZip = document.getElementById("fileInputZip");

if (btnExportarZip) {
  btnExportarZip.addEventListener("click", async () => {
    try {
      const { mostrarAviso } = await import('./audio.js');
      mostrarAviso("Preparando paquete ZIP…");

      // 1. Recoger la configuración actual
      const configExport = {
        app: "HENAR Lite",
        version: "2.0",
        configRejilla: configRejilla,
        ajustes: ajustes,
        instrumentoActual: instrumentoActual
      };

      const entradas = [];
      entradas.push({ nombre: "config.json", datos: JSON.stringify(configExport, null, 2) });

      // 2. Recoger todos los audios de IndexedDB
      const claves = await listarClavesAudios();
      for (const clave of claves) {
        const registro = await obtenerArchivoAudio(clave);
        if (registro && registro.buffer) {
          const carpeta = clave.includes("/") ? "" : "sonidos/";
          entradas.push({
            nombre: carpeta + clave,
            datos: registro.buffer
          });
        }
      }

      // 3. Generar ZIP y descargar
      const zipBlob = crearArchivoZip(entradas);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `henar-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      mostrarAviso("Paquete ZIP exportado ✓");
    } catch (err) {
      console.error("Error al exportar ZIP:", err);
      const { mostrarAviso } = await import('./audio.js');
      mostrarAviso("Error al exportar el paquete");
    }
  });
}

if (btnImportarZipTrigger && fileInputZip) {
  btnImportarZipTrigger.addEventListener("click", () => fileInputZip.click());

  fileInputZip.addEventListener("change", async (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    fileInputZip.value = "";

    try {
      const { mostrarAviso } = await import('./audio.js');
      mostrarAviso("Importando paquete ZIP…");

      const arrayBuffer = await archivo.arrayBuffer();
      const archivosZip = await leerArchivoZip(arrayBuffer);

      let configEncontrada = false;

      for (const item of archivosZip) {
        if (item.nombre === "config.json") {
          // Restaurar configuración
          const texto = new TextDecoder().decode(item.buffer);
          const contenido = JSON.parse(texto);

          if (contenido && contenido.configRejilla && Array.isArray(contenido.ajustes)) {
            configRejilla.cols = contenido.configRejilla.cols;
            configRejilla.rows = contenido.configRejilla.rows;
            guardarRejilla();

            ajustes.length = 0;
            ajustes.push(...contenido.ajustes);
            guardarAjustes();

            if (contenido.instrumentoActual) {
              setInstrumentoActual(contenido.instrumentoActual);
              guardarInstrumento(contenido.instrumentoActual);
            }

            if (inputCols) inputCols.value = configRejilla.cols;
            if (inputFilas) inputFilas.value = configRejilla.rows;

            configEncontrada = true;
          }
        } else {
          // Guardar audio en IndexedDB
          let clave = item.nombre;
          // Quitar prefijo "sonidos/" si lo tiene
          if (clave.startsWith("sonidos/")) clave = clave.substring(8);
          await guardarArchivoAudio(clave, item.buffer);
        }
      }

      redibujarApp();

      if (configEncontrada) {
        mostrarAviso(`Importado: config + ${archivosZip.length - 1} archivo(s)`);
      } else {
        mostrarAviso(`Importado: ${archivosZip.length} archivo(s) de audio`);
      }
    } catch (err) {
      console.error("Error al importar ZIP:", err);
      const { mostrarAviso } = await import('./audio.js');
      mostrarAviso("Error al importar el paquete ZIP");
    }
  });
}

// Arranque de la App
abrirDB().catch((err) => console.warn("No se pudo abrir IndexedDB:", err));
if (esModoProActivo()) {
  aplicarEscalaAPads(escalaActual, 60, false);
}
actualizarBarraEstado();
redibujarApp();
cargarListaInstrumentos().then(() => {
  rellenarSelectorInstrumentos();
  actualizarBarraEstado();
  cargarInstrumentoReal(instrumentoActual);
});
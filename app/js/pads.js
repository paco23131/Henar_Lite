import { COLORES, ajustes, configRejilla, guardarAjustes, escalaActual, escaladorActivo } from './config.js';
import { empezarSonido, pararSonido, cambiarVolumen, cambiarOctava, cambiarTonalidad, toggleVoz, toggleSustain, ciclarInstrumento, mostrarAviso, getOctaveOffset, apagarTodasLasNotas, aplicarEscalaAPads, toggleEscalador, cambiarEscala } from './audio.js';

const contenedorPads = document.getElementById("pads");
export const botonesPads = [];

const PAD_WIDTH_CELLS = 2;
const PAD_HEIGHT_CELLS = 3;

export const ETIQUETAS_ACCION = {
  "subir": "Vol<br>+",
  "bajar": "Vol<br>-",
  "instrumento_mas": "Inst<br>▲",
  "instrumento_menos": "Inst<br>▼",
  "tonalidad_mas": "Ton<br>▲",
  "tonalidad_menos": "Ton<br>▼",
  "tonalidad_ciclico": "Ton<br>↻",
  "escala_mas": "Esc<br>▲",
  "escala_menos": "Esc<br>▼",
  "voz_toggle": "Voz",
  "sustain": "Sust",
  "escalador": "Escala"
};

export function nombreNota(midi) {
  const NOMBRES_NOTA = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return NOMBRES_NOTA[midi % 12] + (Math.floor(midi / 12) - 1);
}

function notaVisiblePad(notaBase, modoEdicion = false) {
  const offset = modoEdicion ? 0 : getOctaveOffset();
  const midi = Math.max(0, Math.min(127, notaBase + offset));
  return nombreNota(midi);
}

export function actualizarEtiquetasNotas() {
  for (let i = 0; i < ajustes.length; i++) {
    if (ajustes[i].tipo === "control" || !botonesPads[i]) continue;
    const spanNota = botonesPads[i].querySelector(".nota");
    if (spanNota) {
      spanNota.textContent = notaVisiblePad(ajustes[i].nota, false);
    }
  }
}

export function etiquetaTecla(codigo) {
  if (!codigo) return "—";
  if (codigo === "Space") return "Espacio";
  return codigo
    .replace(/^Key/, "")
    .replace(/^Digit/, "")
    .replace(/^Numpad/, "Num ")
    .replace(/^Arrow/, "Flecha ");
}

export function ejecutarAccionControl(accion, activar) {
  switch (accion) {
    case "subir":
    case "volumen_mas":
      if (activar) cambiarVolumen(0.1);
      break;
    case "bajar":
    case "volumen_menos":
      if (activar) cambiarVolumen(-0.1);
      break;
    case "octava_mas":
      if (activar) { cambiarOctava(1); actualizarEtiquetasNotas(); }
      break;
    case "octava_menos":
      if (activar) { cambiarOctava(-1); actualizarEtiquetasNotas(); }
      break;
    case "instrumento_mas":
    case "instrumento":
      if (activar) ciclarInstrumento(1);
      break;
    case "instrumento_menos":
      if (activar) ciclarInstrumento(-1);
      break;
    case "tonalidad_mas":
      if (activar) { cambiarTonalidad(1); actualizarEtiquetasNotas(); }
      break;
    case "tonalidad_menos":
      if (activar) { cambiarTonalidad(-1); actualizarEtiquetasNotas(); }
      break;
    case "tonalidad_ciclico":
      if (activar) { cambiarTonalidad(1); actualizarEtiquetasNotas(); }
      break;
    case "escala_mas":
  if (activar) {
    cambiarEscala(1);
    actualizarEtiquetasNotas();
    actualizarEstadoVisualEscalador();
  }
  break;
case "escala_menos":
  if (activar) {
    cambiarEscala(-1);
    actualizarEtiquetasNotas();
    actualizarEstadoVisualEscalador();
  }
  break;
case "escalador":
  if (activar) {
    toggleEscalador();
    actualizarEtiquetasNotas();
    actualizarEstadoVisualEscalador();
  }
  break;
    case "voz_toggle":
      if (activar) toggleVoz();
      break;
    case "sustain":
      toggleSustain(activar);
      break;
    case "escalador":
      if (activar) mostrarAviso("Escalador");
      break;
  }
}

export function activarPad(i) {
  if (botonesPads[i]) botonesPads[i].classList.add("activo");
  
  const pad = ajustes[i];
  if (pad.tipo === "control") {
    ejecutarAccionControl(pad.accion, true);
  } else {
    empezarSonido(i);
  }
}

export function soltarPad(i) {
  const pad = ajustes[i];
  if (!pad) return;
  const esToggleMarcado = pad.tipo === "control" && pad.accion === "escalador" && escaladorActivo;
  if (botonesPads[i] && !esToggleMarcado) {
    botonesPads[i].classList.remove("activo");
  }
  if (pad.tipo === "control") {
    if (pad.accion === "sustain") {
      ejecutarAccionControl("sustain", false);
    }
  } else {
    pararSonido(i);
  }
}

export function soltarTodos() {
  for (let i = 0; i < ajustes.length; i++) {
    soltarPad(i);
  }
}

export function hayColision(x, y, w, h, excluirIndex, listaAjustes, cols, rows) {
  if (x < 0 || y < 0 || x + w > cols || y + h > rows) return true;

  for (let i = 0; i < listaAjustes.length; i++) {
    if (i === excluirIndex) continue;
    const p = listaAjustes[i];
    const px = p.gridX !== undefined ? p.gridX : 0;
    const py = p.gridY !== undefined ? p.gridY : 0;

    if (x < px + PAD_WIDTH_CELLS && x + w > px && y < py + PAD_HEIGHT_CELLS && y + h > py) {
      return true;
    }
  }
  return false;
}

export function anadirPad(callbackRedibujar) {
  soltarTodos();
  let hueco = null;

  for (let y = 0; y <= configRejilla.rows - PAD_HEIGHT_CELLS; y++) {
    for (let x = 0; x <= configRejilla.cols - PAD_WIDTH_CELLS; x++) {
      if (!hayColision(x, y, PAD_WIDTH_CELLS, PAD_HEIGHT_CELLS, -1, ajustes, configRejilla.cols, configRejilla.rows)) {
        hueco = { gridX: x, gridY: y };
        break;
      }
    }
    if (hueco) break;
  }

  if (!hueco) {
    alert("No hay suficiente espacio libre en la rejilla para añadir más pads.");
    return;
  }

  const nuevoIndex = ajustes.length;
  ajustes.push({
    tipo: "nota",
    tecla: "Key" + String.fromCharCode(65 + (nuevoIndex % 26)),
    nota: 60 + (nuevoIndex % 12),
    gridX: hueco.gridX,
    gridY: hueco.gridY,
    color: COLORES[nuevoIndex % COLORES.length]
  });

  guardarAjustes();
  if (callbackRedibujar) callbackRedibujar();
}

export function eliminarPad(i, callbackRedibujar) {
  soltarTodos();
  ajustes.splice(i, 1);
  guardarAjustes();
  if (callbackRedibujar) callbackRedibujar();
}

export function dibujarPads(obtenerModoEdicion = () => false, abrirModalCallback = null, callbackRedibujar = null) {
  if (!contenedorPads) return;
  contenedorPads.innerHTML = "";
  botonesPads.length = 0;

  const anchoContenedor = contenedorPads.clientWidth || window.innerWidth;
  const altoContenedor = contenedorPads.clientHeight || window.innerHeight;

  const cellWidth = anchoContenedor / configRejilla.cols;
  const cellHeight = altoContenedor / configRejilla.rows;

  contenedorPads.style.setProperty("--cell-width", cellWidth + "px");
  contenedorPads.style.setProperty("--cell-height", cellHeight + "px");

  const modoEdicion = obtenerModoEdicion && obtenerModoEdicion();

  for (let i = 0; i < ajustes.length; i++) {
    const boton = document.createElement("button");
    boton.type = "button";
    
    const esControl = ajustes[i].tipo === "control";
    boton.className = esControl ? "pad control-surface" : "pad";
    
    if (!esControl) {
      boton.style.setProperty("--color", ajustes[i].color || COLORES[i % COLORES.length]);
    }
    
    boton.dataset.index = i;

    if (typeof ajustes[i].gridX !== "number" || typeof ajustes[i].gridY !== "number") {
      ajustes[i].gridX = 0;
      ajustes[i].gridY = 0;
    }

    const GAP = 2;
    const pxX = (ajustes[i].gridX * cellWidth) + GAP;
    const pxY = (ajustes[i].gridY * cellHeight) + GAP;
    
    boton.style.left = `${pxX}px`;
    boton.style.top = `${pxY}px`;

    let htmlContenido = "";
    if (esControl) {
      const nombreAccion = ETIQUETAS_ACCION[ajustes[i].accion] || "Control";
      htmlContenido =
        '<span class="nota">' + nombreAccion + "</span>" +
        '<span class="tecla">' + etiquetaTecla(ajustes[i].tecla) + "</span>";
    } else {
      htmlContenido =
        '<span class="nota">' + notaVisiblePad(ajustes[i].nota, modoEdicion) + "</span>" +
        '<span class="tecla">' + etiquetaTecla(ajustes[i].tecla) + "</span>";
    }

    if (modoEdicion) {
      htmlContenido += '<span class="pad-delete-btn" title="Eliminar pad">✕</span>';
    }

    boton.innerHTML = htmlContenido;

    // Botón de eliminar directo en modo edición
    const btnBorrar = boton.querySelector(".pad-delete-btn");
    if (btnBorrar) {
      btnBorrar.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        eliminarPad(i, callbackRedibujar);
      });
      btnBorrar.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
    }

    let arrastrando = false;
    let haMapeadoArrastre = false;
    let startX = 0;
    let startY = 0;
    let offsetStartX = 0;
    let offsetStartY = 0;

    boton.addEventListener("pointerdown", (e) => {
      if (e.target && e.target.closest && e.target.closest(".pad-delete-btn")) {
        return;
      }
      e.preventDefault();

      if (modoEdicion) {
        arrastrando = true;
        haMapeadoArrastre = false;
        startX = e.clientX;
        startY = e.clientY;
        const rect = boton.getBoundingClientRect();
        offsetStartX = e.clientX - rect.left;
        offsetStartY = e.clientY - rect.top;
        try { boton.setPointerCapture(e.pointerId); } catch (_) {}
      } else {
        activarPad(i);
      }
    });

    boton.addEventListener("pointermove", (e) => {
      if (!arrastrando || !modoEdicion) return;

      const diff = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (diff > 5) {
        haMapeadoArrastre = true;
      }
      
      const contenedorRect = contenedorPads.getBoundingClientRect();
      let rawX = e.clientX - contenedorRect.left - offsetStartX;
      let rawY = e.clientY - contenedorRect.top - offsetStartY;

      let targetGridX = Math.round(rawX / cellWidth);
      let targetGridY = Math.round(rawY / cellHeight);

      targetGridX = Math.max(0, Math.min(targetGridX, configRejilla.cols - PAD_WIDTH_CELLS));
      targetGridY = Math.max(0, Math.min(targetGridY, configRejilla.rows - PAD_HEIGHT_CELLS));

      if (!hayColision(targetGridX, targetGridY, PAD_WIDTH_CELLS, PAD_HEIGHT_CELLS, i, ajustes, configRejilla.cols, configRejilla.rows)) {
        ajustes[i].gridX = targetGridX;
        ajustes[i].gridY = targetGridY;
        boton.style.left = `${(targetGridX * cellWidth) + GAP}px`;
        boton.style.top = `${(targetGridY * cellHeight) + GAP}px`;
      }
    });

    const finalizarInteraccion = (e) => {
      if (arrastrando) {
        arrastrando = false;
        try { boton.releasePointerCapture(e.pointerId); } catch (_) {}
        guardarAjustes();

        // Si no hubo arrastre notable (clic normal en el pad), abrir modal de configuración
        if (!haMapeadoArrastre && modoEdicion) {
          if (abrirModalCallback) abrirModalCallback(i);
        }
      }
      soltarPad(i);
    };

    boton.addEventListener("pointerup", finalizarInteraccion);
    boton.addEventListener("pointercancel", finalizarInteraccion);
    boton.addEventListener("pointerleave", () => {
      if (!modoEdicion) soltarPad(i);
    });

    contenedorPads.appendChild(boton);
    botonesPads.push(boton);
  }
}

export function actualizarEstadoVisualEscalador() {
  for (let i = 0; i < ajustes.length; i++) {
    if (ajustes[i].tipo === "control" && ajustes[i].accion === "escalador" && botonesPads[i]) {
      botonesPads[i].classList.toggle("activo", escaladorActivo);
      botonesPads[i].setAttribute("aria-pressed", String(escaladorActivo));
    }
  }
}


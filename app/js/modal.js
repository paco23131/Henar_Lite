import { ajustes, guardarAjustes, COLORES } from './config.js';
import { etiquetaTecla } from './pads.js';

let currentEditingPadIndex = null;
let esperandoTeclaModal = false;
let temporalTecla = "";
let redibujarCallback = null;

const configModal = document.getElementById("configModal");
const closeModalBtn = document.getElementById("closeModalBtn");
const saveConfigBtn = document.getElementById("saveConfigBtn");
const selectedPadLabel = document.getElementById("selectedPadLabel");
const modalKeyBtn = document.getElementById("modalKeyBtn");
const padColorPalette = document.getElementById("padColorPalette");

const PALETA_COLORES = COLORES;
let selectedColor = PALETA_COLORES[0];

function renderColorPalette() {
  if (!padColorPalette) return;
  padColorPalette.innerHTML = "";
  PALETA_COLORES.forEach((color) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "color-swatch" + (color.toLowerCase() === selectedColor.toLowerCase() ? " selected" : "");
    btn.style.backgroundColor = color;
    btn.setAttribute("aria-label", color);
    btn.addEventListener("click", () => {
      selectedColor = color;
      renderColorPalette();
    });
    padColorPalette.appendChild(btn);
  });
}

// Nuevos elementos del modal
const padTypeSelect = document.getElementById("padTypeSelect");
const configNotaGroup = document.getElementById("configNotaGroup");
const configControlGroup = document.getElementById("configControlGroup");
const controlActionSelect = document.getElementById("controlActionSelect");

const noteSelect = document.getElementById("noteSelect");
const octaveSelect = document.getElementById("octaveSelect");

const NOMBRES_NOTA = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteMap = { "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11 };

function calcularMidiDesdeNota(note, octave) {
  const semitone = noteMap[note] !== undefined ? noteMap[note] : 0;
  return Math.max(0, Math.min(127, (parseInt(octave) + 1) * 12 + semitone));
}

export function getEsperandoTeclaModal() {
  return esperandoTeclaModal;
}

export function setEsperandoTeclaModal(val) {
  esperandoTeclaModal = val;
}

export function setTemporalTecla(codigo) {
  temporalTecla = codigo;
  if (modalKeyBtn) modalKeyBtn.textContent = "Tecla: " + etiquetaTecla(temporalTecla);
}

if (modalKeyBtn) {
  modalKeyBtn.addEventListener("click", () => {
    esperandoTeclaModal = true;
    modalKeyBtn.textContent = "Pulsa una tecla...";
    modalKeyBtn.classList.add("esperando");
  });
}

// Alternar visibilidad de grupos en el modal según el tipo de pad
if (padTypeSelect) {
  padTypeSelect.addEventListener("change", () => {
    const esControl = padTypeSelect.value === "control";
    if (configNotaGroup) configNotaGroup.style.display = esControl ? "none" : "block";
    if (configControlGroup) configControlGroup.style.display = esControl ? "block" : "none";
  });
}

export function abrirModal(padIndex, cbRedibujar) {
  currentEditingPadIndex = padIndex;
  redibujarCallback = cbRedibujar;
  const datosPad = ajustes[padIndex];
  temporalTecla = datosPad.tecla;

  if (selectedPadLabel) selectedPadLabel.textContent = `Configurando Pad ${padIndex + 1}`;
  if (modalKeyBtn) modalKeyBtn.textContent = "Tecla: " + etiquetaTecla(temporalTecla);
  
  const tipo = datosPad.tipo || "nota";
  if (padTypeSelect) padTypeSelect.value = tipo;

  if (tipo === "control") {
    if (configNotaGroup) configNotaGroup.style.display = "none";
    if (configControlGroup) configControlGroup.style.display = "block";
    if (controlActionSelect) controlActionSelect.value = datosPad.accion || "subir";
  } else {
    if (configNotaGroup) configNotaGroup.style.display = "block";
    if (configControlGroup) configControlGroup.style.display = "none";
    selectedColor = datosPad.color || COLORES[padIndex % COLORES.length];
    renderColorPalette();

    const midi = datosPad.nota !== undefined ? datosPad.nota : 60;
    const notaIndex = midi % 12;
    const octava = Math.floor(midi / 12) - 1;

    if (noteSelect) noteSelect.value = NOMBRES_NOTA[notaIndex];
    if (octaveSelect) octaveSelect.value = Math.max(-1, Math.min(9, octava));
  }

  if (configModal) configModal.style.display = "flex";
}

export function cerrarModal() {
  esperandoTeclaModal = false;
  if (modalKeyBtn) modalKeyBtn.classList.remove("esperando");
  if (configModal) configModal.style.display = "none";
  currentEditingPadIndex = null;
}

const CLAVE_CONFLICTO = "henar-lite-conflicto-tecla-v1";
const popupConflicto = document.getElementById("popup-conflicto-tecla");
const conflictoTeclaTexto = document.getElementById("conflictoTeclaTexto");
const recordarConflictoCheck = document.getElementById("recordarConflictoCheck");
const btnConflictoIntercambiar = document.getElementById("btnConflictoIntercambiar");
const btnConflictoDesasignar = document.getElementById("btnConflictoDesasignar");

function finalizarGuardadoPad(tipo) {
  ajustes[currentEditingPadIndex].tecla = temporalTecla;
  ajustes[currentEditingPadIndex].tipo = tipo;

  if (tipo === "control") {
    ajustes[currentEditingPadIndex].accion = controlActionSelect ? controlActionSelect.value : "subir";
    delete ajustes[currentEditingPadIndex].nota;
    delete ajustes[currentEditingPadIndex].color;
  } else {
    const notaStr = noteSelect ? noteSelect.value : "C";
    const octavaStr = octaveSelect ? octaveSelect.value : "5";
    ajustes[currentEditingPadIndex].nota = calcularMidiDesdeNota(notaStr, octavaStr);
    ajustes[currentEditingPadIndex].color = selectedColor;
    delete ajustes[currentEditingPadIndex].accion;
  }

  guardarAjustes();
  if (redibujarCallback) redibujarCallback();
  cerrarModal();
}

if (saveConfigBtn) {
  saveConfigBtn.addEventListener("click", () => {
    if (currentEditingPadIndex === null) {
      cerrarModal();
      return;
    }

    const tipo = padTypeSelect ? padTypeSelect.value : "nota";
    const otro = temporalTecla ? ajustes.findIndex((a) => a.tecla === temporalTecla) : -1;

    if (otro !== -1 && otro !== currentEditingPadIndex) {
      let modoConflicto = "preguntar";
      try {
        modoConflicto = localStorage.getItem(CLAVE_CONFLICTO) || "preguntar";
      } catch (e) {}

      if (modoConflicto === "intercambiar") {
        ajustes[otro].tecla = ajustes[currentEditingPadIndex].tecla;
        finalizarGuardadoPad(tipo);
        return;
      }
      if (modoConflicto === "desasignar") {
        ajustes[otro].tecla = "";
        finalizarGuardadoPad(tipo);
        return;
      }

      if (popupConflicto) {
        if (conflictoTeclaTexto) {
          conflictoTeclaTexto.textContent = `La tecla "${etiquetaTecla(temporalTecla)}" ya está asignada al Pad ${otro + 1}. ¿Qué quieres hacer?`;
        }
        if (recordarConflictoCheck) recordarConflictoCheck.checked = false;

        const resolver = (accion) => {
          if (recordarConflictoCheck && recordarConflictoCheck.checked) {
            try {
              localStorage.setItem(CLAVE_CONFLICTO, accion);
              const sel = document.getElementById("select-conflicto-tecla");
              if (sel) sel.value = accion;
            } catch (e) {}
          }
          if (accion === "intercambiar") {
            ajustes[otro].tecla = ajustes[currentEditingPadIndex].tecla;
          } else {
            ajustes[otro].tecla = "";
          }
          popupConflicto.style.display = "none";
          finalizarGuardadoPad(tipo);
        };

        if (btnConflictoIntercambiar) btnConflictoIntercambiar.onclick = () => resolver("intercambiar");
        if (btnConflictoDesasignar) btnConflictoDesasignar.onclick = () => resolver("desasignar");
        popupConflicto.style.display = "flex";
        return;
      }
    }

    finalizarGuardadoPad(tipo);
  });
}

if (closeModalBtn) {
  closeModalBtn.addEventListener("click", cerrarModal);
}
export const NUM_PADS = 15;
export const CLAVE_GUARDADO = "henar-lite-ajustes-v1";
export const COLORES = [
  "#ffffff", // Blanco
  "#222222", // Negro
  "#ff6b6b", // Rojo
  "#ffa94d", // Naranja
  "#ffd43b", // Amarillo
  "#69db7c", // Verde
  "#4dabf7", // Azul
  "#b197fc", // Morado
  "#f06595", // Rosa
  "#20c997"  // Turquesa
];
export const NOTAS_POR_DEFECTO = [60, 62, 64, 65, 67, 69, 71, 73, 75, 77, 79, 81, 83, 85, 87];

// Lista de instrumentos. Se rellena al arrancar leyendo instrumentos/instrumentos.json,
// así que para añadir un instrumento no hace falta tocar el código (ver tools/).
// Cada uno es { id, nombre, programa, archivo, rango }.
export const INSTRUMENTOS = [];

export async function cargarListaInstrumentos() {
  try {
    const respuesta = await fetch(new URL("../instrumentos/instrumentos.json", import.meta.url));
    if (!respuesta.ok) throw new Error("HTTP " + respuesta.status);
    const datos = await respuesta.json();
    const lista = (datos.instrumentos || []).filter(
      (i) => i && typeof i.id === "string" && typeof i.archivo === "string" && Number.isInteger(i.programa)
    );
    // El sintetizador tiene 16 canales y uno es de percusión: caben 15 instrumentos
    INSTRUMENTOS.length = 0;
    INSTRUMENTOS.push(...lista.slice(0, 15));
  } catch (e) {
    console.warn("No se pudo leer la lista de instrumentos; sonará un tono básico.", e);
  }

  // Si el instrumento guardado ya no existe en la lista, se usa el primero
  if (INSTRUMENTOS.length > 0 && !INSTRUMENTOS.some((i) => i.id === instrumentoActual)) {
    setInstrumentoActual(INSTRUMENTOS[0].id);
    guardarInstrumento(INSTRUMENTOS[0].id);
  }
}

export let configRejilla = {
  cols: 26,
  rows: 9,
  cellSize: 20
};

const CLAVE_INSTRUMENTO = "henar-lite-instrumento-v1";

export function cargarInstrumento() {
  try {
    return localStorage.getItem(CLAVE_INSTRUMENTO) || "piano";
  } catch (e) {
    return "piano";
  }
}

export function guardarInstrumento(val) {
  try {
    localStorage.setItem(CLAVE_INSTRUMENTO, val);
  } catch (e) {}
}

export let instrumentoActual = cargarInstrumento();
export function setInstrumentoActual(val) {
  instrumentoActual = val;
}

const CLAVE_REJILLA = "henar-lite-rejilla-v1";

export function cargarRejilla() {
  try {
    const t = localStorage.getItem(CLAVE_REJILLA);
    if (t) return JSON.parse(t);
  } catch (e) {}
  return configRejilla;
}

export function guardarRejilla() {
  try {
    localStorage.setItem(CLAVE_REJILLA, JSON.stringify(configRejilla));
  } catch (e) {}
}

configRejilla = cargarRejilla();

export const CLAVE_GUARDADO_BASICO = "henar-lite-ajustes-basico-v2";
export const CLAVE_GUARDADO_PRO = "henar-lite-ajustes-pro-v2";
export const CLAVE_MODO_PRO = "henar-lite-modo-pro-v1";

// Generar configuración por defecto para Modo Básico:
// Octava de piano (C4 a C5) con teclas blancas y negras posicionadas naturalmente en la rejilla de 26 cols x 9 filas,
// más pads de control básicos: Sustain, Instrumento Up/Down, Activar/desactivar voz.
export function ajustesPorDefectoBasico() {
  const lista = [];

  // Teclas blancas: C4, D4, E4, F4, G4, A4, B4, C5 (8 notas)
  // Cada pad mide 2 cols x 3 filas. Fila inferior: gridY = 5
  // Colocadas en columnas 2, 5, 8, 11, 14, 17, 20, 23
  const blancas = [
    { nota: 60, tecla: "KeyZ", col: 2 },
    { nota: 62, tecla: "KeyX", col: 5 },
    { nota: 64, tecla: "KeyC", col: 8 },
    { nota: 65, tecla: "KeyV", col: 11 },
    { nota: 67, tecla: "KeyB", col: 14 },
    { nota: 69, tecla: "KeyN", col: 17 },
    { nota: 71, tecla: "KeyM", col: 20 },
    { nota: 72, tecla: "Comma", col: 23 }
  ];

  blancas.forEach((b) => {
    lista.push({
      tipo: "nota",
      tecla: b.tecla,
      nota: b.nota,
      gridX: b.col,
      gridY: 5,
      color: "#ffffff"
    });
  });

  // Teclas negras: C#4, D#4, F#4, G#4, A#4
  // Fila superior sobre las blancas: gridY = 1.
  // Colocadas entre las blancas correspondientes:
  // C# (col 3-4 -> col 3), D# (col 6-7 -> col 6), F# (col 12-13 -> col 12), G# (col 15-16 -> col 15), A# (col 18-19 -> col 18)
  const negras = [
    { nota: 61, tecla: "KeyS", col: 3 },
    { nota: 63, tecla: "KeyD", col: 6 },
    { nota: 66, tecla: "KeyG", col: 12 },
    { nota: 68, tecla: "KeyH", col: 15 },
    { nota: 70, tecla: "KeyJ", col: 18 }
  ];

  negras.forEach((n) => {
    lista.push({
      tipo: "nota",
      tecla: n.tecla,
      nota: n.nota,
      gridX: n.col,
      gridY: 1,
      color: "#222222"
    });
  });

  // Pads de control básicos en modo básico (esquinas / laterales):
  // Columna 0: Inst Up (gridY=1), Inst Down (gridY=5)
  // Columna 21 / 24 arriba: Sustain (gridX=21, gridY=1), Voz (gridX=24, gridY=1)
  lista.push({
    tipo: "control",
    accion: "instrumento_mas",
    tecla: "KeyQ",
    gridX: 0,
    gridY: 1
  });
  lista.push({
    tipo: "control",
    accion: "instrumento_menos",
    tecla: "KeyA",
    gridX: 0,
    gridY: 5
  });
  lista.push({
    tipo: "control",
    accion: "sustain",
    tecla: "Space",
    gridX: 21,
    gridY: 1
  });
  lista.push({
    tipo: "control",
    accion: "voz_toggle",
    tecla: "KeyP",
    gridX: 24,
    gridY: 1
  });

  return lista;
}

// Generar configuración por defecto para Modo Pro:
// Teclas blancas exclusivamente + teclas de control: escalador, cambio octava (subir/bajar),
// cambio tonalidad (subir/bajar), cambio instrumento (up/down), selección de escala (subir/bajar), sustain, voz
export function ajustesPorDefectoPro() {
  const lista = [];

  // Fila de notas blancas (escala natural) ocupando la fila inferior (gridY=5) o centrada
  // C4, D4, E4, F4, G4, A4, B4, C5, D5, E5, F5
  const notasPro = [
    { nota: 60, tecla: "KeyZ", col: 2 },
    { nota: 62, tecla: "KeyX", col: 4 },
    { nota: 64, tecla: "KeyC", col: 6 },
    { nota: 65, tecla: "KeyV", col: 8 },
    { nota: 67, tecla: "KeyB", col: 10 },
    { nota: 69, tecla: "KeyN", col: 12 },
    { nota: 71, tecla: "KeyM", col: 14 },
    { nota: 72, tecla: "Comma", col: 16 },
    { nota: 74, tecla: "Period", col: 18 },
    { nota: 76, tecla: "Minus", col: 20 },
    { nota: 77, tecla: "KeyL", col: 22 }
  ];

  notasPro.forEach((np) => {
    lista.push({
      tipo: "nota",
      tecla: np.tecla,
      nota: np.nota,
      gridX: np.col,
      gridY: 5,
      color: "#ffffff"
    });
  });

  // Fila superior (gridY=1) y laterales para controles pro:
  // Octava subir/bajar, Tonalidad subir/bajar, Escala subir/bajar, Inst up/down, Escalador, Sustain, Voz
  const controles = [
    { accion: "instrumento_mas", tecla: "Digit1", gridX: 0, gridY: 1 },
    { accion: "instrumento_menos", tecla: "KeyQ", gridX: 0, gridY: 5 },
    { accion: "subir", tecla: "Digit2", gridX: 2, gridY: 1 },         // Octava/Nota subir
    { accion: "bajar", tecla: "Digit3", gridX: 4, gridY: 1 },         // Octava/Nota bajar
    { accion: "tonalidad_mas", tecla: "Digit4", gridX: 6, gridY: 1 },
    { accion: "tonalidad_menos", tecla: "Digit5", gridX: 8, gridY: 1 },
    { accion: "escala_mas", tecla: "Digit6", gridX: 10, gridY: 1 },
    { accion: "escala_menos", tecla: "Digit7", gridX: 12, gridY: 1 },
    { accion: "escalador", tecla: "Digit8", gridX: 14, gridY: 1 },
    { accion: "sustain", tecla: "Space", gridX: 16, gridY: 1 },
    { accion: "voz_toggle", tecla: "Digit9", gridX: 18, gridY: 1 }
  ];

  controles.forEach((c) => {
    lista.push({
      tipo: "control",
      accion: c.accion,
      tecla: c.tecla,
      gridX: c.gridX,
      gridY: c.gridY
    });
  });

  return lista;
}

export function esModoProActivo() {
  try {
    return localStorage.getItem(CLAVE_MODO_PRO) === "true";
  } catch (e) {
    return false;
  }
}

export function cargarAjustes() {
  const esPro = esModoProActivo();
  const clave = esPro ? CLAVE_GUARDADO_PRO : CLAVE_GUARDADO_BASICO;
  try {
    const texto = localStorage.getItem(clave);
    if (texto) {
      const datos = JSON.parse(texto);
      const valido =
        Array.isArray(datos) &&
        datos.length > 0 &&
        datos.every(
          (d) =>
          d &&
          typeof d.tecla === "string" &&
          Number.isInteger(d.gridX) &&
          Number.isInteger(d.gridY) &&
          (d.tipo === "control" ? typeof d.accion === "string" : Number.isInteger(d.nota))
        );
      if (valido) return datos;
    }
  } catch (e) {}
  return esPro ? ajustesPorDefectoPro() : ajustesPorDefectoBasico();
}

export function guardarAjustes() {
  const esPro = esModoProActivo();
  const clave = esPro ? CLAVE_GUARDADO_PRO : CLAVE_GUARDADO_BASICO;
  try {
    localStorage.setItem(clave, JSON.stringify(ajustes));
  } catch (e) {}
}

export let ajustes = cargarAjustes();

export function cambiarModoPro(esPro) {
  try {
    localStorage.setItem(CLAVE_MODO_PRO, String(esPro));
  } catch (e) {}
  const nuevosAjustes = cargarAjustes();
  ajustes.length = 0;
  ajustes.push(...nuevosAjustes);
}

/** Restaura únicamente el modo activo (Pro o Básico) a sus valores por defecto. */
export function restaurarAjustesPorDefectoActual() {
  const esPro = esModoProActivo();
  const nuevosAjustes = esPro ? ajustesPorDefectoPro() : ajustesPorDefectoBasico();
  ajustes.length = 0;
  ajustes.push(...nuevosAjustes);
  guardarAjustes();
  return esPro;
}

// --- FUNCIONES DE EXPORTACIÓN E IMPORTACIÓN ---

export function exportarDatosAjustes(nombrePersonalizado) {
  const datosExportar = {
    app: "HENAR Lite",
    version: "1.0",
    configRejilla: configRejilla,
    ajustes: ajustes
  };

  const jsonStr = JSON.stringify(datosExportar, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  
  // Limpiar el nombre y asegurar que termine en .json
  let nombreFinal = nombrePersonalizado && nombrePersonalizado.trim() !== "" 
    ? nombrePersonalizado.trim() 
    : `henar-config-${new Date().toISOString().slice(0, 10)}`;
  
  if (!nombreFinal.toLowerCase().endsWith(".json")) {
    nombreFinal += ".json";
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = nombreFinal;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function importarDatosAjustes(archivo, callbackExito) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const contenido = JSON.parse(e.target.result);
      
      // Validación básica de estructura
      if (contenido && contenido.configRejilla && Array.isArray(contenido.ajustes)) {
        // Actualizar rejilla
        configRejilla.cols = contenido.configRejilla.cols;
        configRejilla.rows = contenido.configRejilla.rows;
        guardarRejilla();

        // Actualizar ajustes de pads
        ajustes.length = 0;
        ajustes.push(...contenido.ajustes);
        guardarAjustes();

        if (callbackExito) callbackExito();
        alert("¡Ajustes importados correctamente en este dispositivo!");
      } else {
        alert("El archivo seleccionado no es un formato de configuración válido para HENAR Lite.");
      }
    } catch (err) {
      alert("Hubo un error al leer o parsear el archivo.");
    }
  };
  reader.readAsText(archivo);
}

//NEW
export const NOMBRES_ESCALAS = [
  "Mayor",
  "Menor Natural",
  "Arpegio Maj7",
  "Arpegio Men7",
  "Pentatónica Mayor",
  "Pentatónica Menor"
];

// Equivalente a SCALES[6][nPADNOTE] (semitonos desde C0; base C4 = 60)
export const SCALES = [
  [0, 2, 4, 5, 7, 9, 11, 12],   // 0: Mayor (C0, D0, E0, F0, G0, A0, B0, C1)
  [0, 2, 3, 5, 7, 9, 10, 12],   // 1: Menor Natural (tal cual el código original)
  [0, 4, 7, 11, 12, 16, 19, 12],// 2: Arpegio Maj7
  [0, 3, 7, 10, 12, 15, 19, 12],// 3: Arpegio Men7
  [0, 2, 4, 7, 9, 12, 14, 12],  // 4: Pentatónica Mayor
  [3, 5, 5, 7, 10, 12, 15, 15]  // 5: Pentatónica Menor (con F0 y D#1 repetidos)
];

const CLAVE_ESCALADOR = "henar-lite-escalador-v1";
export let escaladorActivo = (() => {
  try {
    return localStorage.getItem(CLAVE_ESCALADOR) === "true";
  } catch (e) {
    return false;
  }
})();

export function setEscaladorActivo(val) {
  escaladorActivo = Boolean(val);
  try {
    localStorage.setItem(CLAVE_ESCALADOR, String(escaladorActivo));
  } catch (e) {}
  return escaladorActivo;
}

const CLAVE_ESCALA = "henar-lite-escala-v1";
export let escalaActual = (() => {
  try {
    const v = parseInt(localStorage.getItem(CLAVE_ESCALA), 10);
    return Number.isInteger(v) && v >= 0 && v < SCALES.length ? v : 0;
  } catch (e) {
    return 0;
  }
})();

export function setEscalaActual(indice) {
  const n = SCALES.length;
  escalaActual = ((indice % n) + n) % n;
  try {
    localStorage.setItem(CLAVE_ESCALA, String(escalaActual));
  } catch (e) {}
  return escalaActual;
}
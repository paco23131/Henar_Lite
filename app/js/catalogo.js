// catalogo.js
import { INSTRUMENTOS } from './config.js';

export const HUECOS_SISTEMA = [
  { clave: "voz-modo-basico.mp3", etiqueta: "Aviso: Modo Básico", tipo: "sistema" },
  { clave: "voz-modo-pro.mp3", etiqueta: "Aviso: Modo Pro", tipo: "sistema" },
  { clave: "voz-volumen.mp3", etiqueta: "Aviso: Cambio de Volumen", tipo: "sistema" },
  { clave: "voz-octava-mas.mp3", etiqueta: "Aviso: Subir Octava", tipo: "sistema" },
  { clave: "voz-octava-menos.mp3", etiqueta: "Aviso: Bajar Octava", tipo: "sistema" },
  { clave: "voz-tonalidad.mp3", etiqueta: "Aviso: Cambio de Tonalidad", tipo: "sistema" },
  { clave: "voz-escala.mp3", etiqueta: "Aviso: Cambio de Escala", tipo: "sistema" },
  { clave: "voz-sustain-on.mp3", etiqueta: "Aviso: Sustain Activado", tipo: "sistema" },
  { clave: "voz-sustain-off.mp3", etiqueta: "Aviso: Sustain Desactivado", tipo: "sistema" },
  { clave: "voz-activada.mp3", etiqueta: "Aviso: Voz Activada", tipo: "sistema" },
  { clave: "voz-desactivada.mp3", etiqueta: "Aviso: Voz Desactivada", tipo: "sistema" }
];

const NOMBRES_NOTA = ["C", "Cs", "D", "Ds", "E", "F", "Fs", "G", "Gs", "A", "As", "B"];

export function midiANombreArchivo(midi) {
  const nombre = NOMBRES_NOTA[midi % 12];
  const octava = Math.floor(midi / 12) - 1;
  return `${nombre}${octava}.mp3`;
}

export function obtenerCatalogoCompleto(instrumentosPersonalizados = []) {
  const catalogo = [...HUECOS_SISTEMA];
  const listaInst = [...INSTRUMENTOS, ...(instrumentosPersonalizados || [])];

  const vistos = new Set();
  listaInst.forEach((inst) => {
    if (!inst || !inst.id || vistos.has(inst.id)) return;
    vistos.add(inst.id);

    // Locución del instrumento
    catalogo.push({
      clave: `voz-${inst.id}.mp3`.toLowerCase(),
      etiqueta: `Voz: Instrumento ${inst.nombre || inst.id}`,
      tipo: "instrumento_voz",
      instrumentoId: inst.id
    });

    // Archivo SoundFont si aplica
    if (inst.archivo && (inst.archivo.endsWith(".sf2") || inst.archivo.endsWith(".sf3"))) {
      catalogo.push({
        clave: `instrumentos/${inst.archivo}`.toLowerCase(),
        etiqueta: `SoundFont: ${inst.nombre || inst.id} (${inst.archivo})`,
        tipo: "soundfont",
        instrumentoId: inst.id
      });
    }

    // Casillas para notas MP3 (C3 a B5: MIDI 48 a 83)
    for (let midi = 48; midi <= 83; midi++) {
      const nombreNotaArchivo = midiANombreArchivo(midi);
      catalogo.push({
        clave: `${inst.id}/${nombreNotaArchivo}`.toLowerCase(),
        etiqueta: `${inst.nombre || inst.id} - Nota ${nombreNotaArchivo}`,
        tipo: "nota_mp3",
        instrumentoId: inst.id,
        midi: midi
      });
    }
  });

  return catalogo;
}

export function normalizarNombreArchivo(nombre) {
  return nombre.toLowerCase().trim().replace(/#/g, "s");
}

export function emparejarArchivoConHueco(nombreArchivo, catalogo) {
  const normalizado = normalizarNombreArchivo(nombreArchivo);
  return catalogo.find((h) => {
    const claveNorm = normalizarNombreArchivo(h.clave);
    return claveNorm === normalizado || normalizado.endsWith("/" + claveNorm) || claveNorm.endsWith("/" + normalizado);
  }) || null;
}
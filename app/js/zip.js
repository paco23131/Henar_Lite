// zip.js - Empaquetador y lector ZIP en JavaScript puro sin compresión (Store)
// Los MP3, SF2 y SF3 ya están comprimidos, por lo que el modo Store (tipo 0) es ultrarrápido y estándar

// CRC32 tabla y cálculo
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function calcularCRC32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Crea un Blob ZIP a partir de una lista de entradas: [{ nombre: "voces/modo.mp3", datos: Uint8Array|ArrayBuffer|string }]
export function crearArchivoZip(entradas) {
  const archivos = [];
  const encoder = new TextEncoder();

  for (const entrada of entradas) {
    let bytes;
    if (typeof entrada.datos === "string") {
      bytes = encoder.encode(entrada.datos);
    } else if (entrada.datos instanceof ArrayBuffer) {
      bytes = new Uint8Array(entrada.datos);
    } else if (entrada.datos instanceof Uint8Array) {
      bytes = entrada.datos;
    } else {
      bytes = new Uint8Array(0);
    }

    const nombreBytes = encoder.encode(entrada.nombre.replace(/\\/g, "/"));
    const crc = calcularCRC32(bytes);
    archivos.push({
      nombreBytes,
      bytes,
      crc,
      tamano: bytes.length
    });
  }

  const partes = [];
  const cabecerasCentrales = [];
  let desplazamiento = 0;

  const fecha = new Date();
  const dosTime = ((fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate()) & 0xFFFF;

  // Local File Headers y datos
  for (const arch of archivos) {
    const localHeader = new Uint8Array(30 + arch.nombreBytes.length);
    const view = new DataView(localHeader.buffer);

    view.setUint32(0, 0x04034B50, true); // Local file header signature
    view.setUint16(4, 20, true);        // Version needed (2.0)
    view.setUint16(6, 0, true);         // Flags
    view.setUint16(8, 0, true);         // Compression: 0 (Store)
    view.setUint16(10, dosTime, true);
    view.setUint16(12, dosDate, true);
    view.setUint32(14, arch.crc, true);
    view.setUint32(18, arch.tamano, true); // Compressed size
    view.setUint32(22, arch.tamano, true); // Uncompressed size
    view.setUint16(26, arch.nombreBytes.length, true);
    view.setUint16(28, 0, true);        // Extra field length
    localHeader.set(arch.nombreBytes, 30);

    partes.push(localHeader);
    partes.push(arch.bytes);

    // Guardar para el directorio central
    const centralHeader = new Uint8Array(46 + arch.nombreBytes.length);
    const cView = new DataView(centralHeader.buffer);
    cView.setUint32(0, 0x02014B50, true); // Central directory header signature
    cView.setUint16(4, 20, true);         // Version made by
    cView.setUint16(6, 20, true);         // Version needed
    cView.setUint16(8, 0, true);          // Flags
    cView.setUint16(10, 0, true);         // Compression: 0
    cView.setUint16(12, dosTime, true);
    cView.setUint16(14, dosDate, true);
    cView.setUint32(16, arch.crc, true);
    cView.setUint32(20, arch.tamano, true);
    cView.setUint32(24, arch.tamano, true);
    cView.setUint16(28, arch.nombreBytes.length, true);
    cView.setUint16(30, 0, true);         // Extra field length
    cView.setUint16(32, 0, true);         // Comment length
    cView.setUint16(34, 0, true);         // Disk start
    cView.setUint16(36, 0, true);         // Internal attr
    cView.setUint32(38, 0, true);         // External attr
    cView.setUint32(42, desplazamiento, true); // Offset of local header
    centralHeader.set(arch.nombreBytes, 46);

    cabecerasCentrales.push(centralHeader);

    desplazamiento += localHeader.length + arch.tamano;
  }

  const inicioDirectorioCentral = desplazamiento;
  let tamanoDirectorioCentral = 0;
  for (const ch of cabecerasCentrales) {
    partes.push(ch);
    tamanoDirectorioCentral += ch.length;
  }

  // End of Central Directory Record (EOCD)
  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  eView.setUint32(0, 0x06054B50, true); // EOCD signature
  eView.setUint16(4, 0, true);          // Disk number
  eView.setUint16(6, 0, true);          // Central dir disk
  eView.setUint16(8, archivos.length, true);  // Entries this disk
  eView.setUint16(10, archivos.length, true); // Total entries
  eView.setUint32(12, tamanoDirectorioCentral, true);
  eView.setUint32(16, inicioDirectorioCentral, true);
  eView.setUint16(20, 0, true);         // Comment length
  partes.push(eocd);

  return new Blob(partes, { type: "application/zip" });
}

// Lee un ArrayBuffer de un archivo ZIP y devuelve un array con [{ nombre, buffer }]
export async function leerArchivoZip(zipArrayBuffer) {
  const bytes = new Uint8Array(zipArrayBuffer);
  const view = new DataView(zipArrayBuffer);
  const decoder = new TextDecoder();
  const resultados = [];

  // Buscar el registro EOCD desde el final
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054B50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error("Formato de archivo ZIP no válido o corrupto.");
  }

  const totalArchivos = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < totalArchivos; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014B50) {
      break;
    }

    const compresion = view.getUint16(cdOffset + 10, true);
    const tamano = view.getUint32(cdOffset + 24, true);
    const lenNombre = view.getUint16(cdOffset + 28, true);
    const lenExtra = view.getUint16(cdOffset + 30, true);
    const lenComentario = view.getUint16(cdOffset + 32, true);
    const localOffset = view.getUint32(cdOffset + 42, true);

    const nombre = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + lenNombre));

    // Desplazamiento de los datos del fichero dentro del local header
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const localNombreLen = view.getUint16(localOffset + 26, true);
    const dataOffset = localOffset + 30 + localNombreLen + localExtraLen;

    if (compresion === 0) {
      // Store sin compresión
      const contenidoBuffer = zipArrayBuffer.slice(dataOffset, dataOffset + tamano);
      resultados.push({
        nombre: nombre,
        buffer: contenidoBuffer
      });
    } else {
      console.warn(`Archivo ${nombre} usa compresión no Store (${compresion}).`);
    }

    cdOffset += 46 + lenNombre + lenExtra + lenComentario;
  }

  return resultados;
}

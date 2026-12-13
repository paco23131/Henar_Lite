// storage.js - Almacenamiento de audios y SoundFonts en IndexedDB
// Permite guardar archivos grandes (MP3, SF2, SF3) de forma persistente y local

const DB_NOMBRE = "henar_sonidos_db";
const DB_VERSION = 1;
const STORE_AUDIOS = "archivos_audio";

let dbInstancia = null;

export async function abrirDB() {
  if (dbInstancia) return dbInstancia;

  if (navigator.storage && navigator.storage.persist) {
    try {
      await navigator.storage.persist();
    } catch (_) {}
  }

  return new Promise((resolve, reject) => {
    const peticion = indexedDB.open(DB_NOMBRE, DB_VERSION);

    peticion.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_AUDIOS)) {
        db.createObjectStore(STORE_AUDIOS, { keyPath: "clave" });
      }
    };

    peticion.onsuccess = (e) => {
      dbInstancia = e.target.result;
      resolve(dbInstancia);
    };

    peticion.onerror = (e) => {
      console.error("Error al abrir IndexedDB:", e);
      reject(e.target.error);
    };
  });
}

// Guarda un archivo de audio como ArrayBuffer o Blob
export async function guardarArchivoAudio(clave, datosBlobOBuffer, tipoMime = "") {
  // Convertir a ArrayBuffer ANTES de abrir la transacción para evitar TransactionInactiveError
  let buffer;
  if (datosBlobOBuffer instanceof Blob) {
    tipoMime = tipoMime || datosBlobOBuffer.type;
    buffer = await datosBlobOBuffer.arrayBuffer();
  } else {
    buffer = datosBlobOBuffer;
  }

  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIOS, "readwrite");
    const store = tx.objectStore(STORE_AUDIOS);

    const registro = {
      clave: clave.toLowerCase(),
      tipoMime: tipoMime || (clave.endsWith(".sf2") || clave.endsWith(".sf3") ? "application/octet-stream" : "audio/mpeg"),
      tamano: buffer.byteLength,
      fecha: Date.now(),
      buffer: buffer
    };

    const putPeticion = store.put(registro);
    putPeticion.onsuccess = () => resolve(registro);
    putPeticion.onerror = (e) => reject(e.target.error);
  });
}

// Obtiene un archivo de audio por su clave
export async function obtenerArchivoAudio(clave) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIOS, "readonly");
    const store = tx.objectStore(STORE_AUDIOS);
    const getPeticion = store.get(clave.toLowerCase());

    getPeticion.onsuccess = () => {
      resolve(getPeticion.result || null);
    };
    getPeticion.onerror = (e) => reject(e.target.error);
  });
}

// Lista todas las claves registradas en IndexedDB
export async function listarClavesAudios() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIOS, "readonly");
    const store = tx.objectStore(STORE_AUDIOS);
    const peticion = store.getAllKeys();

    peticion.onsuccess = () => resolve(peticion.result || []);
    peticion.onerror = (e) => reject(e.target.error);
  });
}

// Elimina un archivo por clave
export async function eliminarArchivoAudio(clave) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIOS, "readwrite");
    const store = tx.objectStore(STORE_AUDIOS);
    const delPeticion = store.delete(clave.toLowerCase());

    delPeticion.onsuccess = () => resolve(true);
    delPeticion.onerror = (e) => reject(e.target.error);
  });
}

// Elimina todos los audios
export async function limpiarTodosLosAudios() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIOS, "readwrite");
    const store = tx.objectStore(STORE_AUDIOS);
    const clearPeticion = store.clear();

    clearPeticion.onsuccess = () => resolve(true);
    clearPeticion.onerror = (e) => reject(e.target.error);
  });
}

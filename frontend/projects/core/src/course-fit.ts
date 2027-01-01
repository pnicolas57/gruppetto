/**
 * Lecture des fichiers FIT (Garmin, Wahoo, Komoot, fichier d'origine d'une sortie Strava…) pour l'import
 * de circuits. Lecteur écrit pour Gruppetto, sans bibliothèque extérieure : seuls les messages utiles sont
 * décodés (« record » pour le tracé, « course » pour le nom). Sans DOM, pour être testé avec Vitest.
 */
import type { ParsedTrack, TrackPoint } from './course-import';

/** Erreur de lecture d'un fichier FIT : fichier abîmé ou tronqué. */
export class FitError extends Error {}

/** Vrai si les octets commencent par un en-tête FIT (« .FIT » aux octets 8 à 11). */
export function isFitFile(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    (bytes[0] === 12 || bytes[0] === 14) &&
    bytes[8] === 0x2e &&
    bytes[9] === 0x46 &&
    bytes[10] === 0x49 &&
    bytes[11] === 0x54
  );
}

// Numéros de messages et de champs du profil FIT utilisés ici.
const MSG_RECORD = 20;
const MSG_COURSE = 31;
const F_LAT = 0;
const F_LON = 1;
const F_ALTITUDE = 2;
const F_ENHANCED_ALTITUDE = 78;
const F_COURSE_NAME = 5;

interface FieldDef {
  num: number;
  size: number;
  type: number;
}

interface MessageDef {
  global: number;
  littleEndian: boolean;
  fields: FieldDef[];
  /** Taille totale des champs développeur, ignorés. */
  devSize: number;
}

const SEMICIRCLE = 180 / 2 ** 31;

/**
 * Lit un fichier FIT et en extrait le tracé (points GPS et altitude) et le nom du parcours s'il y en a un.
 * Les points sans position sont ignorés ; l'altitude manque (null) quand le fichier n'en donne pas.
 */
export function parseFitFile(bytes: Uint8Array): ParsedTrack {
  if (!isFitFile(bytes)) throw new FitError('en-tête FIT absent');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0];
  const dataSize = view.getUint32(4, true);
  const end = Math.min(bytes.length, headerSize + dataSize);
  const defs = new Map<number, MessageDef>();
  const points: TrackPoint[] = [];
  let name: string | null = null;
  let pos = headerSize;

  const need = (n: number) => {
    if (pos + n > end) throw new FitError('fichier FIT tronqué');
  };

  while (pos < end) {
    const header = bytes[pos++];
    let local: number;
    if (header & 0x80) {
      // En-tête à horodatage compressé : toujours un message de données.
      local = (header >> 5) & 0x03;
    } else {
      local = header & 0x0f;
      if (header & 0x40) {
        need(5);
        const littleEndian = bytes[pos + 1] === 0;
        const global = view.getUint16(pos + 2, littleEndian);
        const count = bytes[pos + 4];
        pos += 5;
        need(count * 3);
        const fields: FieldDef[] = [];
        for (let i = 0; i < count; i++, pos += 3) fields.push({ num: bytes[pos], size: bytes[pos + 1], type: bytes[pos + 2] & 0x1f });
        let devSize = 0;
        if (header & 0x20) {
          need(1);
          const devCount = bytes[pos++];
          need(devCount * 3);
          for (let i = 0; i < devCount; i++, pos += 3) devSize += bytes[pos + 1];
        }
        defs.set(local, { global, littleEndian, fields, devSize });
        continue;
      }
    }
    const def = defs.get(local);
    if (!def) throw new FitError(`message sans définition (type local ${local})`);
    const size = def.fields.reduce((s, f) => s + f.size, 0) + def.devSize;
    need(size);
    if (def.global === MSG_RECORD) {
      let lat: number | null = null;
      let lon: number | null = null;
      let alt: number | null = null;
      let enhanced: number | null = null;
      let p = pos;
      for (const f of def.fields) {
        if (f.num === F_LAT) lat = readSint32(view, p, f, def.littleEndian);
        else if (f.num === F_LON) lon = readSint32(view, p, f, def.littleEndian);
        else if (f.num === F_ALTITUDE) alt = readUint(view, p, f, def.littleEndian);
        else if (f.num === F_ENHANCED_ALTITUDE) enhanced = readUint(view, p, f, def.littleEndian);
        p += f.size;
      }
      if (lat !== null && lon !== null) {
        const raw = enhanced ?? alt;
        points.push({ lat: lat * SEMICIRCLE, lon: lon * SEMICIRCLE, ele: raw === null ? null : raw / 5 - 500 });
      }
    } else if (def.global === MSG_COURSE && name === null) {
      let p = pos;
      for (const f of def.fields) {
        if (f.num === F_COURSE_NAME && f.type === 7) name = readString(bytes, p, f.size);
        p += f.size;
      }
    }
    pos += size;
  }
  return { format: 'fit', name, points };
}

/** Entier signé 32 bits (positions en semicercles) ; null si absent ou invalide (0x7FFFFFFF). */
function readSint32(view: DataView, p: number, f: FieldDef, le: boolean): number | null {
  if (f.type !== 5 || f.size !== 4) return null;
  const v = view.getInt32(p, le);
  return v === 0x7fffffff ? null : v;
}

/** Entier non signé 16 ou 32 bits (altitudes) ; null si absent ou invalide (tous les bits à 1). */
function readUint(view: DataView, p: number, f: FieldDef, le: boolean): number | null {
  if ((f.type === 4 || f.type === 11) && f.size === 2) {
    const v = view.getUint16(p, le);
    return v === 0xffff ? null : v;
  }
  if ((f.type === 6 || f.type === 12) && f.size === 4) {
    const v = view.getUint32(p, le);
    return v === 0xffffffff ? null : v;
  }
  return null;
}

/** Chaîne UTF-8 terminée par un octet nul. */
function readString(bytes: Uint8Array, p: number, size: number): string | null {
  let n = 0;
  while (n < size && bytes[p + n] !== 0) n++;
  const s = new TextDecoder('utf-8').decode(bytes.subarray(p, p + n)).trim();
  return s || null;
}

/**
 * Import de circuits depuis un fichier extérieur (GPX, TCX ou FIT) : lecture du tracé, distances, altitude
 * lissée, puis profil au même format que les autres circuits. Sans DOM, pour être testé avec Vitest.
 */
import { FitError, isFitFile, parseFitFile } from './course-fit';
import { Course, ProfilePoint } from './courses';
import { tr } from './i18n';

export type TrackFormat = 'gpx' | 'tcx' | 'fit';

export interface TrackPoint {
  lat: number;
  lon: number;
  ele: number | null;
}

export interface ParsedTrack {
  format: TrackFormat;
  name: string | null;
  points: TrackPoint[];
}

/** Circuit perso, enregistré sur l'appareil (format interne versionné). */
export interface CustomCourseDoc {
  format: 1;
  id: string;
  name: string;
  /** Fichier d'origine, pour mémoire. */
  source: { fileName: string; format: TrackFormat };
  importedAt: string;
  /** Profil échantillonné tous les 50 m (distance en m, altitude en m). */
  points: ProfilePoint[];
}

export type ImportError =
  | 'format-inconnu'
  | 'fit-abime'
  | 'sans-gps'
  | 'aucun-point'
  | 'sans-altitude'
  | 'trop-court'
  | 'trop-long';

export const IMPORT_ERROR_MESSAGES: Record<ImportError, string> = {
  'format-inconnu':
    "Ce fichier n'est ni un GPX, ni un TCX, ni un FIT. Exporte ton parcours au format GPX depuis ton appli ou ton site.",
  'fit-abime': 'Ce fichier FIT est abîmé ou incomplet. Exporte-le à nouveau depuis ton appli ou ton compteur.',
  'sans-gps':
    "Ce fichier FIT ne contient aucune position GPS : c'est sans doute une sortie sur home trainer. Prends plutôt le parcours ou une sortie en extérieur.",
  'aucun-point': "Ce fichier ne contient aucun tracé. Vérifie qu'il s'agit bien d'un parcours (trace ou itinéraire).",
  'sans-altitude':
    "Ce tracé n'a pas d'altitude, impossible d'en calculer les pentes. Exporte-le depuis une appli qui ajoute l'altitude (Komoot, Strava, Garmin Connect…).",
  'trop-court': 'Ce tracé fait moins de 500 m : trop court pour un circuit.',
  'trop-long': 'Ce tracé dépasse 400 km : découpe-le en plusieurs étapes.',
};

export const IMPORT_LIMITS = { minLengthM: 500, maxLengthM: 400_000, step: 50 };

export class CourseImportError extends Error {
  constructor(readonly code: ImportError) {
    super(IMPORT_ERROR_MESSAGES[code]);
  }
}

// --- Lecture des fichiers ---

const num = (v: string | undefined | null): number | null => {
  if (v === undefined || v === null) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : null;
};

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

/** Contenu du premier élément `tag` (sans espace de noms) dans `xml`. */
function firstTag(xml: string, tag: string): string | null {
  const m = new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, 'i').exec(xml);
  return m ? m[1] : null;
}

function attr(tagText: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tagText);
  return m ? m[1] : null;
}

function parseGpx(xml: string): ParsedTrack {
  // Traces (trkpt) en priorité, sinon itinéraire (rtept).
  const pick = (tag: string) => {
    const pts: TrackPoint[] = [];
    const re = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml))) {
      const lat = num(attr(m[1], 'lat'));
      const lon = num(attr(m[1], 'lon'));
      if (lat === null || lon === null) continue;
      pts.push({ lat, lon, ele: m[2] ? num(firstTag(m[2], 'ele')) : null });
    }
    return pts;
  };
  let points = pick('trkpt');
  if (!points.length) points = pick('rtept');
  const trk = firstTag(xml, 'trk') ?? firstTag(xml, 'rte') ?? '';
  const name = firstTag(trk, 'name') ?? firstTag(firstTag(xml, 'metadata') ?? '', 'name');
  return { format: 'gpx', name: name ? decode(name) || null : null, points };
}

function parseTcx(xml: string): ParsedTrack {
  const points: TrackPoint[] = [];
  const re = /<(?:\w+:)?Trackpoint\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Trackpoint>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const pos = firstTag(m[1], 'Position');
    if (!pos) continue;
    const lat = num(firstTag(pos, 'LatitudeDegrees'));
    const lon = num(firstTag(pos, 'LongitudeDegrees'));
    if (lat === null || lon === null) continue;
    points.push({ lat, lon, ele: num(firstTag(m[1], 'AltitudeMeters')) });
  }
  const course = firstTag(xml, 'Course');
  const name = course ? firstTag(course, 'Name') : null;
  return { format: 'tcx', name: name ? decode(name) || null : null, points };
}

/** Lit un fichier GPX ou TCX (détecté par son contenu, pas par son extension). */
export function parseTrackFile(text: string): ParsedTrack {
  const head = text.slice(0, 4000);
  if (/<(?:\w+:)?gpx\b/i.test(head)) return parseGpx(text);
  if (/<(?:\w+:)?TrainingCenterDatabase\b/i.test(head)) return parseTcx(text);
  throw new CourseImportError('format-inconnu');
}

// --- Construction du profil ---

const R = 6371000;

/** Distance (m) entre deux points GPS (formule de haversine). */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function median(values: number[]): number {
  const s = [...values].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

/**
 * Profil tous les 50 m à partir des points GPS. L'altitude d'un GPS est bruitée (quelques mètres d'un
 * point à l'autre), ce qui donnerait des pentes absurdes : on la rééchantillonne, on retire les pics
 * isolés (médiane) puis on lisse sur ~250 m.
 */
export function buildProfile(points: TrackPoint[]): ProfilePoint[] {
  if (points.length < 2) throw new CourseImportError('aucun-point');
  const withEle = points.filter((p) => p.ele !== null).length;
  if (withEle < points.length * 0.5) throw new CourseImportError('sans-altitude');

  // Distances cumulées ; altitude manquante complétée par la dernière connue.
  const dist: number[] = [0];
  const ele: number[] = [];
  let last = points.find((p) => p.ele !== null)!.ele!;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) dist.push(dist[i - 1] + haversine(points[i - 1], points[i]));
    if (points[i].ele !== null) last = points[i].ele!;
    ele.push(last);
  }
  const total = dist[dist.length - 1];
  if (total < IMPORT_LIMITS.minLengthM) throw new CourseImportError('trop-court');
  if (total > IMPORT_LIMITS.maxLengthM) throw new CourseImportError('trop-long');

  // Rééchantillonnage tous les 50 m (interpolation linéaire).
  const step = IMPORT_LIMITS.step;
  const n = Math.max(2, Math.round(total / step) + 1);
  const raw: number[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const d = Math.min(total, (k * total) / (n - 1));
    while (j < dist.length - 2 && dist[j + 1] < d) j++;
    const span = dist[j + 1] - dist[j];
    const t = span > 0 ? (d - dist[j]) / span : 0;
    raw.push(ele[j] + (ele[j + 1] - ele[j]) * Math.max(0, Math.min(1, t)));
  }

  // Pics isolés retirés (médiane sur 5), puis moyenne glissante sur 5 pas (250 m).
  const med = raw.map((_, i) => median(raw.slice(Math.max(0, i - 2), Math.min(raw.length, i + 3))));
  const smooth = med.map((_, i) => {
    const w = med.slice(Math.max(0, i - 2), Math.min(med.length, i + 3));
    return w.reduce((a, b) => a + b, 0) / w.length;
  });

  const spacing = total / (n - 1);
  return smooth.map((e, k) => ({ d: Math.round(k * spacing), ele: Math.round(e * 10) / 10 }));
}

/** Nom proposé : celui du parcours dans le fichier (GPX, TCX, FIT), sinon le nom du fichier sans extension. */
export function suggestName(track: ParsedTrack, fileName: string): string {
  const fromFile = fileName.replace(/(\.fit)?\.gz$/i, '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const name = (track.name ?? fromFile) || 'Mon circuit';
  return name.slice(0, 60);
}

/** Lit un fichier de circuit quel que soit son format : FIT (binaire), sinon GPX ou TCX (texte UTF-8). */
export function parseTrackData(data: string | Uint8Array): ParsedTrack {
  if (typeof data === 'string') return parseTrackFile(data);
  if (isFitFile(data)) {
    try {
      return parseFitFile(data);
    } catch (e) {
      if (e instanceof FitError) throw new CourseImportError('fit-abime');
      throw e;
    }
  }
  return parseTrackFile(new TextDecoder('utf-8').decode(data));
}

export function importCourseFile(data: string | Uint8Array, fileName: string, id: string, now = new Date()): CustomCourseDoc {
  const track = parseTrackData(data);
  if (!track.points.length) throw new CourseImportError(track.format === 'fit' ? 'sans-gps' : 'aucun-point');
  return {
    format: 1,
    id,
    name: suggestName(track, fileName),
    source: { fileName, format: track.format },
    importedAt: now.toISOString(),
    points: buildProfile(track.points),
  };
}

/** Le même circuit parcouru dans l'autre sens. */
export function reverseCourse(doc: CustomCourseDoc): CustomCourseDoc {
  const len = doc.points[doc.points.length - 1]?.d ?? 0;
  return { ...doc, points: [...doc.points].reverse().map((p) => ({ d: len - p.d, ele: p.ele })) };
}

export function validateCustomCourse(doc: CustomCourseDoc): string[] {
  const errors: string[] = [];
  if (!doc.name.trim()) errors.push(tr('Donne un nom au circuit.'));
  if (doc.name.length > 60) errors.push(tr('Le nom ne doit pas dépasser 60 caractères.'));
  if (doc.points.length < 2) errors.push(tr('Le profil est vide.'));
  return errors;
}

export function customToCourse(doc: CustomCourseDoc): Course {
  return {
    id: doc.id,
    name: doc.name,
    description: tr('Circuit importé depuis le fichier {f}.', { f: doc.source.fileName }),
    kind: 'perso',
    points: doc.points,
  };
}

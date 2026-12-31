import { Session } from './model';
import { advance, riderModel } from './physics';
import { _t, tr } from './i18n';
import { IMSO_2025_ELE_DM, IMSO_2025_LENGTH_M, IMSO_2025_STEP_M } from './courses-imso-2025';

/**
 * Circuits avec relief, joués en mode simulation : la pente est envoyée au home trainer et la vitesse
 * est calculée à partir de la puissance. Un circuit est un profil (distance, altitude) échantillonné.
 */

export type CourseKind = 'celebre' | 'chrono' | 'triathlon' | 'genere' | 'perso';
export type GeneratedType = 'plat' | 'vallonne' | 'montagne' | 'col';

export interface ProfilePoint {
  /** Distance depuis le départ (m). */
  d: number;
  /** Altitude (m). */
  ele: number;
}

export interface Course {
  /** Identifiant stable : « alpe-dhuez »… ou le code du circuit généré (« COL2-4821 »). */
  id: string;
  name: string;
  /** Montées célèbres : lieu de départ (« Bourg-d'Oisans »), pour distinguer les versants. */
  from?: string;
  description: string;
  kind: CourseKind;
  /** Profil reconstitué à partir de données publiques (pas une trace GPS). */
  reconstructed?: boolean;
  /** Contre-la-montre et triathlons célèbres : épreuve (« Tour de France 1989 ») et temps du vainqueur. */
  event?: string;
  winner?: CourseWinner;
  /** Profil tiré d'une trace GPS : origine de la trace, affichée sur la fiche. */
  source?: string;
  points: ProfilePoint[];
}

export interface CourseWinner {
  rider: string;
  timeSec: number;
  /** Temps vélo déduit du temps total moins natation, transitions et course à pied (triathlons). */
  derived?: boolean;
}

export interface CourseStats {
  distanceM: number;
  gainM: number;
  lossM: number;
  startEle: number;
  topEle: number;
  /** Pente moyenne des parties montantes (%). */
  avgClimbGrade: number;
  /** Pente maximale sur 100 m (%). */
  maxGrade: number;
}

/** Tronçon de description : longueur (m) et pente moyenne (%). */
export interface Section {
  lengthM: number;
  grade: number;
}

const STEP_M = 50;

/** Profil échantillonné tous les 50 m à partir de tronçons, avec des transitions de pente adoucies. */
export function profileFromSections(startEle: number, sections: Section[], smoothM = 150): ProfilePoint[] {
  const total = sections.reduce((a, s) => a + s.lengthM, 0);
  const n = Math.round(total / STEP_M);
  // Pente brute à chaque pas.
  const raw: number[] = [];
  let acc = 0;
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const mid = i * STEP_M + STEP_M / 2;
    while (idx < sections.length - 1 && mid > acc + sections[idx].lengthM) {
      acc += sections[idx].lengthM;
      idx++;
    }
    raw.push(sections[idx].grade);
  }
  // Lissage par moyenne glissante (pas de marche brutale de pente).
  const half = Math.max(0, Math.round(smoothM / STEP_M / 2));
  const smooth = raw.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let j = i - half; j <= i + half; j++) {
      if (j >= 0 && j < raw.length) {
        s += raw[j];
        c++;
      }
    }
    return s / c;
  });
  // Correction pour conserver le dénivelé exact des tronçons malgré le lissage.
  const rawGain = raw.reduce((a, g) => a + (g * STEP_M) / 100, 0);
  const smoothGain = smooth.reduce((a, g) => a + (g * STEP_M) / 100, 0);
  const correction = (rawGain - smoothGain) / (n * STEP_M);
  const points: ProfilePoint[] = [{ d: 0, ele: startEle }];
  let ele = startEle;
  for (let i = 0; i < n; i++) {
    ele += ((smooth[i] / 100) + correction) * STEP_M;
    points.push({ d: (i + 1) * STEP_M, ele: Math.round(ele * 10) / 10 });
  }
  return points;
}

export function courseLength(c: Course): number {
  return c.points[c.points.length - 1]?.d ?? 0;
}

/** Altitude à une distance (interpolation linéaire). */
export function elevationAt(c: Course, d: number): number {
  const pts = c.points;
  if (d <= 0) return pts[0].ele;
  if (d >= courseLength(c)) return pts[pts.length - 1].ele;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].d <= d) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  return a.ele + ((b.ele - a.ele) * (d - a.d)) / (b.d - a.d);
}

/** Pente (%) autour d'une distance, moyennée sur une fenêtre (par défaut 50 m). */
export function gradeAt(c: Course, d: number, windowM = 50): number {
  const len = courseLength(c);
  const a = Math.max(0, Math.min(len - windowM, d - windowM / 2));
  const b = Math.min(len, a + windowM);
  if (b <= a) return 0;
  return ((elevationAt(c, b) - elevationAt(c, a)) / (b - a)) * 100;
}

export function courseStats(c: Course): CourseStats {
  let gain = 0;
  let loss = 0;
  let climbDist = 0;
  let climbGain = 0;
  const pts = c.points;
  for (let i = 1; i < pts.length; i++) {
    const de = pts[i].ele - pts[i - 1].ele;
    const dd = pts[i].d - pts[i - 1].d;
    if (de > 0) {
      gain += de;
      climbGain += de;
      climbDist += dd;
    } else loss -= de;
  }
  let maxGrade = 0;
  for (let d = 0; d + 100 <= courseLength(c); d += 50) maxGrade = Math.max(maxGrade, gradeAt(c, d + 50, 100));
  return {
    distanceM: courseLength(c),
    gainM: Math.round(gain),
    lossM: Math.round(loss),
    startEle: Math.round(pts[0].ele),
    topEle: Math.round(Math.max(...pts.map((p) => p.ele))),
    avgClimbGrade: climbDist ? Math.round((climbGain / climbDist) * 1000) / 10 : 0,
    maxGrade: Math.round(maxGrade * 10) / 10,
  };
}

// --- Pente envoyée au home trainer ---

/** Limites de simulation du Wahoo Kickr Core (données du constructeur). */
export const TRAINER_MAX_GRADE = 16;
export const TRAINER_MIN_GRADE = -10;

/**
 * Pente à envoyer au trainer : pente réelle × « pentes ressenties » (50 à 100 %), bornée aux limites
 * du trainer. Les descentes ne sont pas réduites (elles allègent déjà la résistance).
 */
export function trainerGrade(realGrade: number, feltScale = 1): number {
  const scaled = realGrade > 0 ? realGrade * feltScale : realGrade;
  return Math.round(Math.max(TRAINER_MIN_GRADE, Math.min(TRAINER_MAX_GRADE, scaled)) * 10) / 10;
}

// --- Montées célèbres (profils reconstitués à partir de données publiques) ---

const km = (lengthKm: number, grade: number): Section => ({ lengthM: Math.round(lengthKm * 1000), grade });

export const FAMOUS_CLIMBS: readonly Course[] = [
  {
    id: 'alpe-dhuez',
    name: "Alpe d'Huez",
    from: "Bourg-d'Oisans",
    description:
      "Par Bourg-d'Oisans et ses 21 virages numérotés, la montée la plus célèbre du Tour de France : un départ très raide, puis une pente régulière autour de 8 %. Record : 37 min 35 s (Marco Pantani, 1997).",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(720, [
      km(0.8, 2),
      km(0.3, 12.5),
      km(1.7, 10.5),
      km(2.0, 9),
      km(2.0, 8.5),
      km(1.5, 9.5),
      km(1.5, 7),
      km(2.0, 8.5),
      km(1.5, 6.5),
      km(0.5, 3),
    ]),
  },
  {
    id: 'galibier-valloire',
    name: 'Col du Galibier',
    from: 'Valloire',
    description:
      "Par Valloire, le versant nord et ses 18 km : une première moitié irrégulière jusqu'à Plan Lachat, puis les lacets au-dessus de 2 000 m et un dernier kilomètre très raide après le tunnel, jusqu'à 2 642 m.",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(1430, [
      km(1.0, 3),
      km(2.0, 5),
      km(2.0, 6.5),
      km(2.0, 5.5),
      km(1.5, 6),
      km(1.5, 9),
      km(2.0, 8),
      km(2.0, 6.5),
      km(2.0, 7.5),
      km(1.0, 7.6),
      km(0.7, 9.5),
      km(0.3, 11.5),
    ]),
  },
  {
    id: 'galibier-lautaret',
    name: 'Col du Galibier',
    from: _t('le col du Lautaret'),
    description:
      "Par le col du Lautaret, le versant sud : plus court et régulier, autour de 6 à 7 % face aux glaciers de la Meije, avant un dernier kilomètre à plus de 10 % après le tunnel.",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(2058, [
      km(1.0, 4.6),
      km(2.0, 6.5),
      km(2.0, 6.8),
      km(2.0, 6.2),
      km(0.5, 8),
      km(0.7, 10),
      km(0.3, 12.5),
    ]),
  },
  {
    id: 'ventoux-bedoin',
    name: 'Mont Ventoux',
    from: 'Bédoin',
    description:
      "Par Bédoin, le géant de Provence : une mise en jambes facile jusqu'à Saint-Estève, puis la forêt à plus de 9 % jusqu'au Chalet Reynard, et le final dans les cailloux, exposé au vent.",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(335, [
      km(6.5, 4.4),
      km(2.0, 9.5),
      km(2.0, 9.7),
      km(2.0, 9.3),
      km(2.0, 8.8),
      km(0.8, 3),
      km(2.0, 7.5),
      km(2.0, 8.2),
      km(1.0, 8.8),
      km(1.0, 10.5),
    ]),
  },
  {
    id: 'tourmalet-luz',
    name: 'Col du Tourmalet',
    from: 'Luz-Saint-Sauveur',
    description:
      "Par Luz-Saint-Sauveur, le versant ouest : 19 km sans répit par Barèges et Super-Barèges, de plus en plus raide en approchant du plus haut col routier des Pyrénées (2 115 m).",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(711, [
      km(2.0, 4),
      km(2.0, 6.5),
      km(2.0, 8),
      km(2.0, 7),
      km(1.0, 5.3),
      km(2.0, 7),
      km(2.0, 8),
      km(2.0, 8.5),
      km(2.0, 8.8),
      km(1.0, 9.5),
      km(1.0, 10),
    ]),
  },
  {
    id: 'tourmalet-sainte-marie',
    name: 'Col du Tourmalet',
    from: 'Sainte-Marie-de-Campan',
    description:
      "Par Sainte-Marie-de-Campan, le versant est, le plus emprunté par le Tour : une mise en route douce jusqu'à Gripp, puis 8 à 9 % presque sans interruption par La Mongie jusqu'au sommet.",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(850, [
      km(1.5, 3),
      km(2.5, 5),
      km(1.0, 6.5),
      km(2.0, 8.5),
      km(2.0, 9),
      km(2.0, 8.5),
      km(1.0, 9.5),
      km(1.0, 7),
      km(1.2, 6.5),
      km(1.0, 8.5),
      km(1.0, 9),
      km(1.0, 9.2),
    ]),
  },
  {
    id: 'grand-colombier-culoz',
    name: 'Grand Colombier',
    from: 'Culoz',
    description:
      "Par Culoz, le versant du Tour dans le Jura : des lacets très raides (jusqu'à 14 %) au-dessus du Rhône, un replat à mi-montée, puis une nouvelle rampe avant le col et sa vue sur le Mont-Blanc.",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(248, [
      km(1.5, 4),
      km(2.5, 7),
      km(1.2, 9.5),
      km(0.3, 13.5),
      km(1.5, 9.7),
      km(1.0, 9.5),
      km(2.0, 3),
      km(3.0, 9),
      km(1.0, 10.5),
      km(1.5, 7),
      km(1.9, 4.2),
    ]),
  },
  {
    id: 'grand-ballon',
    name: 'Grand Ballon',
    from: 'Willer-sur-Thur',
    description:
      "Par Willer-sur-Thur, le plus haut sommet des Vosges : une montée agréable jusqu'au col Amic, puis 7 à 8 % jusqu'au sommet, souvent avec le vent de face à la fin.",
    kind: 'celebre',
    reconstructed: true,
    points: profileFromSections(368, [
      km(1.0, 3),
      km(6.0, 5.5),
      km(0.5, 2),
      km(4.0, 7),
      km(1.5, 5),
      km(3.0, 7.8),
    ]),
  },
];

// --- Contre-la-montre célèbres (profils reconstitués, temps réels des vainqueurs) ---

export const FAMOUS_CHRONOS: readonly Course[] = [
  {
    id: 'chrono-versailles-paris-1989',
    name: 'Versailles – Paris',
    event: 'Tour de France 1989',
    description:
      "Le dernier chrono du Tour 1989, du château de Versailles aux Champs-Élysées par Chaville, Sèvres et les quais de Seine : Greg LeMond y reprend 58 secondes à Laurent Fignon et gagne le Tour pour 8 secondes, le plus petit écart de l'histoire.",
    kind: 'chrono',
    reconstructed: true,
    winner: { rider: 'Greg LeMond', timeSec: 26 * 60 + 57 },
    points: profileFromSections(135, [
      km(1.5, 0.2),
      km(2.0, 0.8),
      km(3.0, -1.5),
      km(2.5, -2.8),
      km(11.0, 0.1),
      km(2.5, 0),
      km(2.0, 0.8),
    ]),
  },
  {
    id: 'chrono-jo-paris-2024',
    name: _t('Chrono des JO de Paris'),
    event: 'Jeux olympiques 2024',
    description:
      "Le contre-la-montre olympique de 2024, sous la pluie, des Invalides au bois de Vincennes et retour au pont Alexandre-III : un parcours presque plat, avec quelques faux plats, gagné par Remco Evenepoel devant Filippo Ganna.",
    kind: 'chrono',
    reconstructed: true,
    winner: { rider: 'Remco Evenepoel', timeSec: 36 * 60 + 12 },
    points: profileFromSections(32, [
      km(3.8, 0.1),
      km(0.4, 2),
      km(0.4, -1.5),
      km(3.0, 0.3),
      km(0.5, 2),
      km(2.0, 0.4),
      km(0.5, -1.6),
      km(3.0, 0.2),
      km(0.4, 2.2),
      km(3.0, 0.4),
      km(0.4, -2),
      km(3.0, -0.3),
      km(0.5, 1.8),
      km(3.0, -0.4),
      km(0.4, -2),
      km(3.0, -0.3),
      km(0.3, 1.5),
      km(3.3, -0.2),
      km(1.5, -0.8),
    ]),
  },
  {
    id: 'chrono-utrecht-2015',
    name: 'Utrecht',
    event: 'Tour de France 2015',
    description:
      "Le chrono d'ouverture du Tour 2015 dans les rues d'Utrecht, tout plat avec ses virages et ses ponts sur les canaux : Rohan Dennis y établit le record de vitesse du Tour (55,4 km/h).",
    kind: 'chrono',
    reconstructed: true,
    winner: { rider: 'Rohan Dennis', timeSec: 14 * 60 + 56 },
    points: profileFromSections(5, [
      km(2.0, 0),
      km(0.2, 1.5),
      km(0.2, -1.5),
      km(3.0, 0),
      km(0.2, 1.5),
      km(0.2, -1.5),
      km(3.5, 0),
      km(0.2, 1.5),
      km(0.2, -1.5),
      km(4.1, 0),
    ]),
  },
  {
    id: 'chrono-planche-2020',
    name: 'Lure – La Planche des Belles Filles',
    event: 'Tour de France 2020',
    description:
      "L'avant-dernière étape du Tour 2020 : 30 km vallonnés au pied des Vosges, puis la montée de la Planche des Belles Filles (5,9 km à 8,5 %). Tadej Pogačar y reprend près de 2 minutes à Primož Roglič et prend le maillot jaune.",
    kind: 'chrono',
    reconstructed: true,
    winner: { rider: 'Tadej Pogačar', timeSec: 55 * 60 + 55 },
    points: profileFromSections(290, [
      km(3.0, 0.2),
      km(2.0, 1.5),
      km(1.5, -1),
      km(2.0, 2.5),
      km(1.5, -2),
      km(3.0, 0.8),
      km(1.5, 3),
      km(2.0, -2.5),
      km(3.0, 1.3),
      km(2.0, 1.2),
      km(1.5, -1),
      km(3.0, 2.0),
      km(3.0, 1.8),
      km(1.3, 1.5),
      km(1.0, 7.5),
      km(1.0, 9),
      km(1.0, 8),
      km(1.0, 9),
      km(1.0, 8.5),
      km(0.6, 7),
      km(0.3, 14),
    ]),
  },
  {
    id: 'chrono-passy-combloux-2023',
    name: 'Passy – Combloux',
    event: 'Tour de France 2023',
    description:
      "Le chrono du Tour 2023 face au Mont-Blanc : la côte des Soudans, une longue partie plate par Sallanches, puis la côte de Domancy (2,5 km à 9,4 %, celle du championnat du monde 1980) et la montée finale vers Combloux. Jonas Vingegaard y écrase Tadej Pogačar.",
    kind: 'chrono',
    reconstructed: true,
    winner: { rider: 'Jonas Vingegaard', timeSec: 32 * 60 + 36 },
    points: profileFromSections(560, [
      km(2.5, 1.5),
      km(1.6, 8.5),
      km(1.0, -1),
      km(2.0, -3.5),
      km(3.7, -2.8),
      km(5.6, 0.55),
      km(0.5, 7),
      km(1.0, 10),
      km(0.5, 11.5),
      km(0.5, 9),
      km(3.5, 4.5),
    ]),
  },
  {
    id: 'chrono-monaco-nice-2024',
    name: 'Monaco – Nice',
    event: 'Tour de France 2024',
    description:
      "Le chrono final du Tour 2024, premier Tour à ne pas finir à Paris : la montée de La Turbie (8,1 km à 5,6 %), le col d'Èze, puis la longue descente jusqu'à la promenade des Anglais. Tadej Pogačar y signe sa sixième victoire d'étape.",
    kind: 'chrono',
    reconstructed: true,
    winner: { rider: 'Tadej Pogačar', timeSec: 45 * 60 + 24 },
    points: profileFromSections(10, [
      km(2.7, 0.2),
      km(2.0, 6.5),
      km(2.0, 5.5),
      km(2.0, 5),
      km(2.1, 5.5),
      km(1.0, 0.5),
      km(3.0, -3.2),
      km(1.6, 8.1),
      km(4.0, -4.5),
      km(4.0, -4),
      km(3.0, -3.5),
      km(3.3, -1.8),
      km(3.0, 0),
    ]),
  },
];

// --- Circuits générés (déterministes : un même code redonne le même circuit) ---

export const GENERATED_TYPES: readonly { type: GeneratedType; label: string; letters: string; description: string }[] = [
  { type: 'plat', label: 'Plat', letters: 'PLA', description: 'Faux plats et petites bosses, pour rouler vite.' },
  { type: 'vallonne', label: 'Vallonné', letters: 'VAL', description: 'Une succession de bosses courtes.' },
  { type: 'montagne', label: 'Montagne', letters: 'MON', description: 'Plusieurs longues montées et leurs descentes.' },
  { type: 'col', label: 'Col', letters: 'COL', description: 'Une approche, puis une grande montée jusqu’au sommet.' },
];

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface GeneratedSpec {
  type: GeneratedType;
  level: 1 | 2 | 3;
  seed: number;
}

/** Code d'un circuit généré : type, niveau et numéro (« COL2-4821 »). */
export function courseCode(spec: GeneratedSpec): string {
  const letters = GENERATED_TYPES.find((t) => t.type === spec.type)!.letters;
  return `${letters}${spec.level}-${spec.seed.toString().padStart(4, '0')}`;
}

export function parseCourseCode(code: string): GeneratedSpec | null {
  const m = /^([A-Z]{3})([1-3])-(\d{1,4})$/.exec(code.trim().toUpperCase());
  if (!m) return null;
  const t = GENERATED_TYPES.find((x) => x.letters === m[1]);
  if (!t) return null;
  return { type: t.type, level: Number(m[2]) as 1 | 2 | 3, seed: Number(m[3]) };
}

/** Nouveau numéro de circuit (0 à 9999). */
export function randomSeed(random = Math.random): number {
  return Math.floor(random() * 10000);
}

const LEVEL_LABELS = ['', _t('facile'), _t('moyen'), _t('difficile')];

export function generateCourse(spec: GeneratedSpec): Course {
  const r = rng(hash(courseCode(spec)));
  const between = (a: number, b: number) => a + (b - a) * r();
  const L = spec.level - 1;
  const sections: Section[] = [];
  const add = (lengthKm: number, grade: number) => sections.push(km(Math.max(0.2, lengthKm), Math.round(grade * 10) / 10));
  let totalKm = 0;
  const push = (lengthKm: number, grade: number) => {
    add(lengthKm, grade);
    totalKm += lengthKm;
  };

  if (spec.type === 'plat') {
    const target = [15, 25, 40][L];
    while (totalKm < target) push(between(0.6, 2.5), between(-1.5, [1.5, 2.5, 3.5][L]));
  } else if (spec.type === 'vallonne') {
    const target = [15, 25, 35][L];
    const maxG = [5, 7, 9][L];
    push(between(1, 2), between(0, 1));
    while (totalKm < target) {
      const climb = between(0.5, [1.5, 2.5, 3][L]);
      const g = between(3, maxG);
      push(climb, g);
      push(between(0.3, 1), between(1, 3)); // replat
      push(climb * between(0.8, 1.3), -between(3, maxG)); // descente
      push(between(0.5, 2), between(-1, 1));
    }
  } else if (spec.type === 'montagne') {
    const climbs = [2, 3, 4][L];
    const maxAvg = [6, 7.5, 9][L];
    push(between(2, 4), between(0, 1.5));
    for (let i = 0; i < climbs; i++) {
      const lenKm = between(3, [6, 9, 12][L]);
      const avg = between(4.5, maxAvg);
      // Montée en tronçons d'un kilomètre qui varient autour de la moyenne.
      for (let k = 0; k < Math.round(lenKm); k++) push(1, Math.max(2, avg + between(-1.5, 1.5)));
      if (i < climbs - 1) {
        push(between(0.3, 0.8), between(0, 2));
        push(lenKm * between(0.7, 1), -between(4, 7));
        push(between(1, 3), between(-0.5, 1));
      }
    }
  } else {
    const lenKm = [6, 12, 18][L];
    const avg = [5, 6.5, 8][L];
    push(between(2, 5), between(0, 1.5));
    for (let k = 0; k < lenKm; k++) push(1, Math.max(2.5, Math.min(14, avg + between(-2, 2))));
    push(0.5, between(1, 3));
  }

  const t = GENERATED_TYPES.find((x) => x.type === spec.type)!;
  const code = courseCode(spec);
  return {
    id: code,
    name: tr('{type} {level} n° {seed}', { type: tr(t.label), level: tr(LEVEL_LABELS[spec.level]), seed: spec.seed }),
    description: tr('{desc} Code {code} : le même code redonne toujours ce circuit, pour comparer tes temps.', {
      desc: tr(t.description),
      code,
    }),
    kind: 'genere',
    points: profileFromSections(Math.round(between(150, 600)), sections, 300),
  };
}

/** Profil stocké en altitudes (dm) tous les `step` m ; le dernier point est à `lengthM`. */
function profileFromElevations(csv: string, step: number, lengthM: number): ProfilePoint[] {
  const ele = csv.split(',').map((v) => Number(v) / 10);
  return ele.map((e, i) => ({ d: i === ele.length - 1 ? lengthM : i * step, ele: e }));
}

/** Triathlons célèbres : parcours vélo tirés de traces GPS officielles. */
export const FAMOUS_TRIATHLONS: readonly Course[] = [
  {
    id: 'ironman-sables-olonne-2025',
    name: "IRONMAN Les Sables-d'Olonne",
    event: 'IRONMAN 2025',
    description:
      "Le vélo du premier IRONMAN des Sables-d'Olonne (22 juin 2025) : départ du Remblai, la forêt d'Olonne et les marais, puis le bocage vendéen avec une boucle intérieure parcourue deux fois. Pas de col, mais une suite de petites bosses et de relances, souvent face au vent.",
    kind: 'triathlon',
    source: _t('Trace officielle du parcours vélo 2025, publiée par IRONMAN France'),
    winner: { rider: 'Alexandre Caille', timeSec: 4 * 3600 + 18 * 60 + 25, derived: true },
    points: profileFromElevations(IMSO_2025_ELE_DM, IMSO_2025_STEP_M, IMSO_2025_LENGTH_M),
  },
];

/** Nom complet d'un circuit : « Col du Tourmalet par Luz-Saint-Sauveur ». */
export function courseTitle(c: Course): string {
  if (c.from) return tr('{name} par {from}', { name: tr(c.name), from: tr(c.from) });
  if (c.event) return `${tr(c.name)} (${tr(c.event)})`;
  return c.name;
}

/** Circuit par identifiant : montée célèbre ou code de circuit généré. */
export function findCourse(id: string): Course | undefined {
  const famous = [...FAMOUS_CLIMBS, ...FAMOUS_CHRONOS, ...FAMOUS_TRIATHLONS].find((c) => c.id === id);
  if (famous) return famous;
  const spec = parseCourseCode(id);
  return spec ? generateCourse(spec) : undefined;
}

// --- Temps et records ---

/** Temps estimé (s) pour boucler un circuit à puissance constante (12 h au plus : un IRONMAN à faible puissance). */
export function estimateCourseTime(c: Course, watts: number, riderKg: number | null): number {
  const m = riderModel(riderKg);
  const len = courseLength(c);
  let v = 0;
  let d = 0;
  let t = 0;
  while (d < len && t < 12 * 3600) {
    const r = advance(v, watts, gradeAt(c, d), m);
    v = r.speed;
    d += r.distance;
    t++;
  }
  return t;
}

export interface CourseRecord {
  sessionId: string;
  date: string;
  timeSec: number;
  avgPower: number | null;
  feltPct: number;
}

/** Passages terminés d'un circuit, du plus rapide au plus lent (à « pentes ressenties » donné, si précisé). */
export function courseRecords(sessions: readonly Session[], courseId: string, feltPct?: number): CourseRecord[] {
  return sessions
    .filter(
      (s) =>
        s.status === 'done' &&
        s.course?.courseId === courseId &&
        s.course.completed &&
        s.course.timeSec !== null &&
        (feltPct === undefined || s.course.feltPct === feltPct),
    )
    .map((s) => ({
      sessionId: s.id,
      date: s.startedAt,
      timeSec: s.course!.timeSec!,
      avgPower: s.summary?.avgPower ?? null,
      feltPct: s.course!.feltPct,
    }))
    .sort((a, b) => a.timeSec - b.timeSec);
}

/** Circuits déjà roulés (le plus récent d'abord), pour les retrouver facilement. */
export function ridenCourseIds(sessions: readonly Session[]): string[] {
  const seen: string[] = [];
  [...sessions]
    .filter((s) => s.course)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .forEach((s) => {
      if (!seen.includes(s.course!.courseId)) seen.push(s.course!.courseId);
    });
  return seen;
}

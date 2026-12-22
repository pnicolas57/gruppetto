import { Segment, SegmentKind, Workout, WorkoutRating } from './model';
import { levelForScore } from './difficulty';

// --- Briques de construction (durées en minutes sauf mention, intensités en fraction de FTP) ---

const min = (m: number) => Math.round(m * 60);

function warmup(minutes: number, from = 0.45, to = 0.6): Segment {
  return { durationSec: min(minutes), start: from, end: to, kind: 'warmup', label: 'Échauffement' };
}

function cooldown(minutes: number, from = 0.5, to?: number): Segment {
  return { durationSec: min(minutes), start: from, end: to, kind: 'cooldown', label: 'Retour au calme' };
}

function steady(minutes: number, pct: number, label: string, cadence?: number, kind: SegmentKind = 'steady'): Segment {
  return { durationSec: min(minutes), start: pct, kind, label, cadence };
}

function work(seconds: number, pct: number, label = 'Effort', cadence?: number): Segment {
  return { durationSec: seconds, start: pct, kind: 'work', label, cadence };
}

function rest(seconds: number, pct = 0.5, label = 'Récupération'): Segment {
  return { durationSec: seconds, start: pct, kind: 'rest', label };
}

/**
 * Répète un bloc `times` fois. Les segments « work » sont numérotés (« Effort 2/5 »).
 * `restBetween` est inséré entre deux blocs (pas après le dernier).
 */
function repeat(times: number, block: Segment[], restBetween?: Segment, numbered = true): Segment[] {
  const out: Segment[] = [];
  for (let i = 1; i <= times; i++) {
    for (const s of block) {
      out.push(numbered && s.kind === 'work' ? { ...s, label: `${s.label} ${i}/${times}` } : { ...s });
    }
    if (restBetween && i < times) out.push({ ...restBetween });
  }
  return out;
}

/** Séries de blocs (« Série 2/3 · Au-dessus ») : le bloc intérieur n'est pas numéroté. */
function series(times: number, block: Segment[], restBetween: Segment): Segment[] {
  const out: Segment[] = [];
  for (let i = 1; i <= times; i++) {
    for (const s of block) out.push(s.kind === 'work' ? { ...s, label: `Série ${i}/${times} · ${s.label}` } : { ...s });
    if (i < times) out.push({ ...restBetween });
  }
  return out;
}

/** Note de référence attribuée par Claude ; le niveau découle de la note. */
const rated = (score: number): WorkoutRating => ({ score, level: levelForScore(score), source: 'claude' });

/**
 * Bibliothèque de 60 séances sur 4 niveaux (1 Facile, 2 Modéré, 3 Soutenu, 4 Difficile).
 * Les notes sont des notes de référence : l'algorithme de difficulté est calibré dessus
 * (voir difficulty.ts et le test « l'algorithme retrouve le niveau de chaque séance »).
 */
export const WORKOUTS: readonly Workout[] = [
  // ───────────── Niveau 1 : Facile ─────────────
  {
    id: 'recuperation-20',
    name: 'Récupération',
    description: '20 minutes tout en souplesse, pour faire tourner les jambes le lendemain d\'un effort.',
    type: 'recuperation',
    rating: rated(6),
    category: 'seance',
    segments: [warmup(5, 0.4, 0.5), steady(12, 0.5, 'Souplesse'), cooldown(3, 0.45)],
  },
  {
    id: 'decouverte-20',
    name: 'Découverte',
    description: 'La séance pour découvrir le mode ERG : on suit la consigne sans forcer.',
    type: 'endurance',
    rating: rated(9),
    category: 'seance',
    segments: [steady(5, 0.45, 'Mise en route'), steady(10, 0.55, 'Rythme facile'), cooldown(5, 0.45)],
  },
  {
    id: 'cadence-20',
    name: 'Cadence',
    description: 'Rythme facile avec des consignes de cadence, pour gagner en souplesse de pédalage.',
    type: 'technique',
    rating: rated(11),
    category: 'seance',
    segments: [
      steady(5, 0.45, 'Mise en route'),
      steady(3, 0.55, 'Cadence 80', 80),
      steady(4, 0.55, 'Cadence 90', 90),
      steady(3, 0.55, 'Cadence 80', 80),
      cooldown(5, 0.45),
    ],
  },
  {
    id: 'recuperation-active-30',
    name: 'Récupération active',
    description: '30 minutes très faciles pour récupérer tout en restant actif.',
    type: 'recuperation',
    rating: rated(12),
    category: 'seance',
    segments: [warmup(5, 0.4, 0.5), steady(20, 0.55, 'Récupération active'), cooldown(5, 0.5, 0.4)],
  },
  {
    id: 'agilite-30',
    name: 'Agilité',
    description: 'Alternance de cadences rapides et normales à faible intensité, pour un pédalage plus rond.',
    type: 'technique',
    rating: rated(14),
    category: 'seance',
    segments: [
      warmup(5, 0.45, 0.55),
      ...repeat(4, [steady(3, 0.55, 'Cadence rapide', 95), steady(2, 0.55, 'Cadence normale', 80)]),
      cooldown(5, 0.5, 0.45),
    ],
  },
  {
    id: 'endurance-douce-25',
    name: 'Endurance douce',
    description: '15 minutes à allure régulière, encadrées par un échauffement et un retour au calme.',
    type: 'endurance',
    rating: rated(16),
    category: 'seance',
    segments: [warmup(5, 0.45, 0.55), steady(15, 0.6, 'Endurance'), cooldown(5, 0.45)],
  },
  {
    id: 'endurance-facile-40',
    name: 'Endurance facile',
    description: '30 minutes en endurance de base : on doit pouvoir parler en pédalant.',
    type: 'endurance',
    rating: rated(21),
    category: 'seance',
    segments: [warmup(5), steady(30, 0.6, 'Endurance'), cooldown(5)],
  },
  {
    id: 'balade-45',
    name: 'Balade',
    description: '45 minutes en endurance qui monte très progressivement, idéal pour allonger la durée.',
    type: 'endurance',
    rating: rated(23),
    category: 'seance',
    segments: [
      warmup(5, 0.45, 0.55),
      { durationSec: min(35), start: 0.55, end: 0.62, kind: 'steady', label: 'Endurance progressive' },
      cooldown(5, 0.55, 0.45),
    ],
  },

  {
    id: 'decouverte-intervalles-25',
    name: 'Premiers intervalles',
    description: "Quatre petites accélérations d'une minute pour découvrir les changements de rythme en douceur.",
    type: 'tempo',
    rating: rated(17),
    category: 'seance',
    segments: [warmup(5, 0.45, 0.55), ...repeat(4, [work(60, 0.7, 'Accélération'), rest(120, 0.5)]), cooldown(8, 0.5, 0.45)],
  },
  {
    id: 'rev-outs-30',
    name: 'Moulinette',
    description: "Six passages d'une minute à cadence très élevée (110 rpm) sans forcer : pour un pédalage plus fluide.",
    type: 'technique',
    rating: rated(13),
    category: 'seance',
    segments: [
      warmup(8, 0.45, 0.55),
      ...repeat(6, [work(60, 0.55, 'Moulinette', 110), rest(120, 0.55, 'Cadence normale')]),
      cooldown(4, 0.5, 0.45),
    ],
  },
  {
    id: 'echelle-cadence-30',
    name: 'Échelle de cadence',
    description: 'La cadence monte par paliers de 85 à 105 rpm puis redescend, à intensité facile.',
    type: 'technique',
    rating: rated(15),
    category: 'seance',
    segments: [
      warmup(5, 0.45, 0.55),
      steady(5, 0.58, 'Cadence 85', 85),
      steady(5, 0.58, 'Cadence 95', 95),
      steady(4, 0.58, 'Cadence 105', 105),
      steady(5, 0.58, 'Cadence 95', 95),
      steady(3, 0.58, 'Cadence 85', 85),
      cooldown(3, 0.5, 0.45),
    ],
  },
  {
    id: 'endurance-legere-35',
    name: 'Endurance légère',
    description: "25 minutes d'endurance de base, idéale pour enchaîner les séances sans se fatiguer.",
    type: 'endurance',
    rating: rated(19),
    category: 'seance',
    segments: [warmup(5), steady(25, 0.6, 'Endurance'), cooldown(5)],
  },
  {
    id: 'activation-20',
    name: 'Activation',
    description: "Trois accélérations de 15 secondes pour réveiller les jambes la veille d'une sortie ou d'un test.",
    type: 'technique',
    rating: rated(20),
    category: 'seance',
    segments: [warmup(8, 0.45, 0.6), ...repeat(3, [work(15, 1.1, 'Accélération', 100), rest(165, 0.5)]), cooldown(3, 0.5, 0.45)],
  },
  {
    id: 'recuperation-45',
    name: 'Récupération longue',
    description: '35 minutes très faciles : une vraie séance de récupération active, à faire le lendemain des grosses séances.',
    type: 'recuperation',
    rating: rated(17),
    category: 'seance',
    segments: [warmup(5, 0.4, 0.5), steady(35, 0.52, 'Récupération active'), cooldown(5, 0.5, 0.4)],
  },

  // ───────────── Niveau 2 : Modéré ─────────────
  {
    id: 'endurance-30',
    name: 'Endurance',
    description: '20 minutes à allure régulière, la séance de base pour progresser.',
    type: 'endurance',
    rating: rated(19),
    category: 'seance',
    segments: [warmup(5, 0.45, 0.55), steady(20, 0.62, 'Endurance'), cooldown(5, 0.45)],
  },
  {
    id: 'relances-25',
    name: 'Petites relances',
    description: "Six relances d'une minute en tempo, avec deux minutes faciles entre chaque.",
    type: 'tempo',
    rating: rated(29),
    category: 'seance',
    segments: [
      warmup(5, 0.45, 0.55),
      ...repeat(6, [work(60, 0.8, 'Relance'), rest(120, 0.55)]),
      cooldown(4, 0.45),
    ],
  },
  {
    id: 'paliers-30',
    name: 'Paliers',
    description: 'Trois paliers de 4 minutes un peu plus soutenus.',
    type: 'tempo',
    rating: rated(33),
    category: 'seance',
    segments: [
      warmup(5, 0.45, 0.55),
      ...repeat(3, [work(240, 0.7, 'Palier'), rest(180, 0.55)]),
      cooldown(4, 0.45),
    ],
  },
  {
    id: 'accelerations-40',
    name: 'Accélérations',
    description: 'Huit accélérations de 30 secondes au-dessus du seuil, avec beaucoup de récupération.',
    type: 'anaerobie',
    rating: rated(36),
    category: 'seance',
    segments: [
      warmup(10),
      ...repeat(8, [work(30, 1.1, 'Accélération', 100), rest(150, 0.5)]),
      cooldown(6),
    ],
  },
  {
    id: 'pyramide-douce-40',
    name: 'Pyramide douce',
    description: 'Efforts de 2, 3, 4, 3 puis 2 minutes en tempo, avec 2 minutes de récupération.',
    type: 'pyramide',
    rating: rated(40),
    category: 'seance',
    segments: [
      warmup(8),
      work(120, 0.78, 'Pyramide 2 min'),
      rest(120, 0.55),
      work(180, 0.8, 'Pyramide 3 min'),
      rest(120, 0.55),
      work(240, 0.82, 'Pyramide 4 min'),
      rest(120, 0.55),
      work(180, 0.8, 'Pyramide 3 min'),
      rest(120, 0.55),
      work(120, 0.78, 'Pyramide 2 min'),
      cooldown(6),
    ],
  },
  {
    id: 'endurance-60',
    name: 'Endurance longue',
    description: '45 minutes en endurance : la base de toute progression en vélo.',
    type: 'endurance',
    rating: rated(42),
    category: 'seance',
    segments: [warmup(10), steady(45, 0.65, 'Endurance'), cooldown(5)],
  },
  {
    id: 'tempo-continu-45',
    name: 'Tempo continu',
    description: '25 minutes en tempo : soutenu mais confortable, on respire fort sans être essoufflé.',
    type: 'tempo',
    rating: rated(44),
    category: 'seance',
    segments: [warmup(10), steady(25, 0.78, 'Tempo'), cooldown(10, 0.55, 0.45)],
  },
  {
    id: 'endurance-relances-50',
    name: 'Endurance et relances',
    description: "35 minutes d'endurance ponctuées de six relances de 20 secondes.",
    type: 'endurance',
    rating: rated(45),
    category: 'seance',
    segments: [
      warmup(10),
      ...repeat(6, [steady(5.5, 0.65, 'Endurance'), work(20, 1.2, 'Relance', 100)]),
      cooldown(5),
    ],
  },
  {
    id: 'tempo-3x8',
    name: 'Tempo 3 × 8',
    description: 'Trois blocs de 8 minutes en tempo, séparés par 3 minutes faciles.',
    type: 'tempo',
    rating: rated(47),
    category: 'seance',
    segments: [warmup(10), ...repeat(3, [work(480, 0.8, 'Tempo')], rest(180, 0.55)), cooldown(6)],
  },

  {
    id: 'sprints-35',
    name: 'Sprints',
    description: 'Six sprints de 15 secondes à fond dans la consigne, avec 3 minutes de récupération complète.',
    type: 'anaerobie',
    rating: rated(42),
    category: 'seance',
    segments: [warmup(12), ...repeat(6, [work(15, 1.6, 'Sprint', 105), rest(165, 0.5)]), cooldown(5)],
  },

  {
    id: 'cadence-tempo-45',
    name: 'Tempo en vélocité',
    description: 'Quatre blocs de 5 minutes en tempo léger à 95 rpm : force et souplesse à la fois.',
    type: 'technique',
    rating: rated(38),
    category: 'seance',
    segments: [warmup(10), ...repeat(4, [work(300, 0.75, 'Tempo', 95), rest(180, 0.55)]), cooldown(5)],
  },
  {
    id: 'sprints-6s-40',
    name: 'Sprints éclairs',
    description:
      "Trois séries de quatre sprints de 6 secondes, d'après les travaux sur l'entraînement en sprints courts. En mode ERG, le home trainer met un instant à monter en puissance : sprinte franchement dès le début.",
    type: 'anaerobie',
    rating: rated(38),
    category: 'seance',
    segments: [
      warmup(12),
      ...series(3, repeat(4, [work(6, 2.0, 'Sprint', 110), rest(54, 0.5)], undefined, false), rest(240, 0.5)),
      cooldown(6),
    ],
  },
  {
    id: 'tempo-2x15',
    name: 'Tempo 2 × 15',
    description: 'Deux blocs de 15 minutes en tempo, séparés par 5 minutes faciles.',
    type: 'tempo',
    rating: rated(45),
    category: 'seance',
    segments: [warmup(10), ...repeat(2, [work(900, 0.8, 'Tempo')], rest(300, 0.55)), cooldown(5)],
  },
  {
    id: 'fartlek-40',
    name: 'Fartlek',
    description: 'Des efforts variés et imprévisibles, de 30 secondes à 3 minutes, comme sur une sortie vallonnée.',
    type: 'tempo',
    rating: rated(46),
    category: 'seance',
    segments: [
      warmup(8),
      work(120, 0.8, 'Bosse'),
      rest(60, 0.6),
      work(60, 0.95, 'Relance'),
      rest(120, 0.6),
      work(30, 1.2, 'Coup de pédale'),
      rest(120, 0.6),
      work(180, 0.85, 'Faux plat'),
      rest(120, 0.6),
      work(60, 1.0, 'Relance'),
      rest(120, 0.6),
      work(120, 0.85, 'Bosse'),
      rest(60, 0.6),
      work(30, 1.15, 'Coup de pédale'),
      rest(180, 0.6),
      cooldown(5),
    ],
  },
  {
    id: 'overunder-decouverte-40',
    name: 'Over-under découverte',
    description: 'Initiation aux over-under : 2 minutes en tempo haut puis 1 minute juste sous le seuil, en deux séries.',
    type: 'overunder',
    rating: rated(48),
    category: 'seance',
    segments: [
      warmup(10),
      ...series(2, repeat(3, [work(120, 0.84, 'Sous'), work(60, 0.94, 'Dessus')], undefined, false), rest(300, 0.55)),
      cooldown(5),
    ],
  },
  {
    id: 'endurance-75',
    name: 'Endurance 1 h',
    description: "Une heure en endurance : le pilier de la forme. Hydrate-toi bien et garde un pédalage régulier.",
    type: 'endurance',
    rating: rated(48),
    category: 'seance',
    segments: [warmup(10), steady(60, 0.65, 'Endurance'), cooldown(5)],
  },
  {
    id: 'endurance-90',
    name: 'Sortie longue',
    description: "1 h 15 en endurance qui progresse légèrement : la séance d'endurance la plus longue de la bibliothèque.",
    type: 'endurance',
    rating: rated(50),
    category: 'seance',
    segments: [
      warmup(10),
      { durationSec: min(75), start: 0.6, end: 0.66, kind: 'steady', label: 'Endurance longue' },
      cooldown(5),
    ],
  },

  // ───────────── Niveau 3 : Soutenu ─────────────
  {
    id: 'tempo-2x20',
    name: 'Tempo long',
    description: 'Deux fois 20 minutes en tempo haut : une séance d’endurance de force.',
    type: 'tempo',
    rating: rated(60),
    category: 'seance',
    segments: [warmup(10), ...repeat(2, [work(1200, 0.82, 'Tempo')], rest(300, 0.55)), cooldown(5)],
  },
  {
    id: 'vo2-8x1',
    name: 'Minutes VO2',
    description: "Huit efforts d'une minute au-dessus du seuil, 2 minutes de récupération entre chaque.",
    type: 'vo2max',
    rating: rated(61),
    category: 'seance',
    segments: [warmup(10), ...repeat(8, [work(60, 1.15, 'Effort'), rest(120, 0.5)]), cooldown(6)],
  },
  {
    id: 'sweetspot-3x10',
    name: 'Sweet spot 3 × 10',
    description: 'Trois blocs de 10 minutes juste sous le seuil : le meilleur rapport fatigue / progrès.',
    type: 'sweetspot',
    rating: rated(62),
    category: 'seance',
    segments: [warmup(10), ...repeat(3, [work(600, 0.9, 'Sweet spot')], rest(240, 0.55)), cooldown(6)],
  },
  {
    id: 'seuil-4x6',
    name: 'Seuil 4 × 6',
    description: 'Quatre efforts de 6 minutes à la FTP, récupération de 3 minutes.',
    type: 'seuil',
    rating: rated(63),
    category: 'seance',
    segments: [warmup(10), ...repeat(4, [work(360, 1.0, 'Seuil')], rest(180, 0.55)), cooldown(6)],
  },
  {
    id: 'sweetspot-2x15',
    name: 'Sweet spot 2 × 15',
    description: 'Deux blocs de 15 minutes en sweet spot, à tenir de façon bien régulière.',
    type: 'sweetspot',
    rating: rated(64),
    category: 'seance',
    segments: [warmup(10), ...repeat(2, [work(900, 0.88, 'Sweet spot')], rest(300, 0.55)), cooldown(5)],
  },
  {
    id: 'pyramide-seuil-50',
    name: 'Pyramide au seuil',
    description: 'Efforts de 1 à 4 minutes puis retour à 1 minute, autour de la FTP.',
    type: 'pyramide',
    rating: rated(66),
    category: 'seance',
    segments: [
      warmup(10),
      ...[1, 2, 3, 4, 3, 2, 1].flatMap((m, i, all) => [
        work(min(m), m >= 3 ? 1.0 : 1.05, `Pyramide ${m} min`),
        ...(i < all.length - 1 ? [rest(120, 0.5)] : []),
      ]),
      cooldown(8),
    ],
  },
  {
    id: 'overunder-3x9',
    name: 'Over-under 3 × 9',
    description: 'Blocs alternant 2 minutes sous le seuil et 1 minute au-dessus : apprend à gérer l’acide lactique.',
    type: 'overunder',
    rating: rated(70),
    category: 'seance',
    segments: [
      warmup(10),
      ...series(3, repeat(3, [work(120, 0.92, 'Sous le seuil'), work(60, 1.03, 'Au-dessus')], undefined, false), rest(240, 0.55)),
      cooldown(7),
    ],
  },

  {
    id: 'endurance-tempo-70',
    name: 'Endurance et tempo',
    description: "Une heure d'endurance avec trois blocs de 8 minutes en tempo glissés dedans.",
    type: 'tempo',
    rating: rated(58),
    category: 'seance',
    segments: [
      warmup(10),
      ...repeat(3, [steady(8, 0.65, 'Endurance'), work(480, 0.82, 'Tempo')]),
      steady(6, 0.65, 'Endurance'),
      cooldown(6),
    ],
  },
  {
    id: 'billat-15-15',
    name: '15/15',
    description: "Deux séries de douze fois 15 secondes au-dessus du seuil / 15 secondes faciles, d'après les intervalles courts de Véronique Billat.",
    type: 'vo2max',
    rating: rated(60),
    category: 'seance',
    segments: [
      warmup(12),
      ...series(2, repeat(12, [work(15, 1.3, 'Effort'), rest(15, 0.5)]), rest(300, 0.5)),
      cooldown(8),
    ],
  },
  {
    id: 'tempo-1x45',
    name: 'Tempo 45 minutes',
    description: '45 minutes de tempo continu : une séance de concentration et de régularité.',
    type: 'tempo',
    rating: rated(62),
    category: 'seance',
    segments: [warmup(10), steady(45, 0.8, 'Tempo'), cooldown(5)],
  },
  {
    id: 'quarante-vingt-doux',
    name: '40/20 initiation',
    description: 'Deux séries de huit fois 40 secondes / 20 secondes, à une intensité accessible pour découvrir les micro-intervalles.',
    type: 'vo2max',
    rating: rated(63),
    category: 'seance',
    segments: [
      warmup(12),
      ...series(2, repeat(8, [work(40, 1.1, 'Effort'), rest(20, 0.5)]), rest(300, 0.5)),
      cooldown(8),
    ],
  },
  {
    id: 'seuil-progressif-3x8',
    name: 'Seuil progressif',
    description: "Trois efforts de 8 minutes dont l'intensité monte de 95 à 105 % de la FTP.",
    type: 'seuil',
    rating: rated(67),
    category: 'seance',
    segments: [
      warmup(10),
      ...repeat(3, [{ durationSec: min(8), start: 0.95, end: 1.05, kind: 'work' as const, label: 'Seuil progressif' }], rest(240, 0.55)),
      cooldown(6),
    ],
  },
  {
    id: 'pyramide-vo2-45',
    name: 'Pyramide VO2',
    description: "Efforts de 1, 2, 3, 2 puis 1 minute au-dessus du seuil, avec autant de récupération.",
    type: 'pyramide',
    rating: rated(68),
    category: 'seance',
    segments: [
      warmup(12),
      ...[1, 2, 3, 2, 1].flatMap((m, i, all) => [
        work(min(m), m === 3 ? 1.1 : 1.15, `Pyramide ${m} min`),
        ...(i < all.length - 1 ? [rest(min(m), 0.5)] : []),
      ]),
      cooldown(10),
    ],
  },
  {
    id: 'sweetspot-2x20',
    name: 'Sweet spot 2 × 20',
    description: 'Deux fois 20 minutes en sweet spot : la séance phare pour faire progresser la FTP.',
    type: 'sweetspot',
    rating: rated(70),
    category: 'seance',
    segments: [warmup(10), ...repeat(2, [work(1200, 0.89, 'Sweet spot')], rest(300, 0.55)), cooldown(5)],
  },
  // ───────────── Niveau 4 : Difficile ─────────────
  {
    id: 'vo2-4x5',
    name: 'VO2 4 × 5',
    description: 'Quatre efforts de 5 minutes juste au-dessus du seuil, 2 min 30 de récupération entre chaque.',
    type: 'vo2max',
    rating: rated(80),
    category: 'seance',
    segments: [warmup(12), ...repeat(4, [work(300, 1.05, 'Effort')], rest(150, 0.5)), cooldown(8)],
  },

  {
    id: 'sweetspot-3x15',
    name: 'Sweet spot long',
    description: 'Trois blocs de 15 minutes en sweet spot : une grosse séance de fond.',
    type: 'sweetspot',
    rating: rated(78),
    category: 'seance',
    segments: [warmup(10), ...repeat(3, [work(900, 0.9, 'Sweet spot')], rest(300, 0.55)), cooldown(10)],
  },
  {
    id: 'trente-trente',
    name: '30/30',
    description: 'Deux séries de dix fois 30 secondes très dures / 30 secondes faciles.',
    type: 'vo2max',
    rating: rated(80),
    category: 'seance',
    segments: [
      warmup(12),
      ...series(2, repeat(10, [work(30, 1.25, 'Effort'), rest(30, 0.5)]), rest(300, 0.5)),
      cooldown(8),
    ],
  },
  {
    id: 'vo2max-5x3',
    name: 'VO2max 5 × 3',
    description: 'Cinq efforts de 3 minutes à 115 % de la FTP : dur, mais très efficace.',
    type: 'vo2max',
    rating: rated(82),
    category: 'seance',
    segments: [warmup(12), ...repeat(5, [work(180, 1.15, 'VO2max'), rest(180, 0.5)]), cooldown(8)],
  },
  {
    id: 'seuil-2x20',
    name: 'Seuil 2 × 20',
    description: 'La séance de référence au seuil : deux fois 20 minutes à la FTP.',
    type: 'seuil',
    rating: rated(85),
    category: 'seance',
    segments: [warmup(10), ...repeat(2, [work(1200, 0.98, 'Seuil')], rest(300, 0.55)), cooldown(5)],
  },
  {
    id: 'overunder-4x8',
    name: 'Over-under 4 × 8',
    description: 'Quatre blocs de 8 minutes alternant 90 secondes sous le seuil et 30 secondes bien au-dessus.',
    type: 'overunder',
    rating: rated(88),
    category: 'seance',
    segments: [
      warmup(10),
      ...series(4, repeat(4, [work(90, 0.95, 'Sous le seuil'), work(30, 1.12, 'Au-dessus')], undefined, false), rest(240, 0.55)),
      cooldown(6),
    ],
  },
  {
    id: 'tabata-40',
    name: 'Tabata',
    description: 'Deux séries de huit fois 20 secondes à fond / 10 secondes de repos. Très court, mais extrêmement dur.',
    type: 'anaerobie',
    rating: rated(78),
    category: 'seance',
    segments: [
      warmup(15),
      ...series(2, repeat(8, [work(20, 1.7, 'Effort', 105), rest(10, 0.4)]), rest(300, 0.45)),
      cooldown(10),
    ],
  },
  {
    id: 'norvegien-4x4',
    name: '4 × 4 norvégien',
    description: 'Le grand classique du travail de VO2max : quatre efforts de 4 minutes, 3 minutes de récupération.',
    type: 'vo2max',
    rating: rated(84),
    category: 'seance',
    segments: [warmup(15), ...repeat(4, [work(240, 1.15, 'Effort'), rest(180, 0.55)]), cooldown(10)],
  },
  {
    id: 'sweetspot-90',
    name: 'Sweet spot 3 × 20',
    description: 'Trois blocs de 20 minutes en sweet spot : une séance longue de fond, réservée aux cyclistes bien entraînés.',
    type: 'sweetspot',
    rating: rated(86),
    category: 'seance',
    segments: [warmup(10), ...repeat(3, [work(1200, 0.88, 'Sweet spot')], rest(300, 0.55)), cooldown(10)],
  },
  {
    id: 'ronnestad-30-15',
    name: '30/15',
    description:
      "Trois séries de treize fois 30 secondes très dures / 15 secondes un peu plus faciles, d'après les travaux de Bent Rønnestad. Redoutable.",
    type: 'vo2max',
    rating: rated(87),
    category: 'seance',
    segments: [
      warmup(15),
      ...series(3, repeat(13, [work(30, 1.2, 'Effort'), rest(15, 0.55)]), rest(180, 0.5)),
      cooldown(10),
    ],
  },
  {
    id: 'billat-30-30-3x10',
    name: '30/30 long',
    description: 'Trois séries de dix fois 30 secondes / 30 secondes : la version longue du 30/30.',
    type: 'vo2max',
    rating: rated(88),
    category: 'seance',
    segments: [
      warmup(12),
      ...series(3, repeat(10, [work(30, 1.25, 'Effort'), rest(30, 0.5)]), rest(300, 0.5)),
      cooldown(8),
    ],
  },
  {
    id: 'quarante-vingt',
    name: '40/20',
    description: 'Trois séries de dix fois 40 secondes très dures / 20 secondes faciles. Une séance de course.',
    type: 'vo2max',
    rating: rated(89),
    category: 'seance',
    segments: [
      warmup(12),
      ...series(3, repeat(10, [work(40, 1.2, 'Effort'), rest(20, 0.5)]), rest(300, 0.5)),
      cooldown(8),
    ],
  },
  {
    id: 'overunder-3x12',
    name: 'Over-under 3 × 12',
    description: 'Trois blocs de 12 minutes alternant 2 minutes à 95 % et 2 minutes à 105 % de la FTP.',
    type: 'overunder',
    rating: rated(90),
    category: 'seance',
    segments: [
      warmup(10),
      ...series(3, repeat(3, [work(120, 0.95, 'Sous le seuil'), work(120, 1.05, 'Au-dessus')], undefined, false), rest(300, 0.55)),
      cooldown(7),
    ],
  },
  {
    id: 'seiler-4x8',
    name: '4 × 8 longs',
    description: "Quatre efforts de 8 minutes au-dessus du seuil avec 2 minutes de récupération, d'après les travaux de Stephen Seiler.",
    type: 'vo2max',
    rating: rated(92),
    category: 'seance',
    segments: [warmup(15), ...repeat(4, [work(480, 1.05, 'Effort')], rest(120, 0.5)), cooldown(10)],
  },
  {
    id: 'seuil-3x15',
    name: 'Seuil 3 × 15',
    description: 'Trois efforts de 15 minutes au seuil : une séance exigeante de fin de préparation.',
    type: 'seuil',
    rating: rated(93),
    category: 'seance',
    segments: [warmup(10), ...repeat(3, [work(900, 0.97, 'Seuil')], rest(300, 0.55)), cooldown(7)],
  },
];

export const RAMP_START_WATTS = 100;
export const RAMP_STEP_WATTS = 20;
const RAMP_MAX_STEPS = 45;

/** Test en rampe : +20 W par minute jusqu'à épuisement. FTP = meilleure minute × 0,75. */
export const RAMP_TEST: Workout = {
  id: 'test-rampe',
  name: 'Test FTP en rampe',
  description:
    "10 min d'échauffement, puis +20 W chaque minute à partir de 100 W. Pédale jusqu'à ne plus pouvoir suivre : le test s'arrête tout seul si la cadence reste sous 50 rpm pendant 10 s.",
  type: 'test',
  category: 'test',
  testType: 'rampe',
  stopCondition: { cadenceBelow: 50, seconds: 10 },
  segments: [
    { durationSec: min(10), start: 0.45, end: 0.6, kind: 'warmup', label: 'Échauffement' },
    ...Array.from({ length: RAMP_MAX_STEPS }, (_, i) => ({
      durationSec: 60,
      start: RAMP_START_WATTS + i * RAMP_STEP_WATTS,
      unit: 'watts' as const,
      kind: 'test' as const,
      label: `Palier ${i + 1}`,
    })),
    { durationSec: min(5), start: 0.4, kind: 'cooldown', label: 'Retour au calme' },
  ],
};

/** Test de 20 minutes en effort libre. FTP = moyenne des 20 min × 0,95. */
export const TEST_20MIN: Workout = {
  id: 'test-20min',
  name: 'Test FTP 20 minutes',
  description:
    "Échauffement, puis 20 minutes à fond, au rythme le plus élevé que tu peux tenir jusqu'au bout. Tu doses toi-même avec les vitesses. Très exigeant : à faire une fois habitué aux efforts longs.",
  type: 'test',
  category: 'test',
  testType: '20min',
  segments: [
    warmup(10, 0.5, 0.65),
    { durationSec: 30, start: 1.1, kind: 'work', label: 'Accélération 1/2' },
    { durationSec: min(2), start: 0.5, kind: 'rest', label: 'Récupération' },
    { durationSec: 30, start: 1.1, kind: 'work', label: 'Accélération 2/2' },
    { durationSec: min(2), start: 0.5, kind: 'rest', label: 'Récupération' },
    { durationSec: min(5), start: 0.5, kind: 'rest', label: 'Avant le test' },
    { durationSec: min(20), start: 0, mode: 'free', kind: 'test', label: 'Test 20 min à fond' },
    cooldown(10),
  ],
};

export const FTP_TESTS: readonly Workout[] = [RAMP_TEST, TEST_20MIN];

export const FREE_RIDE_ID = 'sortie-libre';

/** Sortie libre : ERG manuel, la puissance est réglée à la main (±10 W). */
export function freeRideWorkout(watts: number): Workout {
  return {
    id: FREE_RIDE_ID,
    name: 'Sortie libre',
    description: 'Puissance fixe réglable pendant la sortie.',
    type: 'libre',
    category: 'libre',
    segments: [
      { durationSec: 4 * 3600, start: watts, unit: 'watts', kind: 'steady', label: 'Sortie libre' },
    ],
  };
}

export function findWorkout(id: string): Workout | undefined {
  return [...WORKOUTS, ...FTP_TESTS].find((w) => w.id === id);
}

export function workoutDuration(w: Workout): number {
  return w.segments.reduce((a, s) => a + s.durationSec, 0);
}

/** Durée affichée d'une séance (pour la rampe : échauffement + durée typique). */
export function displayDurationMin(w: Workout): number {
  if (w.testType === 'rampe') return 25;
  return Math.round(workoutDuration(w) / 60);
}

export const WORKOUT_TYPE_LABELS: Record<Workout['type'], string> = {
  recuperation: 'Récupération',
  endurance: 'Endurance',
  technique: 'Technique',
  tempo: 'Tempo',
  sweetspot: 'Sweet spot',
  seuil: 'Seuil',
  overunder: 'Over-under',
  vo2max: 'VO2max',
  anaerobie: 'Anaérobie',
  pyramide: 'Pyramide',
  test: 'Test FTP',
  libre: 'Sortie libre',
};

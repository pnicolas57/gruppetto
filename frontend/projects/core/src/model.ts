/**
 * Modèle de données partagé (tablette, app web, backend).
 * Les puissances relatives sont exprimées en fraction de FTP (0.55 = 55 %).
 */

/** erg : puissance imposée ; free : le cycliste dose (simulation pente nulle). */
export type SegmentMode = 'erg' | 'free';

/** pct : fraction de FTP ; watts : valeur absolue (rampe du test FTP). */
export type TargetUnit = 'pct' | 'watts';

export type SegmentKind = 'warmup' | 'work' | 'rest' | 'cooldown' | 'steady' | 'test';

export interface Segment {
  durationSec: number;
  /** Cible au début du segment. */
  start: number;
  /** Cible à la fin (progression linéaire). Absent = constante. */
  end?: number;
  unit?: TargetUnit;
  mode?: SegmentMode;
  /** Consigne de cadence affichée (rpm). */
  cadence?: number;
  kind: SegmentKind;
  label: string;
}

export type WorkoutCategory = 'seance' | 'test' | 'libre';
/** Une séance enregistrée peut aussi être un circuit joué en mode simulation. */
export type SessionCategory = WorkoutCategory | 'circuit';

export type FtpTestType = 'rampe' | '20min';

export interface StopCondition {
  /** Le test s'arrête si la cadence reste sous ce seuil... */
  cadenceBelow: number;
  /** ...pendant ce nombre de secondes. */
  seconds: number;
}

/** Grands types d'entraînement (pour l'affichage et, plus tard, les programmes). */
export type WorkoutType =
  | 'recuperation'
  | 'endurance'
  | 'technique'
  | 'tempo'
  | 'sweetspot'
  | 'seuil'
  | 'overunder'
  | 'vo2max'
  | 'anaerobie'
  | 'pyramide'
  | 'test'
  | 'libre';

/** Niveau de difficulté : 1 Facile, 2 Modéré, 3 Soutenu, 4 Difficile. */
export type DifficultyLevel = 1 | 2 | 3 | 4;

/**
 * Note de difficulté d'une séance. « claude » : note de référence attribuée à la main
 * pour les séances fournies ; « auto » : calculée par l'appli (séance importée ou créée).
 */
export interface WorkoutRating {
  score: number;
  level: DifficultyLevel;
  source: 'claude' | 'auto';
}

export interface Workout {
  /** Identifiant stable (réutilisé par les programmes de plusieurs séances). */
  id: string;
  name: string;
  description: string;
  type: WorkoutType;
  /** Absente pour les tests FTP et la sortie libre. */
  rating?: WorkoutRating;
  /** « app » : livrée avec l'appli (lecture seule) ; « perso » : créée par l'utilisateur. Absent = app. */
  origin?: 'app' | 'perso';
  category: WorkoutCategory;
  testType?: FtpTestType;
  /** Condition d'arrêt automatique, appliquée aux segments de type « test ». */
  stopCondition?: StopCondition;
  segments: Segment[];
}

/** Un point d'enregistrement (1 Hz). */
export interface SessionPoint {
  /** Seconde écoulée depuis le début (hors pauses). */
  t: number;
  power: number | null;
  cadence: number | null;
  hr: number | null;
  /** Consigne en watts (null en mode libre). */
  target: number | null;
  /** Index du segment de la séance. */
  seg: number;
  /** Circuits : distance parcourue (m), vitesse virtuelle (km/h), pente réelle (%). */
  dist?: number;
  speed?: number;
  grade?: number;
}

export type SyncStatus = 'local' | 'pending' | 'synced';

export interface ZoneTime {
  zone: number;
  seconds: number;
}

export interface SessionSummary {
  durationSec: number;
  avgPower: number;
  maxPower: number;
  normalizedPower: number;
  intensityFactor: number;
  tss: number;
  workKj: number;
  avgCadence: number | null;
  avgHr: number | null;
  maxHr: number | null;
  zones: ZoneTime[];
}

export interface FtpTestResult {
  type: FtpTestType;
  /** Valeur mesurée (meilleure minute pour la rampe, moyenne des 20 min sinon). */
  measured: number;
  ftp: number;
  valid: boolean;
  reason?: string;
}

export interface Session {
  id: string;
  startedAt: string;
  endedAt: string | null;
  workoutId: string;
  workoutName: string;
  category: SessionCategory;
  ftp: number;
  weightKg: number | null;
  status: 'in_progress' | 'done';
  summary: SessionSummary | null;
  testResult: FtpTestResult | null;
  /** Sensation de 1 (très facile) à 5 (très dur). */
  feeling: number | null;
  note: string;
  /** Ajustement d'intensité final (1 = 100 %). */
  intensity: number;
  /** Séance faite dans le cadre d'un programme (semaine et séance à partir de 0). */
  program?: SessionProgramRef;
  /** Circuit joué en mode simulation. */
  course?: SessionCourseRef;
  syncStatus: SyncStatus;
}

export interface SessionCourseRef {
  courseId: string;
  courseName: string;
  /** Longueur du circuit (m) et dénivelé positif (m). */
  lengthM: number;
  gainM: number;
  /** Distance réellement parcourue (m). */
  distanceM: number;
  /** Circuit terminé jusqu'à l'arrivée. */
  completed: boolean;
  /** Temps pour aller au bout (s), si terminé. */
  timeSec: number | null;
  /** Réglage « pentes ressenties » (50 à 100 %). Les temps ne se comparent qu'à réglage égal. */
  feltPct: number;
  /** Masse cycliste utilisée pour le calcul de la vitesse (kg). */
  riderKg: number;
}

export interface SessionProgramRef {
  programId: string;
  programName: string;
  week: number;
  slot: number;
}

export interface FtpEntry {
  id: string;
  date: string;
  ftp: number;
  source: 'manuel' | 'estimation' | 'rampe' | '20min';
}

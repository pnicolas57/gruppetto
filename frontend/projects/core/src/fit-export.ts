/**
 * Export d'une séance au format FIT (fichier d'activité), pour l'importer sur Strava, Garmin Connect,
 * intervals.icu… Écrit pour Gruppetto, sans bibliothèque extérieure. Sans DOM, testé avec Vitest.
 *
 * Contenu : file_id, événement de départ, un point par seconde (puissance, cadence, cardio ; pour un
 * circuit, distance, vitesse et altitude virtuelles), un tour par intervalle de la séance, la session
 * (totaux, NP, TSS, IF, FTP), l'événement d'arrêt et le message activity.
 */
import type { Session, SessionPoint } from './model';

/** Secondes entre l'époque Unix et l'époque FIT (31 décembre 1989, 00:00 UTC). */
const FIT_EPOCH_OFFSET = 631065600;

// Types de base FIT.
const ENUM = 0x00;
const UINT8 = 0x02;
const UINT16 = 0x84;
const UINT32 = 0x86;
const UINT32Z = 0x8c;

const SIZE: Record<number, number> = { [ENUM]: 1, [UINT8]: 1, [UINT16]: 2, [UINT32]: 4, [UINT32Z]: 4 };
const INVALID: Record<number, number> = { [ENUM]: 0xff, [UINT8]: 0xff, [UINT16]: 0xffff, [UINT32]: 0xffffffff, [UINT32Z]: 0 };

type Field = [num: number, type: number];
type Value = number | null | undefined;

/** Messages écrits : numéro global et champs (numéro, type). */
const MESSAGES = {
  fileId: { global: 0, fields: [[0, ENUM], [1, UINT16], [2, UINT16], [3, UINT32Z], [4, UINT32]] as Field[] },
  event: { global: 21, fields: [[253, UINT32], [0, ENUM], [1, ENUM]] as Field[] },
  record: {
    global: 20,
    fields: [[253, UINT32], [7, UINT16], [4, UINT8], [3, UINT8], [5, UINT32], [73, UINT32], [78, UINT32]] as Field[],
  },
  lap: {
    global: 19,
    fields: [
      [253, UINT32], [254, UINT16], [0, ENUM], [1, ENUM], [2, UINT32], [7, UINT32], [8, UINT32], [9, UINT32],
      [19, UINT16], [20, UINT16], [15, UINT8], [16, UINT8], [17, UINT8], [25, ENUM],
    ] as Field[],
  },
  session: {
    global: 18,
    fields: [
      [253, UINT32], [254, UINT16], [0, ENUM], [1, ENUM], [2, UINT32], [5, ENUM], [6, ENUM], [7, UINT32], [8, UINT32],
      [9, UINT32], [20, UINT16], [21, UINT16], [16, UINT8], [17, UINT8], [18, UINT8], [22, UINT16], [25, UINT16],
      [26, UINT16], [34, UINT16], [35, UINT16], [36, UINT16], [45, UINT16],
    ] as Field[],
  },
  activity: { global: 34, fields: [[253, UINT32], [0, UINT32], [1, UINT16], [2, ENUM], [3, ENUM], [4, ENUM], [5, UINT32]] as Field[] },
} as const;

type MessageName = keyof typeof MESSAGES;

// Valeurs du profil FIT.
const FILE_ACTIVITY = 4;
const MANUFACTURER_DEVELOPMENT = 255;
const SPORT_CYCLING = 2;
const SUB_SPORT_INDOOR_CYCLING = 6;
const SUB_SPORT_VIRTUAL_ACTIVITY = 58;
const EVENT_TIMER = 0;
const EVENT_LAP = 9;
const EVENT_SESSION = 8;
const EVENT_ACTIVITY = 26;
const EVENT_TYPE_START = 0;
const EVENT_TYPE_STOP = 1;
const EVENT_TYPE_STOP_ALL = 4;

/** CRC-16 du format FIT. */
const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801,
  0x4400,
];
export function fitCrc(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let crc = 0;
  for (let i = start; i < end; i++) {
    const b = bytes[i];
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[b & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(b >> 4) & 0xf];
  }
  return crc;
}

class FitEncoder {
  private readonly out: number[] = [];
  private readonly locals = new Map<MessageName, number>();

  write(name: MessageName, values: Record<number, Value>): void {
    const msg = MESSAGES[name];
    let local = this.locals.get(name);
    if (local === undefined) {
      local = this.locals.size;
      this.locals.set(name, local);
      this.out.push(0x40 | local, 0, 0, msg.global & 0xff, msg.global >> 8, msg.fields.length);
      for (const [num, type] of msg.fields) this.out.push(num, SIZE[type], type);
    }
    this.out.push(local);
    for (const [num, type] of msg.fields) {
      const v = values[num];
      const n = v === null || v === undefined || !Number.isFinite(v) ? INVALID[type] : clamp(Math.round(v), type);
      for (let i = 0; i < SIZE[type]; i++) this.out.push((n >>> (8 * i)) & 0xff);
    }
  }

  build(): Uint8Array {
    const data = this.out.length;
    const file = new Uint8Array(14 + data + 2);
    const view = new DataView(file.buffer);
    file[0] = 14;
    file[1] = 0x20; // protocole 2.0
    view.setUint16(2, 2132, true); // version du profil
    view.setUint32(4, data, true);
    file.set([0x2e, 0x46, 0x49, 0x54], 8);
    view.setUint16(12, fitCrc(file, 0, 12), true);
    file.set(this.out, 14);
    view.setUint16(14 + data, fitCrc(file, 0, 14 + data), true);
    return file;
  }
}

/** Borne une valeur au domaine valide du type (la valeur « invalide » est réservée). */
function clamp(n: number, type: number): number {
  const max = INVALID[type] === 0 ? 0xffffffff : INVALID[type] - 1;
  return Math.min(max, Math.max(type === UINT32Z ? 1 : 0, n));
}

export interface FitExportOptions {
  /** Altitude (m) à une distance donnée du circuit, pour les séances sur circuit. */
  elevationAt?: (distanceM: number) => number;
}

/** Nom de fichier proposé pour l'export FIT d'une séance. */
export function fitFileName(session: Session): string {
  const d = session.startedAt.slice(0, 16).replace('T', '-').replace(':', 'h');
  return `gruppetto-${d}.fit`;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const max = (xs: number[]) => (xs.length ? Math.max(...xs) : null);
const vals = (pts: SessionPoint[], k: 'power' | 'hr' | 'cadence') =>
  pts.map((p) => p[k]).filter((v): v is number => v !== null && v !== undefined);

/** Fichier FIT d'une séance terminée (points à 1 Hz). */
export function sessionToFit(session: Session, points: SessionPoint[], opts: FitExportOptions = {}): Uint8Array {
  const enc = new FitEncoder();
  const start = Math.floor(Date.parse(session.startedAt) / 1000) - FIT_EPOCH_OFFSET;
  const pts = [...points].sort((a, b) => a.t - b.t);
  const lastT = pts.length ? pts[pts.length - 1].t + 1 : (session.summary?.durationSec ?? 0);
  const duration = Math.max(lastT, session.summary?.durationSec ?? 0);
  const end = start + duration;
  const circuit = !!session.course;
  const ele = opts.elevationAt;

  enc.write('fileId', { 0: FILE_ACTIVITY, 1: MANUFACTURER_DEVELOPMENT, 2: 0, 3: 1, 4: start });
  enc.write('event', { 253: start, 0: EVENT_TIMER, 1: EVENT_TYPE_START });

  let gain = 0;
  let prevEle: number | null = null;
  for (const p of pts) {
    const alt = circuit && ele && p.dist !== undefined ? ele(p.dist) : null;
    if (alt !== null && prevEle !== null && alt > prevEle) gain += alt - prevEle;
    if (alt !== null) prevEle = alt;
    enc.write('record', {
      253: start + p.t,
      7: p.power,
      4: p.cadence,
      3: p.hr,
      5: p.dist !== undefined ? p.dist * 100 : null,
      73: p.speed !== undefined ? (p.speed / 3.6) * 1000 : null,
      78: alt !== null ? (alt + 500) * 5 : null,
    });
  }

  // Un tour par intervalle de la séance (segments consécutifs de même index).
  const laps: SessionPoint[][] = [];
  for (const p of pts) {
    const cur = laps[laps.length - 1];
    if (cur && cur[cur.length - 1].seg === p.seg) cur.push(p);
    else laps.push([p]);
  }
  if (!laps.length) laps.push([]);
  laps.forEach((lap, i) => {
    const t0 = lap.length ? lap[0].t : 0;
    const t1 = i + 1 < laps.length ? laps[i + 1][0].t : duration;
    const dist = circuit && lap.length ? (lap[lap.length - 1].dist ?? 0) - (i > 0 ? (laps[i - 1].at(-1)?.dist ?? 0) : 0) : null;
    enc.write('lap', {
      253: start + t1,
      254: i,
      0: EVENT_LAP,
      1: EVENT_TYPE_STOP,
      2: start + t0,
      7: (t1 - t0) * 1000,
      8: (t1 - t0) * 1000,
      9: dist !== null ? dist * 100 : null,
      19: avg(vals(lap, 'power')),
      20: max(vals(lap, 'power')),
      15: avg(vals(lap, 'hr')),
      16: max(vals(lap, 'hr')),
      17: avg(vals(lap, 'cadence')),
      25: SPORT_CYCLING,
    });
  });

  const s = session.summary;
  enc.write('session', {
    253: end,
    254: 0,
    0: EVENT_SESSION,
    1: EVENT_TYPE_STOP,
    2: start,
    5: SPORT_CYCLING,
    6: circuit ? SUB_SPORT_VIRTUAL_ACTIVITY : SUB_SPORT_INDOOR_CYCLING,
    7: duration * 1000,
    8: duration * 1000,
    9: circuit ? session.course!.distanceM * 100 : null,
    20: s?.avgPower ?? avg(vals(pts, 'power')),
    21: s?.maxPower ?? max(vals(pts, 'power')),
    16: s?.avgHr ?? avg(vals(pts, 'hr')),
    17: s?.maxHr ?? max(vals(pts, 'hr')),
    18: s?.avgCadence ?? avg(vals(pts, 'cadence')),
    22: circuit && ele ? gain : null,
    25: 0,
    26: laps.length,
    34: s?.normalizedPower,
    35: s ? s.tss * 10 : null,
    36: s ? s.intensityFactor * 1000 : null,
    45: session.ftp,
  });
  enc.write('event', { 253: end, 0: EVENT_TIMER, 1: EVENT_TYPE_STOP_ALL });
  const tz = -new Date(session.startedAt).getTimezoneOffset() * 60;
  enc.write('activity', { 253: end, 0: duration * 1000, 1: 1, 2: 0, 3: EVENT_ACTIVITY, 4: EVENT_TYPE_STOP, 5: end + tz });
  return enc.build();
}

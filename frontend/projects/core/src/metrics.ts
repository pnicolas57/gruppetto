import { SessionPoint, SessionSummary, ZoneTime } from './model';
import { ZONES, zoneFor } from './zones';

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

/** Puissances seconde par seconde ; null (capteur absent) est ignoré. */
export function powerSeries(points: SessionPoint[]): number[] {
  return points.filter((p) => p.power !== null).map((p) => Math.max(0, p.power as number));
}

/** Meilleure puissance moyenne sur une fenêtre glissante (en secondes). 0 si trop court. */
export function bestAverage(powers: number[], windowSec: number): number {
  if (windowSec <= 0 || powers.length < windowSec) return 0;
  let sum = 0;
  for (let i = 0; i < windowSec; i++) sum += powers[i];
  let best = sum;
  for (let i = windowSec; i < powers.length; i++) {
    sum += powers[i] - powers[i - windowSec];
    if (sum > best) best = sum;
  }
  return best / windowSec;
}

/** Puissance normalisée (moyenne glissante 30 s, puissance 4). */
export function normalizedPower(powers: number[]): number {
  if (powers.length === 0) return 0;
  if (powers.length < 30) return mean(powers);
  const rolling: number[] = [];
  let sum = 0;
  for (let i = 0; i < powers.length; i++) {
    sum += powers[i];
    if (i >= 30) sum -= powers[i - 30];
    if (i >= 29) rolling.push(sum / 30);
  }
  return Math.pow(mean(rolling.map((v) => Math.pow(v, 4))), 0.25);
}

export function intensityFactor(np: number, ftp: number): number {
  return ftp > 0 ? np / ftp : 0;
}

export function trainingStressScore(durationSec: number, np: number, ftp: number): number {
  if (ftp <= 0) return 0;
  const ifactor = np / ftp;
  return ((durationSec * np * ifactor) / (ftp * 3600)) * 100;
}

export function timeInZones(powers: number[], ftp: number): ZoneTime[] {
  const counts = new Map<number, number>(ZONES.map((z) => [z.zone, 0]));
  for (const p of powers) {
    const z = zoneFor(p, ftp).zone;
    counts.set(z, (counts.get(z) ?? 0) + 1);
  }
  return ZONES.map((z) => ({ zone: z.zone, seconds: counts.get(z.zone) ?? 0 }));
}

export function summarize(points: SessionPoint[], ftp: number): SessionSummary {
  const powers = powerSeries(points);
  const durationSec = points.length;
  const np = normalizedPower(powers);
  const cadences = points.map((p) => p.cadence).filter((c): c is number => c !== null && c > 0);
  const hrs = points.map((p) => p.hr).filter((h): h is number => h !== null && h > 0);
  return {
    durationSec,
    avgPower: Math.round(mean(powers)),
    maxPower: powers.length ? Math.max(...powers) : 0,
    normalizedPower: Math.round(np),
    intensityFactor: Math.round(intensityFactor(np, ftp) * 100) / 100,
    tss: Math.round(trainingStressScore(durationSec, np, ftp)),
    workKj: Math.round(powers.reduce((a, b) => a + b, 0) / 1000),
    avgCadence: cadences.length ? Math.round(mean(cadences)) : null,
    avgHr: hrs.length ? Math.round(mean(hrs)) : null,
    maxHr: hrs.length ? Math.max(...hrs) : null,
    zones: timeInZones(powers, ftp),
  };
}

/** Moyenne glissante simple (lissage d'affichage). */
export class RollingAverage {
  private readonly values: number[] = [];
  constructor(private readonly size: number) {}

  push(value: number): number {
    this.values.push(value);
    if (this.values.length > this.size) this.values.shift();
    return this.value;
  }

  get value(): number {
    return Math.round(mean(this.values));
  }

  reset(): void {
    this.values.length = 0;
  }
}

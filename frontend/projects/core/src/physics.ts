/**
 * Physique du vélo pour le mode simulation : vitesse virtuelle à partir de la puissance, de la pente
 * et de la masse (cycliste + vélo). Modèle classique : roulement + gravité + traînée aérodynamique.
 */

export interface RiderModel {
  /** Masse totale cycliste + vélo (kg). */
  massKg: number;
  /** Coefficient de résistance au roulement. */
  crr: number;
  /** Surface frontale × coefficient de traînée (m²). */
  cda: number;
  /** Masse volumique de l'air (kg/m³). */
  rho: number;
  /** Rendement de la transmission. */
  efficiency: number;
}

export const G = 9.81;
export const BIKE_MASS_KG = 9;
export const DEFAULT_RIDER_KG = 75;
/** Vitesse maximale en descente (km/h), par prudence : au-delà, le calcul n'a plus de sens. */
export const MAX_SPEED_KMH = 80;

export function riderModel(riderKg: number | null): RiderModel {
  return {
    massKg: (riderKg && riderKg > 0 ? riderKg : DEFAULT_RIDER_KG) + BIKE_MASS_KG,
    crr: 0.004,
    cda: 0.32,
    rho: 1.2,
    efficiency: 0.97,
  };
}

/** Forces qui s'opposent à l'avancement (N) à une vitesse (m/s) et une pente (%). */
export function resistanceForce(v: number, gradePct: number, m: RiderModel): number {
  const theta = Math.atan(gradePct / 100);
  const rolling = m.crr * m.massKg * G * Math.cos(theta);
  const gravity = m.massKg * G * Math.sin(theta);
  const drag = 0.5 * m.rho * m.cda * v * v;
  return rolling + gravity + drag;
}

/** Vitesse stabilisée (m/s) pour une puissance (W) et une pente (%) données. */
export function steadySpeed(powerW: number, gradePct: number, m: RiderModel): number {
  const max = MAX_SPEED_KMH / 3.6;
  const net = (v: number) => powerW * m.efficiency - resistanceForce(v, gradePct, m) * v;
  // En descente sans pédaler, l'équilibre peut être > 0 : on cherche la vitesse où la puissance nette s'annule.
  if (net(max) > 0) return max;
  let lo = 0;
  let hi = max;
  if (net(1e-3) <= 0 && powerW <= 0) {
    // Ni puissance ni pente favorable : on reste quasi à l'arrêt.
    const gravityPulls = resistanceForce(0, gradePct, m) < 0;
    if (!gravityPulls) return 0;
  }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (net(mid) > 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Fait avancer la simulation de dt secondes : l'énergie fournie moins les pertes change l'énergie
 * cinétique, ce qui donne une accélération progressive (inertie) plutôt qu'un saut de vitesse.
 * Renvoie la nouvelle vitesse (m/s) et la distance parcourue (m).
 */
export function advance(
  v: number,
  powerW: number,
  gradePct: number,
  m: RiderModel,
  dt = 1,
): { speed: number; distance: number } {
  const steps = 4;
  const h = dt / steps;
  let speed = Math.max(0, v);
  let distance = 0;
  for (let i = 0; i < steps; i++) {
    const vEff = Math.max(speed, 0.5);
    const force = (Math.max(0, powerW) * m.efficiency) / vEff - resistanceForce(speed, gradePct, m);
    speed = Math.min(MAX_SPEED_KMH / 3.6, Math.max(0, speed + (force / m.massKg) * h));
    if (powerW <= 0 && speed < 0.3 && resistanceForce(0, gradePct, m) > 0) speed = 0;
    distance += speed * h;
  }
  return { speed, distance };
}

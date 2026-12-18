/** Zones de puissance (modèle de Coggan, 7 zones). */
export interface PowerZone {
  zone: number;
  name: string;
  /** Borne basse incluse, en fraction de FTP. */
  min: number;
  /** Borne haute exclue, en fraction de FTP (Infinity pour la dernière). */
  max: number;
  color: string;
}

export const ZONES: readonly PowerZone[] = [
  { zone: 1, name: 'Récupération', min: 0, max: 0.56, color: '#8a94a6' },
  { zone: 2, name: 'Endurance', min: 0.56, max: 0.76, color: '#3b82f6' },
  { zone: 3, name: 'Tempo', min: 0.76, max: 0.91, color: '#22c55e' },
  { zone: 4, name: 'Seuil', min: 0.91, max: 1.06, color: '#eab308' },
  { zone: 5, name: 'VO2max', min: 1.06, max: 1.21, color: '#f97316' },
  { zone: 6, name: 'Anaérobie', min: 1.21, max: 1.51, color: '#ef4444' },
  { zone: 7, name: 'Neuromusculaire', min: 1.51, max: Infinity, color: '#a855f7' },
];

export function zoneFor(watts: number, ftp: number): PowerZone {
  if (ftp <= 0) return ZONES[0];
  const ratio = watts / ftp;
  return ZONES.find((z) => ratio >= z.min && ratio < z.max) ?? ZONES[ZONES.length - 1];
}

/** Plage en watts d'une zone pour une FTP donnée. */
export function zoneRange(zone: PowerZone, ftp: number): { min: number; max: number | null } {
  return {
    min: Math.round(zone.min * ftp),
    max: zone.max === Infinity ? null : Math.round(zone.max * ftp) - 1,
  };
}

/** FTP de départ prudente quand aucun test n'a été fait. */
export function estimateStartingFtp(weightKg: number | null): number {
  if (!weightKg || weightKg <= 0) return 120;
  const raw = weightKg * 1.4;
  return Math.max(80, Math.min(250, Math.round(raw / 5) * 5));
}

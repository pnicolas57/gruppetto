/** Formatage pour l'affichage, selon la langue courante. */
import { decimalSeparator, getLang, tr } from './i18n';

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function formatDecimal(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', decimalSeparator());
}

/** Date et heure : 25/12/2026 21:30 (fr, en), 25.12.2026 21:30 (de). */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const sep = getLang() === 'de' ? '.' : '/';
  return `${pad(d.getDate())}${sep}${pad(d.getMonth() + 1)}${sep}${d.getFullYear()}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const FEELINGS: readonly { value: number; label: string }[] = [
  { value: 1, label: 'Très facile' },
  { value: 2, label: 'Facile' },
  { value: 3, label: 'Correct' },
  { value: 4, label: 'Dur' },
  { value: 5, label: 'Très dur' },
];

export function feelingLabel(value: number | null): string {
  return tr(FEELINGS.find((f) => f.value === value)?.label ?? 'non renseignée');
}

/** Compare deux versions « vX.Y.Z ». Renvoie > 0 si a est plus récente que b. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split(/[.-]/)
      .slice(0, 3)
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

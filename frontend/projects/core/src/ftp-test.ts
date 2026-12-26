import { FtpTestResult, SessionPoint, Workout } from './model';
import { bestAverage } from './metrics';
import { _t } from './i18n';

const round5 = (w: number) => Math.round(w / 5) * 5;

/** Puissances (null → 0) des points enregistrés pendant les segments « test ». */
function testPowers(w: Workout, points: SessionPoint[]): number[] {
  return points
    .filter((p) => w.segments[p.seg]?.kind === 'test')
    .map((p) => Math.max(0, p.power ?? 0));
}

export function computeFtpTest(w: Workout, points: SessionPoint[]): FtpTestResult | null {
  if (w.category !== 'test' || !w.testType) return null;
  const powers = testPowers(w, points);

  if (w.testType === 'rampe') {
    const best = Math.round(bestAverage(powers, 60));
    if (powers.length < 120 || best === 0) {
      return {
        type: 'rampe',
        measured: best,
        ftp: round5(best * 0.75),
        valid: false,
        reason: _t('Rampe trop courte (moins de 2 minutes) : le résultat ne serait pas fiable.'),
      };
    }
    return { type: 'rampe', measured: best, ftp: round5(best * 0.75), valid: true };
  }

  const avg = powers.length ? Math.round(powers.reduce((a, b) => a + b, 0) / powers.length) : 0;
  const full = powers.length >= 19 * 60;
  return {
    type: '20min',
    measured: avg,
    ftp: round5(avg * 0.95),
    valid: full && avg > 0,
    reason: full ? undefined : _t("L'effort de 20 minutes n'a pas été fait en entier."),
  };
}

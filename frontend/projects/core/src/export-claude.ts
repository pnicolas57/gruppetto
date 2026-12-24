import { findCourse } from './courses';
import { Session, Workout } from './model';
import { feelingLabel, formatDateTime, formatDecimal, formatDuration } from './format';
import { ZONES } from './zones';
import { findWorkout } from './workouts';
import { levelInfo, workoutRating } from './difficulty';

export interface ExportContext {
  /** Séances terminées des 7 jours précédant celle-ci (pour les tendances). */
  previousWeek: Session[];
  /** FTP en vigueur 30 jours plus tôt, si connue. */
  ftp30DaysAgo: number | null;
  /** Contexte personnel saisi dans les réglages (objectifs, forme, contraintes). */
  userContext?: string;
  /** Séance jouée, si connue (indispensable pour les séances perso). */
  workout?: Workout;
  /** Avancement du programme dont fait partie la séance. */
  program?: { name: string; week: number; weeks: number; slot: number; slots: number; done: number; total: number };
  /** Circuits : meilleur temps (s) à réglage égal, et nombre de passages terminés. */
  courseBest?: { timeSec: number; count: number };
}

/** Résumé texte d'une séance, prêt à être collé dans une conversation avec Claude. */
export function exportSessionForClaude(s: Session, ctx: ExportContext): string {
  const lines: string[] = [];
  const sum = s.summary;
  lines.push(`Séance Gruppetto du ${formatDateTime(s.startedAt)}`);
  lines.push(`Type : ${s.workoutName}${s.category === 'test' ? ' (test FTP)' : ''}${s.course ? ' (circuit en mode simulation)' : ''}`);
  if (s.course) {
    const c = s.course;
    const km = (m: number) => formatDecimal(m / 1000, 1);
    lines.push(
      `Circuit : ${km(c.lengthM)} km, ${c.gainM} m de dénivelé positif — ${
        c.completed && c.timeSec !== null
          ? `bouclé en ${formatDuration(c.timeSec)}`
          : `arrêté à ${km(c.distanceM)} km`
      } (pentes ressenties ${c.feltPct} %, vitesse calculée pour ${c.riderKg} kg)`,
    );
    const ref = findCourse(c.courseId);
    if (ref?.winner) {
      const w = ref.winner;
      const gap = c.completed && c.timeSec !== null ? ` — écart : +${formatDuration(Math.max(0, c.timeSec - w.timeSec))}` : '';
      lines.push(`Temps du vainqueur : ${formatDuration(w.timeSec)} (${w.rider}, ${ref.event})${gap}`);
    }
    if (ctx.courseBest && c.completed && c.timeSec !== null) {
      const b = ctx.courseBest;
      lines.push(
        b.count <= 1
          ? 'Premier passage terminé sur ce circuit'
          : b.timeSec >= c.timeSec
            ? `Nouveau record sur ce circuit (${b.count} passages terminés)`
            : `Meilleur temps sur ce circuit : ${formatDuration(b.timeSec)} (${b.count} passages terminés)`,
      );
    }
  }
  const workout = s.category === 'seance' ? (ctx.workout ?? findWorkout(s.workoutId)) : undefined;
  if (workout) {
    const r = workoutRating(workout);
    lines.push(`Difficulté : niveau ${r.level} ${levelInfo(r.level).name} (note ${r.score}/100)`);
    if (workout.origin === 'perso') lines.push('Séance perso, créée dans l\'éditeur de Gruppetto');
  }

  const wkg = s.weightKg ? ` — ${formatDecimal(s.ftp / s.weightKg)} W/kg pour ${s.weightKg} kg` : '';
  lines.push(`FTP utilisée : ${s.ftp} W${wkg}`);

  if (sum) {
    lines.push(`Durée : ${formatDuration(sum.durationSec)}`);
    lines.push(
      `Puissance : moyenne ${sum.avgPower} W, normalisée ${sum.normalizedPower} W, max ${sum.maxPower} W`,
    );
    lines.push(
      `IF : ${formatDecimal(sum.intensityFactor)} — TSS : ${sum.tss} — Travail : ${sum.workKj} kJ`,
    );
    lines.push(`Cadence moyenne : ${sum.avgCadence !== null ? `${sum.avgCadence} rpm` : 'non mesurée'}`);
    lines.push(
      sum.avgHr !== null
        ? `Fréquence cardiaque : moyenne ${sum.avgHr} bpm, max ${sum.maxHr} bpm`
        : 'Fréquence cardiaque : non mesurée',
    );
    const zones = sum.zones
      .filter((z) => z.seconds > 0)
      .map((z) => `Z${z.zone} ${ZONES[z.zone - 1].name} ${formatDuration(z.seconds)}`)
      .join(' · ');
    lines.push(`Temps par zone : ${zones || 'aucune donnée'}`);
  }

  if (ctx.program) {
    const p = ctx.program;
    lines.push(
      `Programme : ${p.name} — semaine ${p.week}/${p.weeks}, séance ${p.slot}/${p.slots} (${p.done} séance(s) faite(s) sur ${p.total})`,
    );
  }

  if (Math.abs(s.intensity - 1) > 0.001) {
    const pct = Math.round((s.intensity - 1) * 100);
    lines.push(`Intensité ajustée pendant la séance : ${pct > 0 ? '+' : ''}${pct} %`);
  }

  if (s.testResult) {
    const t = s.testResult;
    const what = t.type === 'rampe' ? 'meilleure minute' : 'moyenne des 20 min';
    lines.push(
      `Résultat du test : ${what} ${t.measured} W → FTP ${t.ftp} W${t.valid ? '' : ` (non retenu : ${t.reason ?? ''})`}`,
    );
  }

  lines.push(`Sensation : ${s.feeling ? `${s.feeling}/5 (${feelingLabel(s.feeling)})` : 'non renseignée'}`);
  if (s.note.trim()) lines.push(`Note : ${s.note.trim()}`);

  const week = ctx.previousWeek.filter((p) => p.summary);
  const weekTss = week.reduce((a, p) => a + (p.summary?.tss ?? 0), 0);
  const weekSec = week.reduce((a, p) => a + (p.summary?.durationSec ?? 0), 0);
  lines.push('');
  lines.push('Tendances :');
  lines.push(
    `- 7 jours précédents : ${week.length} séance(s), ${formatDuration(weekSec)} au total, TSS cumulé ${weekTss}`,
  );
  if (ctx.ftp30DaysAgo !== null && ctx.ftp30DaysAgo !== s.ftp) {
    const diff = s.ftp - ctx.ftp30DaysAgo;
    lines.push(`- FTP sur 30 jours : ${ctx.ftp30DaysAgo} W → ${s.ftp} W (${diff > 0 ? '+' : ''}${diff} W)`);
  }
  lines.push('');
  const context = ctx.userContext?.trim();
  if (context) lines.push(`Contexte : ${context}`);
  lines.push(
    'Séance enregistrée avec Gruppetto sur home trainer. Analyse-la et dis-moi comment ajuster les suivantes.',
  );
  return lines.join('\n');
}

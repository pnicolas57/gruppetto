import { findCourse } from './courses';
import { Session, Workout } from './model';
import { feelingLabel, formatDateTime, formatDecimal, formatDuration } from './format';
import { ZONES } from './zones';
import { findWorkout } from './workouts';
import { levelInfo, workoutRating } from './difficulty';
import { tr } from './i18n';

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

/** Résumé texte d'une séance, prêt à être collé dans une conversation avec Claude (dans la langue de l'appli). */
export function exportSessionForClaude(s: Session, ctx: ExportContext): string {
  const lines: string[] = [];
  const sum = s.summary;
  const dur = formatDuration;
  lines.push(tr('Séance Gruppetto du {date}', { date: formatDateTime(s.startedAt) }));
  const kind = s.category === 'test' ? tr(' (test FTP)') : s.course ? tr(' (circuit en mode simulation)') : '';
  lines.push(tr('Type : {name}', { name: tr(s.workoutName) }) + kind);
  if (s.course) {
    const c = s.course;
    const km = (m: number) => formatDecimal(m / 1000, 1);
    const end =
      c.completed && c.timeSec !== null
        ? tr('bouclé en {t}', { t: dur(c.timeSec) })
        : tr('arrêté à {km} km', { km: km(c.distanceM) });
    lines.push(
      tr('Circuit : {km} km, {gain} m de dénivelé positif, {end} (pentes ressenties {felt} %, vitesse calculée pour {kg} kg)', {
        km: km(c.lengthM),
        gain: c.gainM,
        end,
        felt: c.feltPct,
        kg: c.riderKg,
      }),
    );
    const ref = findCourse(c.courseId);
    if (ref?.winner) {
      const w = ref.winner;
      lines.push(
        (ref.kind === 'triathlon'
          ? tr('Temps vélo du vainqueur : {t} ({rider}, {event})', { t: dur(w.timeSec), rider: w.rider, event: tr(ref.event) })
          : tr('Temps du vainqueur : {t} ({rider}, {event})', { t: dur(w.timeSec), rider: w.rider, event: tr(ref.event) })) +
          (c.completed && c.timeSec !== null
            ? tr(', écart : +{gap}', { gap: dur(Math.max(0, c.timeSec - w.timeSec)) })
            : ''),
      );
    }
    if (ctx.courseBest && c.completed && c.timeSec !== null) {
      const b = ctx.courseBest;
      lines.push(
        b.count <= 1
          ? tr('Premier passage terminé sur ce circuit')
          : b.timeSec >= c.timeSec
            ? tr('Nouveau record sur ce circuit ({n} passages terminés)', { n: b.count })
            : tr('Meilleur temps sur ce circuit : {t} ({n} passages terminés)', { t: dur(b.timeSec), n: b.count }),
      );
    }
  }
  const workout = s.category === 'seance' ? (ctx.workout ?? findWorkout(s.workoutId)) : undefined;
  if (workout) {
    const r = workoutRating(workout);
    lines.push(
      tr('Difficulté : niveau {level} {name} (note {score}/100)', {
        level: r.level,
        name: tr(levelInfo(r.level).name),
        score: r.score,
      }),
    );
    if (workout.origin === 'perso') lines.push(tr("Séance perso, créée dans l'éditeur de Gruppetto"));
  }

  lines.push(
    tr('FTP utilisée : {ftp} W', { ftp: s.ftp }) +
      (s.weightKg ? tr(', soit {wkg} W/kg pour {kg} kg', { wkg: formatDecimal(s.ftp / s.weightKg), kg: s.weightKg }) : ''),
  );

  if (sum) {
    lines.push(tr('Durée : {t}', { t: dur(sum.durationSec) }));
    lines.push(
      tr('Puissance : moyenne {avg} W, normalisée {np} W, max {max} W', {
        avg: sum.avgPower,
        np: sum.normalizedPower,
        max: sum.maxPower,
      }),
    );
    lines.push(
      tr('IF : {if}, TSS : {tss}, travail : {kj} kJ', { if: formatDecimal(sum.intensityFactor), tss: sum.tss, kj: sum.workKj }),
    );
    lines.push(
      sum.avgCadence !== null
        ? tr('Cadence moyenne : {c} rpm', { c: sum.avgCadence })
        : tr('Cadence moyenne : non mesurée'),
    );
    lines.push(
      sum.avgHr !== null
        ? tr('Fréquence cardiaque : moyenne {avg} bpm, max {max} bpm', { avg: sum.avgHr, max: sum.maxHr })
        : tr('Fréquence cardiaque : non mesurée'),
    );
    const zones = sum.zones
      .filter((z) => z.seconds > 0)
      .map((z) => `Z${z.zone} ${tr(ZONES[z.zone - 1].name)} ${dur(z.seconds)}`)
      .join(', ');
    lines.push(zones ? tr('Temps par zone : {z}', { z: zones }) : tr('Temps par zone : aucune donnée'));
  }

  if (ctx.program) {
    const p = ctx.program;
    lines.push(
      tr('Programme : {name}, semaine {week}/{weeks}, séance {slot}/{slots} ({done} séance(s) faite(s) sur {total})', {
        name: tr(p.name),
        week: p.week,
        weeks: p.weeks,
        slot: p.slot,
        slots: p.slots,
        done: p.done,
        total: p.total,
      }),
    );
  }

  if (Math.abs(s.intensity - 1) > 0.001) {
    const pct = Math.round((s.intensity - 1) * 100);
    lines.push(tr('Intensité ajustée pendant la séance : {p} %', { p: `${pct > 0 ? '+' : ''}${pct}` }));
  }

  if (s.testResult) {
    const t = s.testResult;
    const what = t.type === 'rampe' ? tr('meilleure minute') : tr('moyenne des 20 min');
    lines.push(
      tr('Résultat du test : {what} {w} W → FTP {ftp} W', { what, w: t.measured, ftp: t.ftp }) +
        (t.valid ? '' : tr(' (non retenu : {r})', { r: tr(t.reason ?? '') })),
    );
  }

  lines.push(
    s.feeling
      ? tr('Sensation : {n}/5 ({label})', { n: s.feeling, label: feelingLabel(s.feeling) })
      : tr('Sensation : non renseignée'),
  );
  if (s.note.trim()) lines.push(tr('Note : {note}', { note: s.note.trim() }));

  const week = ctx.previousWeek.filter((p) => p.summary);
  const weekTss = week.reduce((a, p) => a + (p.summary?.tss ?? 0), 0);
  const weekSec = week.reduce((a, p) => a + (p.summary?.durationSec ?? 0), 0);
  lines.push('');
  lines.push(tr('Tendances :'));
  lines.push(
    tr('- 7 jours précédents : {n} séance(s), {t} au total, TSS cumulé {tss}', { n: week.length, t: dur(weekSec), tss: weekTss }),
  );
  if (ctx.ftp30DaysAgo !== null && ctx.ftp30DaysAgo !== s.ftp) {
    const diff = s.ftp - ctx.ftp30DaysAgo;
    lines.push(
      tr('- FTP sur 30 jours : {a} W → {b} W ({d} W)', { a: ctx.ftp30DaysAgo, b: s.ftp, d: `${diff > 0 ? '+' : ''}${diff}` }),
    );
  }
  lines.push('');
  const context = ctx.userContext?.trim();
  if (context) lines.push(tr('Contexte : {c}', { c: context }));
  lines.push(tr('Séance enregistrée avec Gruppetto sur home trainer. Analyse-la et dis-moi comment ajuster les suivantes.'));
  return lines.join('\n');
}

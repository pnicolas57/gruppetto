import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  FEELINGS,
  Session,
  SessionPoint,
  ZONES,
  courseRecords,
  exportSessionForClaude,
  programCompletion,
  formatDateTime,
  formatDecimal,
  formatDuration, elevationAt, fitFileName, sessionToFit } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { DeviceService } from '../services/device.service';
import { SessionChart } from '../shared/session-chart';
import { ElevationProfile } from '../shared/elevation-profile';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

/** Fin de séance (?fin=1) et détail d'une séance de l'historique. */
@Component({
  selector: 'app-session',
  imports: [TopBar, SessionChart, ElevationProfile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="fin() ? t('Séance terminée') : t('Détail de la séance')" [back]="!fin()" />
    @if (session(); as s) {
      <div class="page grid">
        <div class="row">
          <div>
            <h2>{{ t(s.workoutName) }}</h2>
            <div class="muted">{{ t('{a} — FTP {b} W', { a: date(s.startedAt), b: s.ftp }) }}</div>
            @if (s.program; as pr) {
              <div class="muted">{{ t('Programme « {a} », semaine {b}, séance {c}', { a: t(pr.programName), b: pr.week + 1, c: pr.slot + 1 }) }}</div>
            }
          </div>
          <span class="spacer"></span>
          <button class="btn" (click)="copy()">{{ copied() ? t('Copié !') : t('Copier pour Claude') }}</button>
          <button class="btn" (click)="exportFit()">{{ t('Fichier FIT (Strava, Garmin)') }}</button>
          @if (fin()) {
            <button class="btn primary" (click)="done()">{{ t('Terminer') }}</button>
          }
        </div>

        @if (s.course; as c) {
          <section class="panel course" [class.record]="isRecord()">
            <div>
              @if (c.completed && c.timeSec !== null) {
                <div class="new-ftp">{{ t('Circuit bouclé en') }} <b class="num">{{ dur(c.timeSec) }}</b></div>
                <div class="muted num">
                  {{ t('{a} km, {b} m de montée, {c} km/h de moyenne,', { a: km(c.lengthM), b: c.gainM, c: speed(c.lengthM, c.timeSec) }) }}
                  {{ t('pentes ressenties {a} %', { a: c.feltPct }) }}
                </div>
              } @else {
                <div class="new-ftp">{{ t('Arrêté à') }} <b class="num">{{ km(c.distanceM) }}</b> {{ t('km sur {a}', { a: km(c.lengthM) }) }}</div>
                <div class="muted">{{ t("Le temps n'est retenu que si le circuit est terminé.") }}</div>
              }
            </div>
            <span class="spacer"></span>
            @if (isRecord()) {
              <span class="notice ok">{{ t('Nouveau record sur ce circuit !') }}</span>
            } @else if (best(); as b) {
              <span class="muted num">{{ t('Record : {a}', { a: dur(b.timeSec) }) }}</span>
            }
            @if (courseOf(c.courseId)?.winner; as w) {
              <span class="muted num winner">
                {{ t('Vainqueur : {a} ({b})', { a: dur(w.timeSec), b: w.rider }) }}
                @if (c.completed && c.timeSec !== null) {
                  {{ t(', écart +{a}', { a: dur(max0(c.timeSec - w.timeSec)) }) }}
                }
              </span>
            }
            @if (courseOf(c.courseId); as course) {
              <app-elevation-profile
                class="cprofile"
                [course]="course"
                [position]="c.completed ? null : c.distanceM"
                [height]="80"
              />
            }
          </section>
        }

        @if (s.testResult; as tr) {
          <section class="panel test" [class.invalid]="!tr.valid">
            @if (tr.valid) {
              <div>
                <div class="muted">
                  {{ t('{a} : {b} W', { a: tr.type === 'rampe' ? t('Meilleure minute') : t('Moyenne des 20 minutes'), b: tr.measured }) }}
                </div>
                <div class="new-ftp">{{ t('Nouvelle FTP :') }} <b class="num">{{ tr.ftp }} W</b>&nbsp;
                  <span class="muted">{{ t('(actuelle : {a} W)', { a: data.ftp() }) }}</span>
                </div>
              </div>
              <span class="spacer"></span>
              @if (applied()) {
                <span class="notice ok">{{ t('FTP mise à jour, zones recalculées.') }}</span>
              } @else {
                <button class="btn primary" (click)="applyFtp(tr.ftp, tr.type)">{{ t('Valider cette FTP') }}</button>
              }
            } @else {
              <div>
                <b>{{ t('Test non retenu') }}</b>
                <div class="muted">{{ t(tr.reason) }}</div>
              </div>
            }
          </section>
        }

        @if (s.summary; as sum) {
          <section class="stats">
            <div class="panel stat"><span>{{ t('Durée') }}</span><b class="num">{{ dur(sum.durationSec) }}</b></div>
            <div class="panel stat"><span>{{ t('Puissance moy.') }}</span><b class="num">{{ sum.avgPower }} W</b></div>
            <div class="panel stat"><span>{{ t('Normalisée') }}</span><b class="num">{{ sum.normalizedPower }} W</b></div>
            <div class="panel stat"><span>{{ t('IF') }}</span><b class="num">{{ dec(sum.intensityFactor) }}</b></div>
            <div class="panel stat"><span>{{ t('TSS') }}</span><b class="num">{{ sum.tss }}</b></div>
            <div class="panel stat"><span>{{ t('Cadence moy.') }}</span><b class="num">{{ t('{a} rpm', { a: sum.avgCadence ?? '—' }) }}</b></div>
            <div class="panel stat"><span>{{ t('FC moy. / max') }}</span>
              <b class="num">{{ sum.avgHr ?? '—' }} / {{ sum.maxHr ?? '—' }}</b></div>
            <div class="panel stat"><span>{{ t('Travail') }}</span><b class="num">{{ t('{a} kJ', { a: sum.workKj }) }}</b></div>
          </section>

          <section class="panel two">
            <div>
              <h3>{{ t('Temps par zone') }}</h3>
              <div class="zones">
                @for (z of zoneBars(); track z.zone) {
                  <div class="zrow">
                    <span class="zl">Z{{ z.zone }} {{ t(z.name) }}</span>
                    <span class="zbar"><i [style.width.%]="z.pct" [style.background]="z.color"></i></span>
                    <span class="num zt">{{ dur(z.seconds) }}</span>
                  </div>
                }
              </div>
            </div>
            <div>
              <h3>{{ t('Courbe') }}</h3>
              @if (points().length > 1) {
                <app-session-chart [points]="points()" />
              }
            </div>
          </section>
        }

        <section class="panel">
          <h3>{{ t("Comment c'était ?") }}</h3>
          <div class="feelings">
            @for (f of feelings; track f.value) {
              <button class="btn" [class.primary]="s.feeling === f.value" (click)="setFeeling(f.value)">
                {{ f.value }}. {{ t(f.label) }}
              </button>
            }
          </div>
          <label class="field">
            {{ t('Note (facultatif)') }}
            <textarea
              rows="2"
              [value]="s.note"
              (blur)="setNote($any($event.target).value)"
              [placeholder]="t('Jambes, fatigue, sommeil…')"
            ></textarea>
          </label>
        </section>

        @if (!fin()) {
          <div class="row">
            <span class="spacer"></span>
            <button class="btn danger small" (click)="remove()">
              {{ confirmDelete() ? t('Toucher encore pour supprimer') : t('Supprimer la séance') }}
            </button>
          </div>
        }
      </div>
    } @else if (notFound()) {
      <div class="page"><p class="notice error">{{ t('Séance introuvable.') }}</p></div>
    }
  `,
  styles: `
    h2 {
      font-size: 30px;
    }
    h3 {
      font-size: 20px;
      margin-bottom: 12px;
    }
    .test {
      display: flex;
      align-items: center;
      gap: 20px;
      border: 2px solid var(--accent);
    }
    .course {
      display: flex;
      align-items: center;
      gap: 20px;
      flex-wrap: wrap;
    }
    .winner {
      flex: 1 1 100%;
    }
    .cprofile {
      flex: 1 1 100%;
    }
    .course.record {
      border: 2px solid var(--ok);
    }
    .test.invalid {
      border-color: var(--line);
    }
    .new-ftp {
      font-size: 28px;
      margin-top: 4px;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
    }
    .stat {
      display: grid;
      gap: 4px;
      padding: 16px 18px;
    }
    .stat span {
      color: var(--muted);
      font-size: 16px;
    }
    .stat b {
      font-size: 32px;
    }
    .two {
      display: grid;
      grid-template-columns: 1fr 1.6fr;
      gap: 28px;
    }
    .zones {
      display: grid;
      gap: 8px;
    }
    .zrow {
      display: grid;
      grid-template-columns: 170px 1fr 64px;
      gap: 10px;
      align-items: center;
      font-size: 15px;
    }
    .zbar {
      height: 14px;
      background: var(--panel-2);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .zbar i {
      display: block;
      height: 100%;
    }
    .zt {
      text-align: right;
    }
    .feelings {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .feelings .btn {
      font-size: 17px;
    }
    @media (max-width: 700px) {
      h2 {
        font-size: 22px;
      }
      .row {
        flex-wrap: wrap;
      }
      .test {
        flex-wrap: wrap;
      }
      .new-ftp {
        font-size: 22px;
      }
      .stats {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .stat b {
        font-size: 24px;
      }
      .two {
        grid-template-columns: 1fr;
        gap: 20px;
      }
      .zrow {
        grid-template-columns: 130px 1fr 54px;
      }
      .feelings {
        grid-template-columns: 1fr;
        gap: 8px;
      }
    }
  `,
})
export class SessionPage implements OnInit {
  readonly t = inject(I18nService).t;
  readonly id = input.required<string>();
  readonly fin = input(false, { transform: (v: unknown) => v === '1' || v === true });

  readonly data = inject(DataService);
  private readonly device = inject(DeviceService);
  private readonly router = inject(Router);

  readonly session = signal<Session | null>(null);
  readonly points = signal<SessionPoint[]>([]);
  readonly notFound = signal(false);
  readonly copied = signal(false);
  readonly applied = signal(false);
  readonly confirmDelete = signal(false);
  readonly feelings = FEELINGS;

  readonly dur = formatDuration;
  readonly dec = (v: number) => formatDecimal(v);
  readonly date = formatDateTime;
  readonly km = (m: number) => formatDecimal(m / 1000, 1);
  readonly speed = (m: number, sec: number) => formatDecimal((m / sec) * 3.6, 1);
  private readonly allSessions = signal<Session[]>([]);
  readonly courseOf = (id: string) => this.data.findAnyCourse(id) ?? null;
  readonly max0 = (v: number) => Math.max(0, v);

  /** Meilleur passage terminé de ce circuit au même réglage des pentes. */
  readonly best = computed(() => {
    const c = this.session()?.course;
    return c ? (courseRecords(this.allSessions(), c.courseId, c.feltPct)[0] ?? null) : null;
  });
  readonly isRecord = computed(() => {
    const s = this.session();
    const b = this.best();
    if (!s?.course?.completed || !b) return false;
    return b.sessionId === s.id && courseRecords(this.allSessions(), s.course.courseId, s.course.feltPct).length > 1;
  });

  readonly zoneBars = computed(() => {
    const zones = this.session()?.summary?.zones ?? [];
    const max = Math.max(1, ...zones.map((z) => z.seconds));
    return zones.map((z) => ({ ...z, ...ZONES[z.zone - 1], pct: (z.seconds / max) * 100 }));
  });

  async ngOnInit(): Promise<void> {
    const s = await this.data.getSession(this.id());
    if (!s) {
      this.notFound.set(true);
      return;
    }
    this.session.set(s);
    this.applied.set(!!s.testResult && this.data.ftp() === s.testResult.ftp && !this.fin());
    this.points.set(await this.data.getPoints(s.id));
    if (s.course) this.allSessions.set(await this.data.listDoneSessions());
  }

  private async save(patch: Partial<Session>): Promise<void> {
    const s = this.session();
    if (!s) return;
    const next = { ...s, ...patch };
    this.session.set(next);
    await this.data.saveSession(next);
  }

  setFeeling(v: number): Promise<void> {
    return this.save({ feeling: v });
  }

  setNote(v: string): Promise<void> {
    return this.save({ note: v });
  }

  async applyFtp(ftp: number, type: 'rampe' | '20min'): Promise<void> {
    await this.data.setFtp(ftp, type);
    this.applied.set(true);
  }

  /** Fichier FIT de la séance, à importer sur Strava, Garmin Connect ou intervals.icu. */
  async exportFit(): Promise<void> {
    const s = this.session();
    if (!s) return;
    const points = this.points().length ? this.points() : await this.data.getPoints(s.id);
    const course = s.course ? this.data.findAnyCourse(s.course.courseId) : undefined;
    const bytes = sessionToFit(s, points, course ? { elevationAt: (d) => elevationAt(course, d) } : {});
    await this.device.shareFile(fitFileName(s), bytes, 'application/vnd.ant.fit', this.t('Séance Gruppetto'));
  }

  async copy(): Promise<void> {
    const s = this.session();
    if (!s) return;
    const monthAgo = new Date(new Date(s.startedAt).getTime() - 30 * 24 * 3600 * 1000).toISOString();
    const text = exportSessionForClaude(s, {
      previousWeek: await this.data.previousWeek(s.startedAt),
      ftp30DaysAgo: this.data.ftpAt(monthAgo),
      userContext: this.data.claudeContext(),
      workout: this.data.findAnyWorkout(s.workoutId),
      program: this.programContext(s),
      courseBest: this.courseBest(s),
    });
    await this.device.copy(text);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2500);
  }

  private courseBest(s: Session) {
    if (!s.course) return undefined;
    const records = courseRecords(this.allSessions(), s.course.courseId, s.course.feltPct);
    return records.length ? { timeSec: records[0].timeSec, count: records.length } : undefined;
  }

  /** Avancement du programme pour l'export (si la séance en fait partie). */
  private programContext(s: Session) {
    if (!s.program) return undefined;
    const p = this.data.findProgram(s.program.programId);
    if (!p) return undefined;
    const progress = this.data.progress();
    const completion =
      progress && progress.programId === p.id ? programCompletion(p, progress) : { done: 0, total: 0 };
    return {
      name: p.name,
      week: s.program.week + 1,
      weeks: p.weeks.length,
      slot: s.program.slot + 1,
      slots: p.weeks[s.program.week]?.workoutIds.length ?? 0,
      done: completion.done,
      total: completion.total || p.weeks.reduce((a, w) => a + w.workoutIds.length, 0),
    };
  }

  async done(): Promise<void> {
    await this.router.navigateByUrl('/', { replaceUrl: true });
  }

  async remove(): Promise<void> {
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      setTimeout(() => this.confirmDelete.set(false), 3000);
      return;
    }
    await this.data.deleteSession(this.id());
    await this.router.navigateByUrl('/historique', { replaceUrl: true });
  }
}

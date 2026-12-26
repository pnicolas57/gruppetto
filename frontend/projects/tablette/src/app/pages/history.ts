import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session, feelingLabel, formatDateTime, formatDuration } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

@Component({
  selector: 'app-history',
  imports: [TopBar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Historique')" />
    <div class="page">
      <section class="week">
        <div class="panel"><span>{{ t('7 derniers jours') }}</span><b class="num">{{ t('{a} séance(s)', { a: week().count }) }}</b></div>
        <div class="panel"><span>{{ t('Temps') }}</span><b class="num">{{ dur(week().seconds) }}</b></div>
        <div class="panel"><span>{{ t('TSS cumulé') }}</span><b class="num">{{ week().tss }}</b></div>
        <div class="panel"><span>{{ t('FTP') }}</span><b class="num">{{ data.ftp() }} W</b></div>
      </section>

      @if (loaded() && sessions().length === 0) {
        <p class="muted">{{ t("Aucune séance pour l'instant. La première est la plus importante !") }}</p>
      }
      <ul class="list">
        @for (s of sessions(); track s.id) {
          <li>
            <a class="item" [routerLink]="['/seance', s.id]">
              <div>
                <div class="name">
                  {{ t(s.workoutName) }}
                  @if (s.category === 'test') {
                    <span class="tag">{{ t('test') }}</span>
                  } @else if (s.course; as c) {
                    <span class="tag">{{ c.completed ? t('circuit') : t('circuit non terminé') }}</span>
                  }
                </div>
                <div class="muted">{{ date(s.startedAt) }}</div>
              </div>
              <span class="spacer"></span>
              <span class="num cell">{{ dur(s.summary?.durationSec ?? 0) }}</span>
              <span class="num cell">{{ s.summary?.avgPower ?? '—' }} W</span>
              <span class="num cell">{{ t('TSS {a}', { a: s.summary?.tss ?? '—' }) }}</span>
              <span class="cell feeling muted">{{ feeling(s.feeling) }}</span>
            </a>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    .week {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      margin-bottom: 20px;
    }
    .week .panel {
      display: grid;
      gap: 4px;
    }
    .week span {
      color: var(--muted);
      font-size: 16px;
    }
    .week b {
      font-size: 30px;
    }
    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 24px;
      background: var(--panel);
      border-radius: var(--radius);
      padding: 16px 22px;
      text-decoration: none;
      color: var(--text);
    }
    .item:active {
      filter: brightness(1.25);
    }
    .name {
      font-size: 22px;
      font-weight: 600;
    }
    .spacer {
      flex: 1;
    }
    .cell {
      min-width: 90px;
      text-align: right;
    }
    .feeling {
      min-width: 120px;
    }
    @media (max-width: 700px) {
      .week {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .week b {
        font-size: 22px;
      }
      .item {
        flex-wrap: wrap;
        gap: 6px 16px;
        padding: 14px 16px;
      }
      .item > div:first-child {
        flex-basis: 100%;
      }
      .spacer {
        display: none;
      }
      .cell {
        min-width: 0;
        text-align: left;
      }
      .name {
        font-size: 19px;
      }
    }
  `,
})
export class HistoryPage implements OnInit {
  readonly t = inject(I18nService).t;
  readonly data = inject(DataService);
  readonly sessions = signal<Session[]>([]);
  readonly loaded = signal(false);
  readonly dur = formatDuration;
  readonly date = formatDateTime;
  readonly feeling = (v: number | null) => (v ? `${v}/5 ${feelingLabel(v)}` : '');

  readonly week = computed(() => {
    const since = Date.now() - 7 * 24 * 3600 * 1000;
    const w = this.sessions().filter((s) => new Date(s.startedAt).getTime() >= since);
    return {
      count: w.length,
      seconds: w.reduce((a, s) => a + (s.summary?.durationSec ?? 0), 0),
      tss: w.reduce((a, s) => a + (s.summary?.tss ?? 0), 0),
    };
  });

  async ngOnInit(): Promise<void> {
    this.sessions.set(await this.data.listDoneSessions());
    this.loaded.set(true);
  }
}

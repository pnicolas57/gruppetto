import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Program, SlotRef, Workout } from '@gruppetto/core';
import { DataService } from './data.service';
import { PlayerService } from './player.service';

/** Lancement des séances d'un programme. */
@Injectable({ providedIn: 'root' })
export class ProgramsService {
  private readonly data = inject(DataService);
  private readonly player = inject(PlayerService);
  private readonly router = inject(Router);

  slotWorkout(p: Program, ref: SlotRef): Workout | undefined {
    const id = p.weeks[ref.week]?.workoutIds[ref.slot];
    return id ? this.data.findAnyWorkout(id) : undefined;
  }

  async startSlot(p: Program, ref: SlotRef): Promise<void> {
    const w = this.slotWorkout(p, ref);
    if (!w) return;
    await this.player.start(w, { programId: p.id, programName: p.name, week: ref.week, slot: ref.slot });
    await this.router.navigateByUrl('/effort');
  }
}

import { Injectable } from '@angular/core';
import type { Beep } from '@gruppetto/core';

/**
 * Bips de décompte avant les changements d'intervalle, joués avec Web Audio (aucun fichier son).
 * Le son suit le volume de l'appareil. Le contexte audio est créé au premier appui (Démarrer, Essayer),
 * comme l'exigent les navigateurs.
 */
@Injectable({ providedIn: 'root' })
export class BeepService {
  private ctx: AudioContext | null = null;

  /** À appeler depuis un appui de l'utilisateur, pour autoriser le son. */
  unlock(): void {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  play(kind: Beep): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime + 0.01;
    const length = kind === 'long' ? 0.45 : 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = kind === 'long' ? 1320 : 880;
    // Attaque et relâche courtes pour éviter les claquements.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.25, t + 0.01);
    gain.gain.setValueAtTime(0.25, t + length - 0.03);
    gain.gain.linearRampToValueAtTime(0, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
}

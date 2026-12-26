import { Injectable, signal } from '@angular/core';
import { Lang, detectLang, formatDecimal, isLang, setLang, tr, trLabel } from '@gruppetto/core';

/**
 * Langue de l'interface (français, anglais, allemand). t('Démarrer') renvoie le texte dans la langue
 * choisie ; les écrans qui l'appellent se redessinent dès que la langue change.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<Lang>('fr');

  /** Langue enregistrée, sinon celle de l'appareil. */
  init(saved: string | undefined): void {
    this.apply(isLang(saved) ? saved : detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]));
  }

  /** Change la langue (l'enregistrement est fait par DataService.setLang). */
  apply(lang: Lang): void {
    setLang(lang);
    this.lang.set(lang);
    document.documentElement.lang = lang;
  }

  /** Texte traduit (le français sert de clé). */
  readonly t = (fr: string | null | undefined, params?: Record<string, string | number | null | undefined>): string => tr(fr, params, this.lang());

  /** Libellé d'étape de séance, éventuellement composé. */
  readonly label = (fr: string | null | undefined): string => trLabel(fr, this.lang());

  /** Nombre décimal dans le format de la langue (virgule ou point). */
  readonly dec = (v: number, digits = 1): string => {
    this.lang();
    return formatDecimal(v, digits);
  };
}

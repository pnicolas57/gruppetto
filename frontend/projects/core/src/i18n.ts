/**
 * Langues de l'appli. Le texte français sert de clé : tr('Démarrer') renvoie « Démarrer », « Start » ou
 * « Starten » selon la langue courante. Un test vérifie que chaque texte a sa traduction anglaise et
 * allemande (dictionnaires i18n-en.ts et i18n-de.ts).
 */
import { DE } from './i18n-de';
import { EN } from './i18n-en';

export type Lang = 'fr' | 'en' | 'de';

export const LANGS: readonly { id: Lang; label: string }[] = [
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
];

export const DICTIONARIES: Record<Exclude<Lang, 'fr'>, Record<string, string>> = { en: EN, de: DE };

let current: Lang = 'fr';

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

export function isLang(v: unknown): v is Lang {
  return v === 'fr' || v === 'en' || v === 'de';
}

/** Langue proposée au premier lancement, d'après celle de l'appareil (anglais par défaut). */
export function detectLang(tags: readonly string[]): Lang {
  for (const tag of tags) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (base === 'fr' || base === 'de' || base === 'en') return base;
  }
  return 'en';
}

const NUMBER = /\d+(?:[.,]\d+)?/g;

/**
 * Traduit un texte français et remplace les {paramètres}. Sans traduction exacte, les nombres sont
 * remplacés par {0}, {1}… pour retrouver un modèle (« Palier 3 » → « Palier {0} »). Sans traduction du
 * tout, le français est gardé.
 */
export function tr(
  fr: string | null | undefined,
  params?: Record<string, string | number | null | undefined>,
  lang: Lang = current,
): string {
  if (!fr) return '';
  let text = fr;
  if (lang !== 'fr') {
    const dict = DICTIONARIES[lang];
    if (dict[fr] !== undefined) {
      text = dict[fr];
    } else {
      const nums: string[] = [];
      const key = fr.replace(NUMBER, (n) => `{${nums.push(n) - 1}}`);
      if (nums.length && dict[key] !== undefined) {
        text = dict[key].replace(/\{(\d+)\}/g, (m, i: string) => {
          const n = nums[Number(i)];
          return n === undefined ? m : lang === 'en' ? n.replace(',', '.') : n.replace('.', ',');
        });
      }
    }
  }
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k] ?? '') : m));
}

/** Libellé d'étape composé (« Série 2/3 · Effort ») : chaque partie est traduite séparément. */
export function trLabel(label: string | null | undefined, lang: Lang = current): string {
  if (!label) return '';
  return label
    .split(' · ')
    .map((part) => tr(part, undefined, lang))
    .join(' · ');
}

/** Locale pour Intl (dates, nombres). */
export function locale(lang: Lang = current): string {
  return lang === 'fr' ? 'fr-FR' : lang === 'de' ? 'de-DE' : 'en-GB';
}

/** Séparateur décimal de la langue : virgule en français et en allemand, point en anglais. */
export function decimalSeparator(lang: Lang = current): string {
  return lang === 'en' ? '.' : ',';
}

/**
 * Marque un texte à traduire plus tard, à l'affichage (listes d'options, messages stockés). Ne change
 * rien au texte ; sert au test qui vérifie que chaque texte a sa traduction.
 */
export function _t(fr: string): string {
  return fr;
}

/** Vrai si le texte a une traduction dans la langue (directe ou par modèle à nombres). */
export function hasTranslation(fr: string, lang: Exclude<Lang, 'fr'>): boolean {
  const dict = DICTIONARIES[lang];
  if (dict[fr] !== undefined) return true;
  let found = false;
  const key = fr.replace(NUMBER, () => {
    found = true;
    return '{#}';
  });
  if (!found) return false;
  let i = 0;
  return dict[key.replace(/\{#\}/g, () => `{${i++}}`)] !== undefined;
}

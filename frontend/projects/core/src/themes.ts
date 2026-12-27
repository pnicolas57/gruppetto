/**
 * Thèmes au format JSON « gruppetto-theme » (version 1).
 *
 * Les six thèmes livrés sont décrits dans ce format (themes-builtin.ts) et l'appli construit tous
 * les thèmes, livrés ou importés, à partir de lui : ce qu'un thème livré sait faire, un fichier
 * importé le peut aussi. Pas de CSS libre, pas de lien, pas d'image : seulement des couleurs, des
 * nombres bornés et des choix dans des listes fermées.
 */
import { tr } from './i18n';

export const THEME_FORMAT = 'gruppetto-theme';
export const THEME_VERSION = 1;

/** Polices incluses dans l'appli (hors ligne), avec leur pile CSS. */
export const THEME_FONTS: Readonly<Record<string, string>> = {
  Archivo: "'Archivo Variable', 'Archivo', system-ui, sans-serif",
  'Sofia Sans': "'Sofia Sans', system-ui, sans-serif",
  'Sofia Sans Extra Condensed': "'Sofia Sans Extra Condensed', 'Sofia Sans', system-ui, sans-serif",
  Rubik: "'Rubik Variable', system-ui, sans-serif",
  Saira: "'Saira Variable', system-ui, sans-serif",
  Barlow: "'Barlow', system-ui, sans-serif",
  'Big Shoulders Display': "'Big Shoulders Display Variable', 'Barlow', system-ui, sans-serif",
  'Fira Sans Condensed': "'Fira Sans Condensed', system-ui, sans-serif",
};

/** Polices à largeur variable (numberWidth et headingWidth n'ont d'effet que sur elles). */
export const VARIABLE_WIDTH_FONTS = ['Archivo', 'Saira'];

/** Couleurs obligatoires. */
export const REQUIRED_COLORS = [
  'background',
  'panel',
  'panelAlt',
  'line',
  'text',
  'muted',
  'accent',
  'accentText',
  'sign',
  'signText',
  'danger',
  'dangerText',
] as const;

/** Couleurs facultatives (déduites des obligatoires si absentes). */
export const OPTIONAL_COLORS = [
  'panelBorder',
  'signMuted',
  'highlight',
  'ok',
  'warn',
  'noticeBackground',
  'noticeText',
  'errorBackground',
  'errorText',
  'successBackground',
  'successText',
  'profileBackground',
  'profileDone',
  'profileRest',
  'profileMarker',
  'cursor',
  'doneOverlay',
  'chartBackground',
  'chartPower',
  'chartTarget',
  'chartHeartRate',
  'dial',
  'dialTrack',
  'offTarget',
  'tileCap',
  'tileBorder',
  'buttonBackground',
  'buttonBorder',
  'inputBackground',
  'inputBorder',
  'pinHole',
  'pinRing',
  'trackLine1',
  'trackLine2',
  'trackLine3',
  'contourLines',
] as const;

export type RequiredColor = (typeof REQUIRED_COLORS)[number];
export type OptionalColor = (typeof OPTIONAL_COLORS)[number];
export type ThemeColorKey = RequiredColor | OptionalColor;

/** Options de style, chacune avec ses valeurs permises (la première est la valeur par défaut). */
export const THEME_STYLE_OPTIONS = {
  surfaces: ['cards', 'rules'],
  buttons: ['filled', 'outline'],
  press: ['brighten', 'fill'],
  spacing: ['normal', 'roomy'],
  sign: ['panel', 'oval'],
  signCap: ['color', 'ink'],
  signDecor: ['none', 'pins', 'track'],
  grade: ['panel', 'dial', 'bornes'],
  profile: ['ski', 'hatch', 'twotone', 'hypso'],
  pattern: ['none', 'contours'],
} as const;

export type ThemeStyleKey = keyof typeof THEME_STYLE_OPTIONS;
export type ThemeStyle = { [K in ThemeStyleKey]: (typeof THEME_STYLE_OPTIONS)[K][number] };

/** Dimensions : [min, max, défaut]. `null` en défaut = déduit d'une autre valeur. */
export const THEME_SHAPE_RANGES = {
  radius: [0, 40, 0],
  buttonRadius: [0, 999, null],
  tagRadius: [0, 999, null],
  borderWidth: [0, 4, 1],
  capSize: [0, 16, 14],
  tileCap: [0, 12, 0],
  tileBorder: [0, 4, 0],
  cutSize: [0, 24, 0],
  buttonBorderWidth: [0, 4, 2],
  inputBorderWidth: [1, 3, 2],
} as const satisfies Record<string, readonly [number, number, number | null]>;

export type ThemeShapeKey = keyof typeof THEME_SHAPE_RANGES;

export const THEME_TYPE_RANGES = {
  numberWidth: [50, 100, 100],
  headingWidth: [50, 100, 100],
  headingWeight: [600, 900, 800],
  numberScale: [0.6, 1.2, 1],
} as const satisfies Record<string, readonly [number, number, number]>;

export type ThemeTypeNumberKey = keyof typeof THEME_TYPE_RANGES;

/** Thème tel qu'écrit dans un fichier (seules les couleurs obligatoires et le nom sont exigés). */
export interface ThemeDoc {
  format: typeof THEME_FORMAT;
  version: number;
  name: string;
  description?: string;
  mode: 'dark' | 'light';
  colors: Record<RequiredColor, string> & Partial<Record<OptionalColor, string>>;
  shape?: Partial<Record<ThemeShapeKey, number>>;
  type?: { body?: string; numbers?: string } & Partial<Record<ThemeTypeNumberKey, number>>;
  style?: Partial<ThemeStyle>;
  /** Trois couleurs pour l'aperçu dans les réglages (par défaut : fond, panneau d'effort, danger). */
  swatches?: [string, string, string];
}

/** Thème complet, toutes valeurs connues. */
export interface ResolvedTheme {
  name: string;
  description: string;
  mode: 'dark' | 'light';
  colors: Record<ThemeColorKey, string>;
  shape: Record<ThemeShapeKey, number>;
  type: { body: string; numbers: string } & Record<ThemeTypeNumberKey, number>;
  style: ThemeStyle;
  swatches: [string, string, string];
}

// --- Couleurs ---------------------------------------------------------------------------------

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+|1\.0+)\s*)?\)$/;

/** Couleur acceptée : #rgb, #rrggbb, #rrggbbaa, rgb(), rgba() ou « transparent ». */
export function isThemeColor(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  if (v === 'transparent' || HEX.test(v)) return true;
  const m = RGB.exec(v);
  return !!m && [m[1], m[2], m[3]].every((x) => Number(x) <= 255);
}

/** Composantes [r, g, b, a] (0–255, a 0–1) ; null si la couleur n'est pas reconnue. */
export function parseColor(v: string): [number, number, number, number] | null {
  if (v === 'transparent') return [0, 0, 0, 0];
  if (HEX.test(v)) {
    let h = v.slice(1);
    if (h.length === 3) h = [...h].map((c) => c + c).join('');
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const m = RGB.exec(v);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

const hex2 = (n: number) =>
  Math.round(Math.min(255, Math.max(0, n)))
    .toString(16)
    .padStart(2, '0');

/** Mélange de deux couleurs opaques (t = 0 → a, t = 1 → b). */
export function mixColors(a: string, b: string, t: number): string {
  const x = parseColor(a) ?? [0, 0, 0, 1];
  const y = parseColor(b) ?? [0, 0, 0, 1];
  return '#' + [0, 1, 2].map((i) => hex2(x[i] + (y[i] - x[i]) * t)).join('');
}

function withAlpha(c: string, a: number): string {
  const x = parseColor(c) ?? [0, 0, 0, 1];
  return `rgba(${x[0]}, ${x[1]}, ${x[2]}, ${a})`;
}

/** Luminance relative (WCAG 2). */
export function luminance(c: string): number {
  const x = parseColor(c) ?? [0, 0, 0, 1];
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(x[0]) + 0.7152 * lin(x[1]) + 0.0722 * lin(x[2]);
}

/** Rapport de contraste WCAG entre deux couleurs opaques (1 à 21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const isOpaque = (c: string) => (parseColor(c)?.[3] ?? 0) >= 1;

// --- Résolution -----------------------------------------------------------------------------

const MODE_DEFAULTS = {
  dark: {
    ok: '#7fd18b',
    warn: '#f2b84b',
    noticeBackground: '#5a4a22',
    noticeText: '#fbecc4',
    errorBackground: '#6a2321',
    errorText: '#ffe1df',
    successBackground: '#2d5235',
    successText: '#dcf5e0',
    chartHeartRate: '#ff8a80',
  },
  light: {
    ok: '#1e6b3a',
    warn: '#8a5300',
    noticeBackground: '#f6ecc8',
    noticeText: '#4a3500',
    errorBackground: '#f8dcda',
    errorText: '#7a1414',
    successBackground: '#dceedf',
    successText: '#154a28',
    chartHeartRate: '#c62828',
  },
} as const;

/** Complète les couleurs facultatives à partir des obligatoires. */
function resolveColors(doc: ThemeDoc, style: ThemeStyle): Record<ThemeColorKey, string> {
  const c = doc.colors;
  const m = MODE_DEFAULTS[doc.mode];
  const pick = (k: OptionalColor, fallback: () => string) => c[k] ?? fallback();
  const out = { ...c } as Record<ThemeColorKey, string>;
  out.panelBorder = pick('panelBorder', () => 'transparent');
  out.signMuted = pick('signMuted', () => mixColors(c.signText, c.sign, 0.2));
  out.highlight = pick('highlight', () => c.accent);
  for (const k of Object.keys(m) as (keyof typeof m)[]) out[k] = pick(k, () => m[k]);
  out.profileBackground = pick('profileBackground', () => c.sign);
  out.profileDone = pick('profileDone', () => c.signText);
  out.profileRest = pick('profileRest', () => mixColors(c.signText, c.sign, 0.5));
  out.profileMarker = pick('profileMarker', () => c.danger);
  out.cursor = pick('cursor', () => c.signText);
  out.doneOverlay = pick('doneOverlay', () =>
    doc.mode === 'dark' ? withAlpha(c.background, 0.45) : withAlpha(c.text, 0.12),
  );
  out.chartBackground = pick('chartBackground', () => mixColors(c.background, c.panel, 0.4));
  out.chartPower = pick('chartPower', () => c.text);
  out.chartTarget = pick('chartTarget', () => mixColors(c.muted, c.background, 0.35));
  out.dial = pick('dial', () => c.danger);
  out.dialTrack = pick('dialTrack', () => mixColors(c.signText, c.sign, 0.78));
  out.offTarget = pick('offTarget', () => (luminance(c.sign) > 0.4 ? '#a35f00' : '#ffd166'));
  out.tileCap = pick('tileCap', () => c.sign);
  out.tileBorder = pick('tileBorder', () => out.panelBorder);
  out.buttonBackground = pick('buttonBackground', () => (style.buttons === 'outline' ? 'transparent' : c.panelAlt));
  out.buttonBorder = pick('buttonBorder', () => (style.buttons === 'outline' ? c.text : 'transparent'));
  out.inputBackground = pick('inputBackground', () => c.panelAlt);
  out.inputBorder = pick('inputBorder', () => c.line);
  out.pinHole = pick('pinHole', () => c.background);
  out.pinRing = pick('pinRing', () => mixColors(c.sign, c.background, 0.3));
  out.trackLine1 = pick('trackLine1', () => '#2f6fb5');
  out.trackLine2 = pick('trackLine2', () => '#1a1a1a');
  out.trackLine3 = pick('trackLine3', () => '#cf2e2e');
  out.contourLines = pick('contourLines', () => c.muted);
  return out;
}

/** Thème complet à partir d'un document déjà validé. */
export function resolveTheme(doc: ThemeDoc): ResolvedTheme {
  const style = Object.fromEntries(
    (Object.keys(THEME_STYLE_OPTIONS) as ThemeStyleKey[]).map((k) => [k, doc.style?.[k] ?? THEME_STYLE_OPTIONS[k][0]]),
  ) as ThemeStyle;
  const s = doc.shape ?? {};
  const radius = s.radius ?? 0;
  const shape = Object.fromEntries(
    (Object.keys(THEME_SHAPE_RANGES) as ThemeShapeKey[]).map((k) => [k, s[k] ?? THEME_SHAPE_RANGES[k][2] ?? radius]),
  ) as Record<ThemeShapeKey, number>;
  const t = doc.type ?? {};
  const type = {
    body: t.body ?? 'Archivo',
    numbers: t.numbers ?? t.body ?? 'Archivo',
    ...(Object.fromEntries(
      (Object.keys(THEME_TYPE_RANGES) as ThemeTypeNumberKey[]).map((k) => [k, t[k] ?? THEME_TYPE_RANGES[k][2]]),
    ) as Record<ThemeTypeNumberKey, number>),
  };
  const colors = resolveColors(doc, style);
  return {
    name: doc.name,
    description: doc.description ?? '',
    mode: doc.mode,
    colors,
    shape,
    type,
    style,
    swatches: doc.swatches ?? [colors.background, colors.sign, colors.danger],
  };
}

// --- Variables CSS ----------------------------------------------------------------------------

const px = (n: number) => `${n}px`;
const line = (w: number, c: string) => (w === 0 ? '0 solid transparent' : `${w}px solid ${c}`);

function contoursImage(color: string): string {
  const stroke = encodeURIComponent(color);
  return (
    `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='400' viewBox='0 0 640 400'%3E` +
    `%3Cg fill='none' stroke='${stroke}' stroke-width='1.5' opacity='0.35'%3E` +
    `%3Cpath d='M-10 60C100 30 180 90 280 60S450 20 650 55'/%3E%3Cpath d='M-10 95C110 65 190 125 290 95S460 55 650 90'/%3E` +
    `%3Cpath d='M-10 310C90 280 210 350 320 320S500 280 650 320'/%3E%3Cpath d='M-10 345C100 315 220 385 330 355S510 315 650 355'/%3E` +
    `%3C/g%3E%3C/svg%3E")`
  );
}

function clipPath(cut: number): string {
  if (cut <= 0) return 'none';
  const c = px(cut);
  return `polygon(${c} 0, calc(100% - ${c}) 0, 100% ${c}, 100% calc(100% - ${c}), calc(100% - ${c}) 100%, ${c} 100%, 0 calc(100% - ${c}), 0 ${c})`;
}

/** Variables CSS d'un thème (appliquées sur l'élément racine). */
export function themeVars(t: ResolvedTheme): Record<string, string> {
  const c = t.colors;
  const s = t.shape;
  return {
    '--bg': c.background,
    '--panel': c.panel,
    '--panel-2': c.panelAlt,
    '--panel-border': c.panelBorder,
    '--line': c.line,
    '--text': c.text,
    '--muted': c.muted,
    '--accent': c.accent,
    '--accent-ink': c.accentText,
    '--highlight': c.highlight,
    '--sign': c.sign,
    '--sign-ink': c.signText,
    '--sign-muted': c.signMuted,
    '--ok': c.ok,
    '--warn': c.warn,
    '--danger': c.danger,
    '--danger-ink': c.dangerText,
    '--note-bg': c.noticeBackground,
    '--note-ink': c.noticeText,
    '--err-bg': c.errorBackground,
    '--err-ink': c.errorText,
    '--okbox-bg': c.successBackground,
    '--okbox-ink': c.successText,
    '--profile-bg': c.profileBackground,
    '--done-overlay': c.doneOverlay,
    '--cursor': c.cursor,
    '--chart-bg': c.chartBackground,
    '--chart-power': c.chartPower,
    '--chart-target': c.chartTarget,
    '--chart-hr': c.chartHeartRate,
    '--tile-top': line(s.tileCap, c.tileCap),
    '--tile-border': line(s.tileBorder, c.tileBorder),
    '--radius': px(s.radius),
    '--radius-btn': px(s.buttonRadius),
    '--radius-pill': px(s.tagRadius),
    '--panel-border-width': px(s.borderWidth),
    '--cap-size': px(s.capSize),
    '--clip': clipPath(s.cutSize),
    '--bg-image': t.style.pattern === 'contours' ? contoursImage(c.contourLines) : 'none',
    '--sign-shadow':
      t.style.signDecor === 'track'
        ? `inset 0 0 0 8px ${c.trackLine1}, inset 0 0 0 16px ${c.background}, inset 0 0 0 19px ${c.trackLine2}, ` +
          `inset 0 0 0 26px ${c.background}, inset 0 0 0 29px ${c.trackLine3}`
        : 'none',
    '--prof-done': c.profileDone,
    '--prof-rest': c.profileRest,
    '--prof-marker': c.profileMarker,
    '--dial': c.dial,
    '--dial-track': c.dialTrack,
    '--fig-scale': String(t.type.numberScale),
    '--off': c.offTarget,
    '--btn-bg': c.buttonBackground,
    '--btn-border-color': c.buttonBorder,
    '--btn-border-width': px(s.buttonBorderWidth),
    '--input-bg': c.inputBackground,
    '--input-border': c.inputBorder,
    '--input-border-width': px(s.inputBorderWidth),
    '--pin-hole': c.pinHole,
    '--pin-ring': c.pinRing,
    '--font-body': THEME_FONTS[t.type.body],
    '--font-num': THEME_FONTS[t.type.numbers],
    '--num-stretch': `${t.type.numberWidth}%`,
    '--head-stretch': `${t.type.headingWidth}%`,
    '--head-weight': String(t.type.headingWeight),
    'color-scheme': t.mode,
  };
}

/** Attributs data-* posés sur l'élément racine (règles de style de styles.scss). */
export function themeAttrs(t: ResolvedTheme): Record<string, string> {
  const s = t.style;
  return {
    surfaces: s.surfaces,
    buttons: s.buttons,
    press: s.press,
    spacing: s.spacing,
    sign: s.sign,
    signCap: s.signCap,
    signDecor: s.signDecor,
    grade: s.grade,
    profile: s.profile,
  };
}

// --- Validation -------------------------------------------------------------------------------

export interface ThemeCheck {
  doc: ThemeDoc | null;
  errors: string[];
  warnings: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Extrait le premier objet JSON d'un texte (l'IA entoure souvent le fichier d'explications ou de ```). */
export function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    /* on cherche un bloc */
  }
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no-json');
  return JSON.parse(t.slice(start, end + 1));
}

/**
 * Vérifie un thème importé et le normalise. Les clés inconnues sont ignorées (avertissement) ;
 * une valeur hors limites ou un contraste insuffisant pour l'effort est une erreur.
 */
export function validateTheme(input: unknown): ThemeCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw = input;
  if (typeof raw === 'string') {
    try {
      raw = extractJson(raw);
    } catch {
      return { doc: null, errors: [tr("Ce texte ne contient pas de fichier de thème lisible (JSON).")], warnings };
    }
  }
  if (!isObj(raw)) return { doc: null, errors: [tr("Ce texte ne contient pas de fichier de thème lisible (JSON).")], warnings };
  if (raw['format'] !== THEME_FORMAT) errors.push(tr('Le champ « format » doit valoir « {f} ».', { f: THEME_FORMAT }));
  if (raw['version'] !== THEME_VERSION) errors.push(tr('Version de format non prise en charge (attendue : {v}).', { v: THEME_VERSION }));
  const known = ['format', 'version', 'name', 'description', 'mode', 'colors', 'shape', 'type', 'style', 'swatches'];
  for (const k of Object.keys(raw)) if (!known.includes(k)) warnings.push(tr('Champ inconnu ignoré : {k}.', { k }));

  const name = typeof raw['name'] === 'string' ? raw['name'].trim() : '';
  if (!name) errors.push(tr('Donne un nom au thème (champ « name »).'));
  else if (name.length > 40) errors.push(tr('Le nom du thème ne doit pas dépasser 40 caractères.'));
  const description = typeof raw['description'] === 'string' ? raw['description'].trim().slice(0, 200) : undefined;
  const mode = raw['mode'];
  if (mode !== 'dark' && mode !== 'light') errors.push(tr('Le champ « mode » doit valoir « dark » ou « light ».'));

  const colors: Record<string, string> = {};
  const rc = isObj(raw['colors']) ? raw['colors'] : {};
  if (!isObj(raw['colors'])) errors.push(tr('Le bloc « colors » manque.'));
  for (const k of REQUIRED_COLORS) {
    if (rc[k] === undefined) errors.push(tr('Couleur obligatoire manquante : {k}.', { k }));
    else if (!isThemeColor(rc[k])) errors.push(tr('Couleur invalide pour {k} : utilise #rrggbb.', { k }));
    else colors[k] = rc[k] as string;
  }
  for (const k of Object.keys(rc)) {
    if ((REQUIRED_COLORS as readonly string[]).includes(k)) continue;
    if (!(OPTIONAL_COLORS as readonly string[]).includes(k)) warnings.push(tr('Couleur inconnue ignorée : {k}.', { k }));
    else if (!isThemeColor(rc[k])) errors.push(tr('Couleur invalide pour {k} : utilise #rrggbb.', { k }));
    else colors[k] = rc[k] as string;
  }

  const numbers = <K extends string>(
    block: string,
    ranges: Record<K, readonly [number, number, number | null]>,
  ): Partial<Record<K, number>> => {
    const out: Partial<Record<K, number>> = {};
    const src = raw as Record<string, unknown>;
    if (src[block] === undefined) return out;
    if (!isObj(src[block])) {
      errors.push(tr('Le bloc « {b} » doit être un objet.', { b: block }));
      return out;
    }
    const b = src[block] as Record<string, unknown>;
    for (const [k, v] of Object.entries(b)) {
      if (block === 'type' && (k === 'body' || k === 'numbers')) continue;
      if (!(k in ranges)) {
        warnings.push(tr('Champ inconnu ignoré : {k}.', { k: `${block}.${k}` }));
        continue;
      }
      const [min, max] = ranges[k as K];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
        errors.push(tr('{k} doit être un nombre entre {min} et {max}.', { k: `${block}.${k}`, min, max }));
      } else out[k as K] = v;
    }
    return out;
  };
  const shape = numbers('shape', THEME_SHAPE_RANGES);
  const typeNums = numbers('type', THEME_TYPE_RANGES);
  const type: ThemeDoc['type'] = { ...typeNums };
  const rt = isObj(raw['type']) ? raw['type'] : {};
  for (const k of ['body', 'numbers'] as const) {
    if (rt[k] === undefined) continue;
    if (typeof rt[k] !== 'string' || !(rt[k] in THEME_FONTS)) {
      errors.push(tr('Police inconnue pour type.{k} : choisis parmi {list}.', { k, list: Object.keys(THEME_FONTS).join(', ') }));
    } else type[k] = rt[k] as string;
  }

  const style: Partial<ThemeStyle> = {};
  if (raw['style'] !== undefined) {
    if (!isObj(raw['style'])) errors.push(tr('Le bloc « {b} » doit être un objet.', { b: 'style' }));
    else
      for (const [k, v] of Object.entries(raw['style'])) {
        if (!(k in THEME_STYLE_OPTIONS)) {
          warnings.push(tr('Champ inconnu ignoré : {k}.', { k: `style.${k}` }));
          continue;
        }
        const allowed = THEME_STYLE_OPTIONS[k as ThemeStyleKey] as readonly string[];
        if (typeof v !== 'string' || !allowed.includes(v)) {
          errors.push(tr('style.{k} doit valoir : {list}.', { k, list: allowed.join(', ') }));
        } else (style as Record<string, string>)[k] = v;
      }
  }

  let swatches: ThemeDoc['swatches'];
  if (raw['swatches'] !== undefined) {
    const sw = raw['swatches'];
    if (Array.isArray(sw) && sw.length === 3 && sw.every(isThemeColor)) swatches = sw as [string, string, string];
    else errors.push(tr('« swatches » doit être une liste de trois couleurs.'));
  }

  if (errors.length) return { doc: null, errors, warnings };
  const doc: ThemeDoc = {
    format: THEME_FORMAT,
    version: THEME_VERSION,
    name,
    ...(description ? { description } : {}),
    mode: mode as 'dark' | 'light',
    colors: colors as ThemeDoc['colors'],
    ...(Object.keys(shape).length ? { shape } : {}),
    ...(Object.keys(type).length ? { type } : {}),
    ...(Object.keys(style).length ? { style } : {}),
    ...(swatches ? { swatches } : {}),
  };
  const contrast = checkContrast(resolveTheme(doc));
  return { doc: contrast.errors.length ? null : doc, errors: contrast.errors, warnings: [...warnings, ...contrast.warnings] };
}

/** Paires de couleurs lues pendant l'effort : [texte, fond, libellé, minimum bloquant]. */
const CONTRAST_PAIRS: [ThemeColorKey, ThemeColorKey, string, number][] = [
  ['text', 'background', 'text / background', 4.5],
  ['text', 'panel', 'text / panel', 4.5],
  ['signText', 'sign', 'signText / sign', 4.5],
  ['accentText', 'accent', 'accentText / accent', 3],
  ['dangerText', 'danger', 'dangerText / danger', 3],
  ['muted', 'panel', 'muted / panel', 3],
];

/** Contraste : erreur sous 3:1 pour les chiffres et le texte, avertissement sous le minimum conseillé. */
export function checkContrast(t: ResolvedTheme): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const [fg, bg, label, min] of CONTRAST_PAIRS) {
    const a = t.colors[fg];
    const b = t.colors[bg];
    if (!isOpaque(a) || !isOpaque(b)) continue;
    const r = contrastRatio(a, b);
    const ratio = r.toFixed(1);
    if (r < 3) errors.push(tr('Contraste trop faible ({pair} : {r}:1, il faut au moins 3:1).', { pair: label, r: ratio }));
    else if (r < min) warnings.push(tr('Contraste limite ({pair} : {r}:1, {min}:1 conseillé).', { pair: label, r: ratio, min }));
  }
  return { errors, warnings };
}

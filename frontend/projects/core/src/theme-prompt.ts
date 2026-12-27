/**
 * Prompt de création de thème par une IA (fonction Pro).
 *
 * Il est généré à partir du code (listes de valeurs permises, thèmes livrés, gabarit de l'écran
 * test) pour ne jamais être en décalage avec l'appli. Il est rédigé en anglais, la langue que
 * toutes les IA suivent le mieux, et demande à l'IA de parler à l'utilisateur dans sa langue.
 */
import { Lang, getLang } from './i18n';
import { themePreviewTemplate } from './theme-preview';
import {
  OPTIONAL_COLORS,
  REQUIRED_COLORS,
  THEME_FONTS,
  THEME_FORMAT,
  THEME_SHAPE_RANGES,
  THEME_STYLE_OPTIONS,
  THEME_TYPE_RANGES,
  THEME_VERSION,
  VARIABLE_WIDTH_FONTS,
  ThemeColorKey,
  ThemeShapeKey,
  ThemeStyleKey,
  ThemeTypeNumberKey,
} from './themes';
import { BUILTIN_THEMES } from './themes-builtin';

const LANG_NAMES: Record<Lang, string> = { fr: 'French', en: 'English', de: 'German' };

const COLOR_HELP: Record<ThemeColorKey, string> = {
  background: 'page background',
  panel: 'panels and cards',
  panelAlt: 'secondary surfaces: default buttons, tags, inputs',
  line: 'thin separators, ghost button borders',
  text: 'main text on background and panels',
  muted: 'secondary text and labels',
  accent: 'primary buttons (Start, Save), selected items',
  accentText: 'text on accent',
  sign: 'the big "effort signs": power during workouts, gradient on climbs (the most read surface)',
  signText: 'big numbers and text on sign',
  danger: 'Stop button and destructive actions; default color of the top band of signs',
  dangerText: 'text on danger',
  panelBorder: 'panel and sign border color (default transparent)',
  signMuted: 'labels on sign',
  highlight: 'focus ring of inputs and buttons (default accent)',
  ok: 'positive values',
  warn: 'warnings',
  noticeBackground: 'information box background',
  noticeText: 'information box text',
  errorBackground: 'error box background',
  errorText: 'error box text',
  successBackground: 'success box background',
  successText: 'success box text',
  profileBackground: 'background of workout and course profiles',
  profileDone: 'course profile: ridden part (twotone/hatch styles), outline',
  profileRest: 'course profile: part still to ride (twotone style)',
  profileMarker: 'rider position on course profiles',
  cursor: 'current position on workout profiles',
  doneOverlay: 'veil over the done part of workout profiles (use rgba)',
  chartBackground: 'background of power/heart-rate charts',
  chartPower: 'power curve',
  chartTarget: 'target power curve',
  chartHeartRate: 'heart-rate curve',
  dial: 'gradient dial arc (grade = dial)',
  dialTrack: 'gradient dial track (grade = dial)',
  offTarget: 'power text on sign when far from the target',
  tileCap: 'color of the top band of home tiles (shape.tileCap)',
  tileBorder: 'border color of home tiles (shape.tileBorder)',
  buttonBackground: 'default button background (outline buttons: often transparent)',
  buttonBorder: 'default button border (outline buttons)',
  inputBackground: 'text input background',
  inputBorder: 'text input border',
  pinHole: 'safety-pin holes on signs (signDecor = pins)',
  pinRing: 'ring around the pin holes (signDecor = pins)',
  trackLine1: 'outer track line around oval signs (signDecor = track)',
  trackLine2: 'middle track line (signDecor = track)',
  trackLine3: 'inner track line (signDecor = track)',
  contourLines: 'contour lines drawn on the background (pattern = contours)',
};

const SHAPE_HELP: Record<ThemeShapeKey, string> = {
  radius: 'corner radius of panels, signs, inputs (px)',
  buttonRadius: 'corner radius of buttons; 999 = pill (default radius)',
  tagRadius: 'corner radius of tags; 999 = pill (default radius)',
  borderWidth: 'panel and sign border width (px)',
  capSize: 'height of the colored top band of signs (zone color for power, slope color for gradient)',
  tileCap: 'height of the top band of home tiles (0 = none)',
  tileBorder: 'border width of home tiles (0 = none)',
  cutSize: 'cut corners like a race number (0 = none); applies to panels, signs and buttons',
  buttonBorderWidth: 'button border width',
  inputBorderWidth: 'text input border width',
};

const TYPE_HELP: Record<ThemeTypeNumberKey, string> = {
  numberWidth: 'width of big numbers in % (only for variable-width fonts: ' + VARIABLE_WIDTH_FONTS.join(', ') + ')',
  headingWidth: 'width of headings in % (same fonts)',
  headingWeight: 'heading weight',
  numberScale: 'size factor of big numbers (reduce for wide fonts so that "888 W" fits)',
};

const STYLE_HELP: Record<ThemeStyleKey, string> = {
  surfaces: 'cards = filled panels; rules = no fill, thin lines like a paper road book (home tiles and effort screens)',
  buttons: 'filled = buttons filled with buttonBackground; outline = bordered buttons (buttonBorder, buttonBorderWidth)',
  press: 'brighten = pressed buttons get brighter; fill = pressed buttons fill with panelAlt',
  spacing: 'normal or roomy (more padding, for rounded themes)',
  sign: 'panel = rectangular signs; oval = signs drawn as ovals',
  signCap: 'color = top band of signs takes the zone/slope color; ink = always the text color',
  signDecor: 'none; pins = four safety-pin holes (race number); track = three track lines inside oval signs',
  grade: 'how the gradient is shown on climbs: panel = big number on a sign; dial = round dial 0-16 %; bornes = row of kilometre markers',
  profile: 'course profile: ski = slope colors; hatch = outline with light fill; twotone = done/remaining colors; hypso = altitude tints',
  pattern: 'background: none, or contours = topographic contour lines (contourLines)',
};

/** Prompt complet, prêt à coller dans une conversation avec une IA. */
export function buildThemePrompt(lang: Lang = getLang()): string {
  const range = (r: readonly (number | null)[]) => `${r[0]} to ${r[1]}`;
  const colors = (keys: readonly ThemeColorKey[]) => keys.map((k) => `  - ${k}: ${COLOR_HELP[k]}`).join('\n');
  const example = BUILTIN_THEMES[0].doc;
  return `You are helping me design a visual theme for Gruppetto, an indoor cycling training app (Android tablet fixed on the handlebars, also phones). The theme is a JSON file that I will import into the app. Talk to me in ${LANG_NAMES[lang]}.

# How we work (follow these steps in order)
1. Read my idea at the end of this message. If it is empty or vague, ask me 2 or 3 short questions (mood, light or dark, colors, shapes) before going further.
2. Make a TEST SCREEN first: take the HTML template below exactly as it is and only replace the JSON inside <script id="theme">. Show it as a rendered page (artifact, canvas or HTML preview) so that I can see the effort screen, the lists and a climb with my theme. Do not change the HTML, CSS or script of the template: they reproduce the app.
3. Ask me what to change, update the JSON and show the test screen again, as many times as needed.
4. Only when I say I am happy, give me the final JSON alone, in a single \`\`\`json code block, and tell me: "In Gruppetto: Settings > Appearance > Create a theme with AI > paste this text" (translated into my language).

# Rules
- The rider reads the screen while exhausted, from 1 m away: contrast matters more than anything. Required contrast ratios (WCAG): text/background, text/panel and signText/sign at least 4.5:1; accentText/accent, dangerText/danger and muted/panel at least 3:1. The app refuses a theme below 3:1.
- Training zones (grey, blue, green, yellow, orange, red, purple) and slope colors (green < 4 %, blue 4-7 %, red 7-10 %, black above) are fixed by the app. Make sure they stay visible on sign and profileBackground.
- Colors: "#rrggbb" (also "#rgb", "#rrggbbaa", "rgba(r, g, b, a)" or "transparent"). Nothing else: no CSS, no gradients, no URLs, no images.
- Use only the fields and values listed below. Numbers must stay within their ranges. Unknown fields are ignored.

# Format "${THEME_FORMAT}", version ${THEME_VERSION}
Top level: "format": "${THEME_FORMAT}", "version": ${THEME_VERSION}, "name" (max 40 characters), "description" (optional, one sentence), "mode" ("dark" or "light"), "colors", and optional "shape", "type", "style", "swatches" (3 colors shown in the theme list; default background, sign, danger).

colors, required:
${colors(REQUIRED_COLORS)}
colors, optional (computed from the required ones when missing):
${colors(OPTIONAL_COLORS)}

shape (numbers, optional):
${(Object.keys(THEME_SHAPE_RANGES) as ThemeShapeKey[]).map((k) => `  - ${k} (${range(THEME_SHAPE_RANGES[k])}): ${SHAPE_HELP[k]}`).join('\n')}

type (optional):
  - body: font of texts; numbers: font of big numbers and headings. Allowed fonts (bundled in the app, nothing else): ${Object.keys(THEME_FONTS).join(', ')}.
${(Object.keys(THEME_TYPE_RANGES) as ThemeTypeNumberKey[]).map((k) => `  - ${k} (${range(THEME_TYPE_RANGES[k])}): ${TYPE_HELP[k]}`).join('\n')}

style (optional, first value is the default):
${(Object.keys(THEME_STYLE_OPTIONS) as ThemeStyleKey[]).map((k) => `  - ${k}: ${THEME_STYLE_OPTIONS[k].join(' | ')}. ${STYLE_HELP[k]}`).join('\n')}

# The six themes of the app, written in this format (use them as examples and starting points)
${BUILTIN_THEMES.map((b) => `## ${b.doc.name}\n\`\`\`json\n${JSON.stringify(b.doc)}\n\`\`\``).join('\n')}

# Test screen template (copy it unchanged, replace only the JSON in <script id="theme">)
\`\`\`html
${themePreviewTemplate(JSON.stringify(example, null, 2))}
\`\`\`

# My idea
`;
}

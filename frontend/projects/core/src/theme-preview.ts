/**
 * Gabarit HTML de l'« écran test » du prompt de création de thème.
 *
 * L'IA ne modifie que le JSON du thème (balise <script id="theme">) ; le script du gabarit
 * en tire les mêmes variables CSS et options que l'appli (test dédié : themes-prompt.spec.ts)
 * et les règles de style reprennent celles de l'appli (styles.scss).
 */
import { tr } from './i18n';
import { THEME_FONTS } from './themes';

/**
 * Résolution du thème en JavaScript autonome, copie de resolveTheme() + themeVars() + themeAttrs().
 * Le test compare son résultat à celui de la librairie pour les six thèmes livrés et des thèmes réduits.
 */
export const PREVIEW_SCRIPT = String.raw`
var FONTS = __FONTS__;
var STYLE = { surfaces: 'cards', buttons: 'filled', press: 'brighten', spacing: 'normal', sign: 'panel', signCap: 'color', signDecor: 'none', grade: 'panel', profile: 'ski', pattern: 'none' };
var SHAPE = { radius: 0, buttonRadius: null, tagRadius: null, borderWidth: 1, capSize: 14, tileCap: 0, tileBorder: 0, cutSize: 0, buttonBorderWidth: 2, inputBorderWidth: 2 };
var TYPE = { numberWidth: 100, headingWidth: 100, headingWeight: 800, numberScale: 1 };
var MODE = {
  dark: { ok: '#7fd18b', warn: '#f2b84b', noticeBackground: '#5a4a22', noticeText: '#fbecc4', errorBackground: '#6a2321', errorText: '#ffe1df', successBackground: '#2d5235', successText: '#dcf5e0', chartHeartRate: '#ff8a80' },
  light: { ok: '#1e6b3a', warn: '#8a5300', noticeBackground: '#f6ecc8', noticeText: '#4a3500', errorBackground: '#f8dcda', errorText: '#7a1414', successBackground: '#dceedf', successText: '#154a28', chartHeartRate: '#c62828' }
};
function parse(v) {
  if (v === 'transparent') return [0, 0, 0, 0];
  var m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v);
  if (m) {
    var h = m[1];
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = function (i) { return parseInt(h.slice(i, i + 2), 16); };
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v || '');
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 1];
}
function hex2(n) { return Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0'); }
function mix(a, b, t) { var x = parse(a), y = parse(b); return '#' + [0, 1, 2].map(function (i) { return hex2(x[i] + (y[i] - x[i]) * t); }).join(''); }
function alpha(c, a) { var x = parse(c); return 'rgba(' + x[0] + ', ' + x[1] + ', ' + x[2] + ', ' + a + ')'; }
function lum(c) {
  var x = parse(c);
  var l = function (v) { var s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * l(x[0]) + 0.7152 * l(x[1]) + 0.0722 * l(x[2]);
}
function resolveTheme(doc) {
  var style = {}, k;
  for (k in STYLE) style[k] = (doc.style && doc.style[k]) || STYLE[k];
  var s = doc.shape || {}, shape = {};
  var radius = s.radius === undefined ? 0 : s.radius;
  for (k in SHAPE) shape[k] = s[k] !== undefined ? s[k] : SHAPE[k] !== null ? SHAPE[k] : radius;
  var t = doc.type || {}, type = { body: t.body || 'Archivo', numbers: t.numbers || t.body || 'Archivo' };
  for (k in TYPE) type[k] = t[k] !== undefined ? t[k] : TYPE[k];
  var c = doc.colors, o = {}, m = MODE[doc.mode];
  for (k in c) o[k] = c[k];
  var pick = function (key, f) { return c[key] !== undefined ? c[key] : f(); };
  o.panelBorder = pick('panelBorder', function () { return 'transparent'; });
  o.signMuted = pick('signMuted', function () { return mix(c.signText, c.sign, 0.2); });
  o.highlight = pick('highlight', function () { return c.accent; });
  for (k in m) (function (key) { o[key] = pick(key, function () { return m[key]; }); })(k);
  o.profileBackground = pick('profileBackground', function () { return c.sign; });
  o.profileDone = pick('profileDone', function () { return c.signText; });
  o.profileRest = pick('profileRest', function () { return mix(c.signText, c.sign, 0.5); });
  o.profileMarker = pick('profileMarker', function () { return c.danger; });
  o.cursor = pick('cursor', function () { return c.signText; });
  o.doneOverlay = pick('doneOverlay', function () { return doc.mode === 'dark' ? alpha(c.background, 0.45) : alpha(c.text, 0.12); });
  o.chartBackground = pick('chartBackground', function () { return mix(c.background, c.panel, 0.4); });
  o.chartPower = pick('chartPower', function () { return c.text; });
  o.chartTarget = pick('chartTarget', function () { return mix(c.muted, c.background, 0.35); });
  o.dial = pick('dial', function () { return c.danger; });
  o.dialTrack = pick('dialTrack', function () { return mix(c.signText, c.sign, 0.78); });
  o.offTarget = pick('offTarget', function () { return lum(c.sign) > 0.4 ? '#a35f00' : '#ffd166'; });
  o.tileCap = pick('tileCap', function () { return c.sign; });
  o.tileBorder = pick('tileBorder', function () { return o.panelBorder; });
  o.buttonBackground = pick('buttonBackground', function () { return style.buttons === 'outline' ? 'transparent' : c.panelAlt; });
  o.buttonBorder = pick('buttonBorder', function () { return style.buttons === 'outline' ? c.text : 'transparent'; });
  o.inputBackground = pick('inputBackground', function () { return c.panelAlt; });
  o.inputBorder = pick('inputBorder', function () { return c.line; });
  o.pinHole = pick('pinHole', function () { return c.background; });
  o.pinRing = pick('pinRing', function () { return mix(c.sign, c.background, 0.3); });
  o.trackLine1 = pick('trackLine1', function () { return '#2f6fb5'; });
  o.trackLine2 = pick('trackLine2', function () { return '#1a1a1a'; });
  o.trackLine3 = pick('trackLine3', function () { return '#cf2e2e'; });
  o.contourLines = pick('contourLines', function () { return c.muted; });
  return { mode: doc.mode, colors: o, shape: shape, type: type, style: style };
}
function line(w, c) { return w === 0 ? '0 solid transparent' : w + 'px solid ' + c; }
function clip(n) {
  if (n <= 0) return 'none';
  var c = n + 'px';
  return 'polygon(' + c + ' 0, calc(100% - ' + c + ') 0, 100% ' + c + ', 100% calc(100% - ' + c + '), calc(100% - ' + c + ') 100%, ' + c + ' 100%, 0 calc(100% - ' + c + '), 0 ' + c + ')';
}
function contours(color) {
  return 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'640\' height=\'400\' viewBox=\'0 0 640 400\'%3E' +
    '%3Cg fill=\'none\' stroke=\'' + encodeURIComponent(color) + '\' stroke-width=\'1.5\' opacity=\'0.35\'%3E' +
    '%3Cpath d=\'M-10 60C100 30 180 90 280 60S450 20 650 55\'/%3E%3Cpath d=\'M-10 95C110 65 190 125 290 95S460 55 650 90\'/%3E' +
    '%3Cpath d=\'M-10 310C90 280 210 350 320 320S500 280 650 320\'/%3E%3Cpath d=\'M-10 345C100 315 220 385 330 355S510 315 650 355\'/%3E' +
    '%3C/g%3E%3C/svg%3E")';
}
function themeVars(t) {
  var c = t.colors, s = t.shape, px = function (n) { return n + 'px'; };
  return {
    '--bg': c.background, '--panel': c.panel, '--panel-2': c.panelAlt, '--panel-border': c.panelBorder, '--line': c.line,
    '--text': c.text, '--muted': c.muted, '--accent': c.accent, '--accent-ink': c.accentText, '--highlight': c.highlight,
    '--sign': c.sign, '--sign-ink': c.signText, '--sign-muted': c.signMuted, '--ok': c.ok, '--warn': c.warn,
    '--danger': c.danger, '--danger-ink': c.dangerText, '--note-bg': c.noticeBackground, '--note-ink': c.noticeText,
    '--err-bg': c.errorBackground, '--err-ink': c.errorText, '--okbox-bg': c.successBackground, '--okbox-ink': c.successText,
    '--profile-bg': c.profileBackground, '--done-overlay': c.doneOverlay, '--cursor': c.cursor, '--chart-bg': c.chartBackground,
    '--chart-power': c.chartPower, '--chart-target': c.chartTarget, '--chart-hr': c.chartHeartRate,
    '--tile-top': line(s.tileCap, c.tileCap), '--tile-border': line(s.tileBorder, c.tileBorder),
    '--radius': px(s.radius), '--radius-btn': px(s.buttonRadius), '--radius-pill': px(s.tagRadius),
    '--panel-border-width': px(s.borderWidth), '--cap-size': px(s.capSize), '--clip': clip(s.cutSize),
    '--bg-image': t.style.pattern === 'contours' ? contours(c.contourLines) : 'none',
    '--sign-shadow': t.style.signDecor === 'track'
      ? 'inset 0 0 0 8px ' + c.trackLine1 + ', inset 0 0 0 16px ' + c.background + ', inset 0 0 0 19px ' + c.trackLine2 + ', ' +
        'inset 0 0 0 26px ' + c.background + ', inset 0 0 0 29px ' + c.trackLine3
      : 'none',
    '--prof-done': c.profileDone, '--prof-rest': c.profileRest, '--prof-marker': c.profileMarker,
    '--dial': c.dial, '--dial-track': c.dialTrack, '--fig-scale': String(t.type.numberScale), '--off': c.offTarget,
    '--btn-bg': c.buttonBackground, '--btn-border-color': c.buttonBorder, '--btn-border-width': px(s.buttonBorderWidth),
    '--input-bg': c.inputBackground, '--input-border': c.inputBorder, '--input-border-width': px(s.inputBorderWidth),
    '--pin-hole': c.pinHole, '--pin-ring': c.pinRing,
    '--font-body': FONTS[t.type.body], '--font-num': FONTS[t.type.numbers],
    '--num-stretch': t.type.numberWidth + '%', '--head-stretch': t.type.headingWidth + '%',
    '--head-weight': String(t.type.headingWeight), 'color-scheme': t.mode
  };
}
function themeAttrs(t) {
  var s = t.style;
  return { surfaces: s.surfaces, buttons: s.buttons, press: s.press, spacing: s.spacing, sign: s.sign, signCap: s.signCap, signDecor: s.signDecor, grade: s.grade, profile: s.profile };
}
`.replace('__FONTS__', JSON.stringify(THEME_FONTS));

/** Règles de style de l'appli (styles.scss) reprises dans l'écran test. */
const PREVIEW_CSS = String.raw`
* { box-sizing: border-box; }
html, body { margin: 0; background: var(--bg) var(--bg-image) repeat; background-attachment: fixed; color: var(--text); font-family: var(--font-body); font-size: 18px; }
h1, h2, h3 { margin: 0; font-family: var(--font-num); font-stretch: var(--head-stretch); font-weight: var(--head-weight); letter-spacing: 0.005em; }
.fig { font-family: var(--font-num); font-stretch: var(--num-stretch); font-weight: 900; font-variant-numeric: tabular-nums; line-height: 0.95; }
.muted { color: var(--muted); }
.panel { background: var(--panel); border: var(--panel-border-width) solid var(--panel-border); border-radius: var(--radius); clip-path: var(--clip); padding: 20px; }
.sign { background: var(--sign); color: var(--sign-ink); border: var(--panel-border-width) solid var(--panel-border); border-top: var(--cap-size) solid var(--sign-cap, var(--danger)); border-radius: var(--radius); clip-path: var(--clip); box-shadow: var(--sign-shadow); }
.sign .muted { color: var(--sign-muted); }
[data-sign='oval'] .sign { border: 0; border-radius: 999px; padding: 34px 40px !important; }
[data-sign-decor='pins'] .sign {
  background-image: radial-gradient(circle at 24px 34px, var(--pin-hole) 6px, var(--pin-ring) 7px, var(--pin-ring) 9px, transparent 10px),
    radial-gradient(circle at calc(100% - 24px) 34px, var(--pin-hole) 6px, var(--pin-ring) 7px, var(--pin-ring) 9px, transparent 10px),
    radial-gradient(circle at 24px calc(100% - 22px), var(--pin-hole) 6px, var(--pin-ring) 7px, var(--pin-ring) 9px, transparent 10px),
    radial-gradient(circle at calc(100% - 24px) calc(100% - 22px), var(--pin-hole) 6px, var(--pin-ring) 7px, var(--pin-ring) 9px, transparent 10px);
}
[data-sign-cap='ink'] .sign { border-top: var(--cap-size) solid var(--text); }
.btn { appearance: none; border: var(--btn-border-width) solid var(--btn-border-color); border-radius: var(--radius-btn); clip-path: var(--clip); min-height: 60px; padding: 0 24px; font: inherit; font-size: 20px; font-weight: 700; background: var(--btn-bg); color: var(--text); display: inline-flex; align-items: center; justify-content: center; gap: 10px; cursor: pointer; }
.btn:active { filter: brightness(1.15); }
.btn.primary { background: var(--accent); color: var(--accent-ink); }
.btn.danger { background: var(--danger); color: var(--danger-ink); }
.btn.ghost { background: transparent; border-color: var(--line); }
.btn.small { min-height: 46px; font-size: 17px; padding: 0 16px; }
[data-buttons='outline'] .btn.primary { border-color: var(--accent); }
[data-buttons='outline'] .btn.danger { border-color: var(--danger); }
[data-buttons='outline'] .btn.ghost { background: transparent; border-color: var(--line); }
[data-press='fill'] .btn:active { filter: none; background: var(--panel-2); }
[data-press='fill'] .btn.primary:active, [data-press='fill'] .btn.danger:active { filter: brightness(0.9); }
[data-spacing='roomy'] .panel, [data-spacing='roomy'] .sign { padding: 22px 26px; }
.tag { display: inline-block; padding: 4px 10px; border-radius: var(--radius-pill); background: var(--panel-2); font-size: 15px; color: var(--text); }
[data-surfaces='rules'] .tag { background: transparent; border: 1px solid var(--line); color: var(--muted); }
.notice { border-radius: var(--radius); padding: 14px 18px; background: var(--note-bg); color: var(--note-ink); line-height: 1.4; }
.notice.error { background: var(--err-bg); color: var(--err-ink); }
.notice.ok { background: var(--okbox-bg); color: var(--okbox-ink); }
input[type='text'] { font: inherit; font-size: 22px; color: var(--text); background: var(--input-bg); border: var(--input-border-width) solid var(--input-border); border-radius: var(--radius); padding: 10px 14px; width: 100%; }

/* Mise en page de l'écran test */
.screens { display: grid; gap: 28px; padding: 20px; max-width: 1340px; margin: 0 auto; }
.screen { display: grid; gap: 14px; }
.screen > h1 { font-size: 15px; color: var(--muted); font-family: var(--font-body); font-weight: 600; }
.top { display: flex; gap: 12px; align-items: center; }
.top h2 { font-size: 30px; flex: 1; }
.metrics { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 14px; }
.metrics > * { padding: 18px; text-align: center; display: grid; align-content: center; gap: 4px; min-height: 170px; }
.metrics .big { font-size: calc(110px * var(--fig-scale)); }
.metrics .mid { font-size: calc(64px * var(--fig-scale)); }
.metrics .off { color: var(--off); font-weight: 700; }
.profile { height: 90px; border-radius: var(--radius); overflow: hidden; background: var(--profile-bg); position: relative; clip-path: var(--clip); }
.profile svg { width: 100%; height: 100%; display: block; }
.controls { display: flex; gap: 12px; flex-wrap: wrap; }
.controls .spacer { flex: 1; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.tile { background: var(--panel); border: var(--tile-border); border-top: var(--tile-top); border-radius: var(--radius); clip-path: var(--clip); padding: 20px; min-height: 120px; display: grid; align-content: end; gap: 4px; }
.tile b { font-family: var(--font-num); font-stretch: var(--head-stretch); font-weight: var(--head-weight); font-size: 28px; }
[data-surfaces='rules'] .tile { background: transparent; border: 0; border-top: 3px solid var(--text); border-radius: 0; padding: 14px 4px; }
.card { display: grid; gap: 10px; }
.card .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.zones { display: grid; gap: 6px; }
.zones div { display: flex; gap: 10px; align-items: center; border-bottom: 1px solid var(--line); padding: 4px 0; }
.zones i { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
.grade { display: grid; grid-template-columns: 1fr 2fr; gap: 14px; align-items: stretch; }
.grade .sign { padding: 18px; text-align: center; display: grid; align-content: center; }
.grade .big { font-size: calc(110px * var(--fig-scale)); }
.dial { width: 230px; margin: 0 auto; display: block; }
.bornes { display: flex; gap: 10px; align-items: end; }
.borne { flex: 1; background: var(--sign); color: var(--sign-ink); border-top: var(--cap-size) solid var(--b); border-radius: var(--radius) var(--radius) 0 0; clip-path: var(--clip); text-align: center; padding: 10px 4px; }
.borne.now { flex: 1.5; padding: 18px 4px; }
.borne .fig { font-size: 40px; }
.borne .muted { color: var(--sign-muted); }
@media (max-width: 700px) {
  .metrics { grid-template-columns: 1fr 1fr; }
  .metrics > :first-child { grid-column: span 2; }
  .tiles { grid-template-columns: 1fr 1fr; }
  .grade { grid-template-columns: 1fr; }
}
`;

/** Gabarit HTML complet de l'écran test, textes dans la langue de l'appli. */
export function themePreviewTemplate(exampleJson: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Gruppetto – ${tr('Écran test du thème')}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=Barlow:wght@400;600;700;900&family=Big+Shoulders+Display:wght@400..900&family=Fira+Sans+Condensed:wght@400;600;700;800;900&family=Rubik:wght@400..900&family=Saira:wdth,wght@50..125,400..900&family=Sofia+Sans:wght@400..900&family=Sofia+Sans+Extra+Condensed:wght@400..900&display=swap" rel="stylesheet" />
<style>${PREVIEW_CSS}</style>
</head>
<body>
<!-- THÈME : seul ce bloc JSON est à modifier. -->
<script id="theme" type="application/json">
${exampleJson}
</script>

<div class="screens">
  <section class="screen">
    <h1>${tr('Écran d’effort')}</h1>
    <div class="top panel"><h2>${tr('Seuil 2 × 20')}</h2><span class="tag">${tr('Effort {0}/{1}').replace('{0}', '1').replace('{1}', '2')}</span><span class="muted fig" style="font-size:40px">12:34</span></div>
    <div class="metrics">
      <div class="sign" style="--sign-cap:#eab308"><span class="muted">${tr('Puissance')}</span><span class="fig big">212<small style="font-size:30%"> W</small></span><span class="off">${tr('Consigne')} 220 W</span></div>
      <div class="panel"><span class="muted">${tr('Consigne')}</span><span class="fig mid">220</span><span class="muted">W</span></div>
      <div class="panel"><span class="muted">${tr('Cadence')}</span><span class="fig mid">91</span><span class="muted">rpm</span></div>
      <div class="panel"><span class="muted">${tr('Cardio')}</span><span class="fig mid">148</span><span class="muted">bpm</span></div>
    </div>
    <div class="profile" id="workout-profile"></div>
    <div class="controls"><button class="btn">${tr('Pause')}</button><button class="btn ghost">−5 %</button><button class="btn ghost">+5 %</button><span class="spacer"></span><button class="btn danger">${tr('Arrêter')}</button></div>
  </section>

  <section class="screen">
    <h1>${tr('Accueil et listes')}</h1>
    <div class="tiles">
      <div class="tile"><b>${tr('Séances')}</b><span class="muted">${tr('60 séances sur 4 niveaux, et les tiennes')}</span></div>
      <div class="tile"><b>${tr('Circuits')}</b><span class="muted">${tr('Montées célèbres et circuits générés')}</span></div>
      <div class="tile"><b>${tr('Test FTP')}</b><span class="muted">${tr('Rampe ou 20 minutes')}</span></div>
    </div>
    <div class="panel card">
      <h2>${tr('Sweet spot 2 × 20')}</h2>
      <div class="row"><span class="tag">60 min</span><span class="tag">${tr('Soutenu')} (63)</span><span class="tag">${tr('Sweet spot')}</span></div>
      <span class="muted">${tr('Deux fois 20 minutes en sweet spot : la séance phare pour faire progresser la FTP.')}</span>
      <div class="row"><button class="btn primary">${tr('Démarrer')}</button><button class="btn small">${tr('Dupliquer')}</button><button class="btn small ghost">${tr('Modifier')}</button></div>
    </div>
    <div class="panel zones" id="zones"></div>
    <div class="notice">${tr('Aucun home trainer associé. Touche ici pour associer ton home trainer et ta ceinture cardio.')}</div>
    <div class="notice ok">${tr('Nouveau record sur ce circuit !')}</div>
    <div class="notice error">${tr('Home trainer déconnecté — reconnexion en cours…')}</div>
    <input type="text" value="${tr('Ex. : Mes intervalles du mardi')}" />
  </section>

  <section class="screen">
    <h1>${tr('Circuit en mode simulation')}</h1>
    <div class="grade" id="grade"></div>
    <div class="profile" id="course-profile"></div>
    <div class="controls"><button class="btn">${tr('Pause')}</button><button class="btn primary">${tr('Démarrer')}</button><span class="spacer"></span><button class="btn danger">${tr('Arrêter')}</button></div>
  </section>
</div>

<script>
${PREVIEW_SCRIPT}
(function () {
  var doc = JSON.parse(document.getElementById('theme').textContent);
  var t = resolveTheme(doc);
  var el = document.documentElement, v = themeVars(t), a = themeAttrs(t), k;
  for (k in v) el.style.setProperty(k, v[k]);
  for (k in a) el.dataset[k] = a[k];
  var c = t.colors;
  var ZONES = [['Z1', '#9ca3af'], ['Z2', '#3b82f6'], ['Z3', '#22c55e'], ['Z4', '#eab308'], ['Z5', '#f97316'], ['Z6', '#ef4444'], ['Z7', '#a855f7']];
  var names = ${JSON.stringify(['Récupération', 'Endurance', 'Tempo', 'Seuil', 'VO2max', 'Anaérobie', 'Neuromusculaire'].map((z) => tr(z)))};
  document.getElementById('zones').innerHTML = ZONES.map(function (z, i) { return '<div><i style="background:' + z[1] + '"></i><b>' + z[0] + '</b><span>' + names[i] + '</span></div>'; }).join('');
  // Profil de séance : blocs colorés par zone, partie faite assombrie, curseur.
  var blocks = [[10, 50], [6, 60], [20, 95], [5, 55], [20, 95], [8, 45]], total = 69, x = 0, svg = '';
  blocks.forEach(function (b) {
    var z = b[1] < 56 ? 0 : b[1] < 76 ? 1 : b[1] < 91 ? 2 : 3;
    var w = (b[0] / total) * 1000, h = b[1] * 0.8;
    svg += '<rect x="' + x + '" y="' + (90 - h) + '" width="' + (w - 2) + '" height="' + h + '" fill="' + ZONES[z][1] + '"/>';
    x += w;
  });
  svg += '<rect x="0" y="0" width="330" height="90" fill="' + c.doneOverlay + '"/><rect x="328" y="0" width="4" height="90" fill="' + c.cursor + '"/>';
  document.getElementById('workout-profile').innerHTML = '<svg viewBox="0 0 1000 90" preserveAspectRatio="none">' + svg + '</svg>';
  // Profil de circuit selon l'option « profile ».
  var pts = [], i, alt;
  for (i = 0; i <= 50; i++) { alt = 20 + 55 * Math.pow(i / 50, 1.3) + 6 * Math.sin(i / 3); pts.push([i * 20, 90 - alt]); }
  var grades = pts.slice(1).map(function (p, j) { return (pts[j][1] - p[1]) * 1.6; });
  var slope = function (g) { return g < 4 ? '#2e9d4f' : g < 7 ? '#2f6fb5' : g < 10 ? '#d03a2f' : '#1a1a1a'; };
  var area = '';
  pts.slice(1).forEach(function (p, j) {
    var q = pts[j], fill;
    if (t.style.profile === 'ski') fill = slope(grades[j]);
    else if (t.style.profile === 'hypso') fill = ['#7fb069', '#c9d27a', '#e3b86b', '#b9895a', '#8a6446'][Math.min(4, Math.floor((90 - p[1]) / 17))];
    else fill = j < 18 ? c.profileDone : c.profileRest;
    area += '<path d="M' + q[0] + ' 90 L' + q[0] + ' ' + q[1] + ' L' + p[0] + ' ' + p[1] + ' L' + p[0] + ' 90 Z" fill="' + fill + '" stroke="' + fill + '" stroke-width="0.6"' + (t.style.profile === 'hatch' ? ' fill-opacity="0.25"' : '') + '/>';
  });
  if (t.style.profile === 'hatch') area += '<polyline points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '" fill="none" stroke="' + c.profileDone + '" stroke-width="2"/>';
  area += '<rect x="358" y="0" width="4" height="90" fill="' + c.profileMarker + '"/>';
  document.getElementById('course-profile').innerHTML = '<svg viewBox="0 0 1000 90" preserveAspectRatio="none">' + area + '</svg>';
  // Pente selon l'option « grade ».
  var L = ${JSON.stringify({ grade: tr('Pente'), power: tr('Puissance'), left: tr('km restants') })};
  var g = document.getElementById('grade');
  var power = '<div class="panel" style="text-align:center"><span class="muted">' + L.power + '</span><div class="fig" style="font-size:calc(96px * var(--fig-scale))">236 W</div><span class="muted">7,4 ' + L.left + '</span></div>';
  if (t.style.grade === 'dial') {
    g.innerHTML = '<div class="sign"><svg class="dial" viewBox="0 0 320 300"><circle cx="160" cy="160" r="140" fill="none" stroke="' + c.dialTrack + '" stroke-width="22" stroke-linecap="round" stroke-dasharray="660 880" transform="rotate(135 160 160)"/><circle cx="160" cy="160" r="140" fill="none" stroke="' + c.dial + '" stroke-width="22" stroke-linecap="round" stroke-dasharray="330 880" transform="rotate(135 160 160)"/><text x="160" y="185" text-anchor="middle" class="fig" style="font-size:90px" fill="' + c.signText + '">8,1 %</text></svg><span class="muted">' + L.grade + '</span></div>' + power;
  } else if (t.style.grade === 'bornes') {
    var b = [[5.2, '#2f6fb5'], [8.1, '#d03a2f'], [9.4, '#d03a2f'], [10.6, '#1a1a1a']];
    g.innerHTML = '<div class="bornes">' + b.map(function (x, j) { return '<div class="borne' + (j === 1 ? ' now' : '') + '" style="--b:' + x[1] + '"><div class="fig">' + String(x[0]).replace('.', ',') + '</div><span class="muted">km ' + (7 + j) + '</span></div>'; }).join('') + '</div>' + power;
  } else {
    g.innerHTML = '<div class="sign" style="--sign-cap:#d03a2f"><span class="muted">' + L.grade + '</span><span class="fig big">8,1 %</span></div>' + power;
  }
})();
</script>
</body>
</html>
`;
}

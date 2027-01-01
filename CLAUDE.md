# Consignes pour Claude — dépôt gruppetto

- Réponses en français ; textes de l'interface écrits en français puis traduits (voir Multilingue).
- Ne jamais lancer de développement (code, workflows, builds, tags) sans un « go » explicite de Pierre.
- Le suivi du projet (décisions, périmètre des versions) est dans le projet Claude « Application Velo » :
  `claude/suivi_projet_velo.md`.
- Toute logique métier testable va dans `frontend/projects/core` (TypeScript pur, testé avec Vitest).
- Interface : simple, gros éléments tactiles, lisible pendant l'effort (tablette Galaxy Tab A8 en paysage).
- Appli universelle : la bibliothèque couvre tous les niveaux (4 niveaux : Facile, Modéré, Soutenu, Difficile).
- Chaque séance fournie a une note de référence attribuée par Claude (`rating`, source « claude ») ;
  l'algorithme `analyzeDifficulty` (core/difficulty.ts) doit retrouver le même niveau (test dédié).
  En ajoutant une séance : la noter, puis vérifier le test ; recalibrer l'algorithme seulement si besoin.
- Identifiants de séances stables : ils serviront aux programmes de plusieurs séances.
- Interface : aussi utilisable sur téléphone (portrait et paysage).
- Thèmes : format JSON `gruppetto-theme` (core/themes.ts, doc docs/format-theme.md). Les six thèmes livrés
  (borne par défaut, carnet = Road book, galet, velodrome, dossard, topo) sont des JSON (core/themes-builtin.ts)
  et l'appli construit tous les thèmes depuis le JSON : variables CSS posées sur <html> + attributs data-*
  pour les options (surfaces, buttons, press, spacing, sign, signCap, signDecor, grade, profile). Jamais de
  `[data-theme='…']` ni de `theme() === '…'` : toute particularité devient une option du format (et du
  gabarit d'écran test, core/theme-preview.ts, et du prompt, core/theme-prompt.ts ; tests dédiés). Aucune
  couleur ni forme en dur dans les écrans (sauf pentes et zones). Modifier un thème livré : vérifier
  themes-reference.json et les captures. Vérifier chaque écran dans les six thèmes, sur tablette et
  téléphone. Polices incluses (@fontsource), pas de réseau. Pas de suites « A · B · C ».
- Thèmes importés (fonction Pro, `proUnlocked` dans data.service.ts, ouvert à tous en attendant l'achat
  intégré) : réglage `customThemes`, validés à l'import (contraste, valeurs bornées, pas de CSS libre).
- Séances perso : format interne `CustomWorkoutDoc` versionné (core/custom-workouts.ts), blocs palier /
  progression / répétitions, notées automatiquement ; l'import de fichiers devra produire ce même format.
  Les séances livrées restent en lecture seule.
- Programmes (core/programs.ts) : semaines de séances désignées par identifiant (séances livrées, perso
  ou tests FTP) ; un seul programme en cours ; programmes livrés en lecture seule, perso au format
  `CustomProgramDoc` versionné. Toute séance référencée par un programme livré doit exister (test dédié).
- Circuits (core/courses.ts, core/physics.ts) : montées célèbres à identifiant stable (profils reconstitués,
  signalés comme tels), circuits générés identifiés par leur code (`COL2-4821`, déterministe : ne jamais
  changer le générateur sans versionner les codes). Pente envoyée au trainer bornée à −10 / +16 % et
  modulée par « pentes ressenties » ; la vitesse est toujours calculée sur la vraie pente.
  Contre-la-montre célèbres (`FAMOUS_CHRONOS`, type `chrono`) : épreuve et temps réel du vainqueur
  (sources publiques), profils reconstitués ; test dédié sur longueurs, sommets et temps.
  Triathlons célèbres (`FAMOUS_TRIATHLONS`, type `triathlon`) : profil tiré d'une trace GPS officielle (champ
  `source`), stocké en altitudes tous les 50 m (core/courses-imso-2025.ts), temps vélo du vainqueur (`derived`
  s'il est déduit des autres temps) ; test dédié.
- Circuits importés (core/course-import.ts, core/course-fit.ts) : GPX, TCX et FIT (lecteur FIT maison, messages
  record et course seulement ; .gz décompressé dans l'appli), lus sans DOM, altitude lissée, format interne
  `CustomCourseDoc` versionné (profil tous les 50 m), identifiants `perso-…`, table custom_courses et
  sauvegarde. « Ouvrir avec » Android : IncomingFilePlugin.java (contenu transmis en base64) + filtres
  d'intent du manifeste.
- Multilingue (core/i18n.ts) : français, anglais, allemand. Le texte français sert de clé : t('…') dans les
  écrans, tr('…') dans la librairie, _t('…') pour un texte affiché plus tard. Paramètres {nom} ; les nombres
  d'un texte sans traduction exacte sont cherchés comme modèle {0}, {1}… Chaque nouveau texte (écran,
  séance, programme, circuit) reçoit sa traduction dans i18n-en.ts et i18n-de.ts (test dédié). Changer de
  langue recharge l'appli. Vérifier les mots allemands longs sur téléphone.
- Bips de décompte (core/beeps.ts, services/beep.service.ts, Web Audio) : T−5 à T−1 puis bip long au
  changement ; silencieux entre les paliers de la rampe et en sortie libre ; réglage `beeps`.
- Export FIT des séances (core/fit-export.ts, encodeur maison avec CRC) : file_id, events, record à 1 Hz, un
  lap par segment, session, activity ; vérifier tout changement avec le SDK officiel Garmin (garmin-fit-sdk).

# Journal des versions

Depuis le 20/12/2026 : tout se développe dans la 0.9, sur `main`, sans tag de version avant la V1.
Chaque push sur `main` publie un build 0.9.N (release « dev »).

## 0.9 — bips avant les intervalles et export FIT des séances

Idées du premier testeur.
- **Bips** : un bip court à chaque seconde des 5 dernières secondes d'un intervalle, puis un bip long au changement
  (séances et tests FTP).
  - Test en rampe : seulement au début et à la fin de la rampe, pas à chaque palier.
  - Réglages → Sons : activer ou désactiver (activés par défaut), et bouton « Essayer ».
- **Fichier FIT de la séance** : bouton « Fichier FIT (Strava, Garmin) » sur le bilan et dans l'historique, avec le
  menu de partage.
  - Le fichier contient la puissance, la cadence et le cardio à chaque seconde, un tour par intervalle, et les
    totaux (NP, TSS, IF, FTP).
  - Pour un circuit, il ajoute la distance, la vitesse et l'altitude virtuelles (activité virtuelle).
  - À importer sur le site Strava, sur Garmin Connect ou sur intervals.icu.

## 0.9 — import de circuits au format FIT

- Circuits → Importer un circuit accepte maintenant les fichiers **FIT**, en plus des GPX et TCX. Ils viennent de
  Garmin, Wahoo, Komoot, ou du fichier d'origine d'une sortie Strava.
- Les fichiers compressés en **.gz** sont aussi acceptés (par exemple un .fit.gz ou un .gpx.gz tiré d'une archive
  Strava).
- « Ouvrir avec Gruppetto » fonctionne aussi avec les fichiers FIT.
- Lecteur FIT écrit pour Gruppetto, sans bibliothèque extérieure : tracé, altitude et nom du parcours.
- Une sortie sans position GPS, comme une sortie sur home trainer, est refusée avec un message clair.
- Le sélecteur de fichier n'est plus limité aux extensions GPX et TCX.

## 0.9 — triathlons célèbres : IRONMAN des Sables-d'Olonne

- Nouvelle rubrique « Triathlons » dans Circuits, avec le parcours vélo de l'IRONMAN Les Sables-d'Olonne-Vendée 2025 :
  177,9 km et 925 m de D+.
- Le profil vient de la trace officielle publiée par IRONMAN France : altitude lissée tous les 50 m, comme à l'import.
  Ce n'est pas un profil reconstitué.
- Temps de référence : le temps vélo du vainqueur, Alexandre Caille, en 4:18:25. Il est déduit de son temps total
  moins la natation, les transitions et le marathon, et c'est indiqué sur la fiche. L'écart avec ce temps s'affiche
  sur le bilan et dans l'export pour Claude.
- Le temps estimé d'un circuit va maintenant jusqu'à 12 h, au lieu de 6 h.

## 0.9 — thèmes créés avec une IA (Pro)

- Réglages → Apparence → « Créer un thème avec une IA » :
  - un prompt prêt à coller dans Claude, ChatGPT ou une autre IA ;
  - l'IA montre d'abord un écran test du thème, puis donne le fichier à importer ;
  - on colle le texte (ou on choisit le fichier), l'appli le vérifie et s'affiche avec le thème avant de l'enregistrer.
- Thèmes importés : plusieurs possibles, marqués « Perso », supprimables, inclus dans la sauvegarde.
- Pour tout thème, livré ou importé : « Copier le JSON du thème » et « Partager le fichier du thème », pour le
  retoucher avec l'IA ou l'envoyer à quelqu'un.
- Les six thèmes livrés sont maintenant décrits dans ce même format JSON. Leur affichage est inchangé (comparé
  pixel par pixel, écran par écran).
- Contrôles à l'import : contraste des chiffres d'effort, polices incluses seulement, aucun CSS ni lien.
- Fonction Pro, ouverte à tous tant que l'achat intégré n'existe pas. Format décrit dans docs/format-theme.md.

## 0.9 — étape F : multilingue (français, anglais, allemand)

- Réglages → Langue : Français, English, Deutsch. Au premier lancement, la langue de l'appareil
  (anglais si ce n'est ni le français ni l'allemand).
- Tout est traduit : écrans, messages, 60 séances, 5 programmes, montées et contre-la-montre célèbres,
  circuits générés, export pour Claude (rédigé dans la langue choisie).
- Nombres et dates selon la langue (2,5 / 2.5 ; 26/12/2026, 26.12.2026).
- Le rapport de diagnostic et le journal restent en français.

## 0.9 — étape E : import de circuits (GPX, TCX)

- « Importer un circuit » dans l'écran Circuits : fichiers GPX (Komoot, Strava, Garmin…) et TCX.
- « Ouvrir avec Gruppetto » : ouvrir ou partager un .gpx/.tcx depuis une autre appli mène à l'import.
- Altitude GPS lissée (pics isolés retirés, moyenne sur 250 m) pour des pentes réalistes.
- Aperçu avant d'enregistrer : profil, distance, dénivelés, pente max, temps estimé, nom modifiable,
  parcours dans l'autre sens.
- Section « Mes circuits » : circuits jouables comme les autres (simulation, records, écart en direct,
  export pour Claude), supprimables, inclus dans la sauvegarde.
- Messages clairs pour les fichiers inutilisables (sans altitude, ni GPX ni TCX, moins de 500 m, plus de 400 km).

## 0.9 — correctif : bouton « Quitter Gruppetto »

- La fermeture n'attend plus la déconnexion Bluetooth plus de 2 secondes (un home trainer absent
  pouvait la bloquer indéfiniment) ; « Fermeture… » s'affiche aussitôt.
- Fermeture complète : l'appli disparaît des applis récentes et son processus s'arrête.

## 0.9 — 4 nouveaux thèmes : Galet, Vélodrome, Dossard, Topo

- Six apparences au choix dans Réglages → Apparence, avec des formes différentes :
  - Galet : sombre, tout en rondeurs, pente dans un cadran de 0 à 16 % ;
  - Vélodrome : bois de piste clair, grands panneaux ovales cernés des lignes bleue, noire et rouge ;
  - Dossard : bleu marine, gros chiffres sur des dossards blancs à coins coupés et trous d'épingle ;
  - Topo : couleurs de carte de randonnée, angles doux, courbes de niveau, profil aux teintes d'altitude ;
  - Borne et Road book restent disponibles.
- Profil des circuits dans le style de chaque thème ; bornes kilométriques pour Borne et Dossard.
- Polices incluses dans l'appli (Rubik, Saira, Big Shoulders, Barlow, Fira Sans Condensed).

## 0.9 — nouvelle interface : thèmes « Borne » et « Road book »

- Deux apparences au choix (Réglages → Apparence) :
  - Borne (sombre, par défaut) : fond bitume, panneaux clairs à bandeau de couleur comme les bornes
    de col, chiffres étroits Archivo ;
  - Road book (clair) : papier, encre bleu-noir, filets plutôt que cartes, profils hachurés,
    Sofia Sans.
- Pentes avec le code couleur des bornes de col (vert, bleu, rouge, noir), descentes en gris.
- Écran d'effort des circuits : bornes kilométriques avec la pente moyenne de chaque kilomètre
  (thème Borne), profil hachuré avec la position (thème Road book).
- Gros chiffres plus grands sur les écrans d'effort ; puissance sur un panneau coloré selon la zone.
- Coins droits partout, textes sans les suites « A · B · C ».
- Polices incluses dans l'appli (fonctionne hors ligne).

## 0.9 — étape C : contre-la-montre célèbres

- 6 chronos reconstitués, avec le temps réel du vainqueur : Versailles – Paris (Tour 1989, LeMond),
  JO de Paris 2024 (Evenepoel), Utrecht (Tour 2015, Dennis), Lure – La Planche des Belles Filles
  (Tour 2020, Pogačar), Passy – Combloux (Tour 2023, Vingegaard), Monaco – Nice (Tour 2024, Pogačar).
- Nouvelle section « Contre-la-montre célèbres » ; temps et vitesse moyenne du vainqueur sur la fiche,
  écart avec le vainqueur sur le bilan et dans l'export pour Claude.

## 0.9 — étape C : 5 nouvelles montées célèbres

- Col du Tourmalet par Luz-Saint-Sauveur (19 km, 1 404 m) et par Sainte-Marie-de-Campan (17,2 km, 1 265 m).
- Grand Colombier par Culoz (17,4 km, 1 250 m, passages jusqu'à 13,5 %).
- Col du Galibier par Valloire (18 km, 1 212 m) et par le col du Lautaret (8,5 km, 584 m).
- Le point de départ (« par … ») distingue les versants d'un même col dans les listes, les écrans
  et l'historique.

## 0.9 — étape C : circuits en mode simulation

- Mode simulation : la pente du circuit est envoyée au home trainer (FTMS), la vitesse est calculée
  à partir de la puissance, du poids et de la pente (roulement, gravité, air, inertie).
- Pentes bornées aux limites du Kickr Core (−10 % à +16 %) ; réglage « pentes ressenties » de 50 à 100 %
  (ta vitesse reste calculée sur la vraie pente) ; les temps ne se comparent qu'à réglage égal.
- 3 montées célèbres, profils reconstitués à partir des données publiques : Alpe d'Huez (par
  Bourg-d'Oisans), Mont Ventoux (par Bédoin), Grand Ballon (par Willer-sur-Thur).
- Générateur de circuits : plat, vallonné, montagne ou col, 3 niveaux ; chaque circuit a un code
  (« COL2-4821 ») qui redonne toujours le même circuit.
- Écran d'effort : pente en couleur, puissance, vitesse, cadence, cardio, distance et montée restantes,
  profil zoomé et profil complet avec la position, écart en direct avec ton record.
- Records par circuit, passage non terminé indiqué, profil sur le bilan, circuit dans l'export pour Claude.

## 0.9 — étape D4 : programmes

- 5 programmes livrés : Reprise (4 sem.), Bases d'endurance (6 sem.), Progresser au seuil (6 sem., tests
  au début et à la fin), Gagner en puissance (8 sem.), Peu de temps (6 sem., 3 × 30 min).
- Séances numérotées dans la semaine, sans jour imposé ; semaines de récupération ; niveau et charge
  hebdomadaire affichés.
- Suivi : un programme en cours, prochaine séance sur l'accueil, séances cochées automatiquement
  (à partir de la moitié de la durée), sauter / rétablir, abandonner / recommencer.
- Éditeur de programmes : créer ou dupliquer, semaines (récupération, déplacer, dupliquer), choix des
  séances dans la bibliothèque (recherche, filtre par niveau, tests FTP) ; programmes perso modifiables,
  programmes livrés en lecture seule.
- Programmes inclus dans la sauvegarde JSON ; l'export pour Claude indique l'avancement du programme.

## 0.9 — étape D3 : 60 séances

- 30 nouvelles séances (60 au total, de 20 à 90 min, 15 / 16 / 14 / 15 par niveau), dont les grands
  protocoles de la recherche et du coaching réécrits pour Gruppetto : 30/15 (d'après Rønnestad),
  15/15 et 30/30 longs (d'après Billat), Tabata, 40/20, 4 × 4 norvégien, 4 × 8 longs (d'après Seiler),
  over-under 3 × 12, seuil progressif, sprints de 6 s, moulinette, fartlek, sortie longue…
- Algorithme de difficulté recalibré sur les 60 notes de référence : intensité comptée progressivement
  au-dessus de 85 % (plus d'effet de seuil), charge moins vite plafonnée, et cohérence garantie
  (la version plus longue d'une même séance est toujours notée plus haut).

## 0.9 — étape D2 : éditeur de séances

- Créer ses propres séances, de zéro ou en dupliquant une séance existante.
- Blocs palier, progression et répétitions, réglés avec de gros boutons −/+ ; déplacer, dupliquer, supprimer.
- Aperçu en direct : profil, durée, niveau et note calculés par l'appli.
- Séances perso modifiables et supprimables (badge « Perso », filtre « Mes séances ») ;
  séances livrées avec l'appli en lecture seule (duplication seulement).
- Séances perso incluses dans la sauvegarde JSON et dans l'export pour Claude.

## 0.9 — étape D1 : bibliothèque de séances

- 30 séances de 20 à 75 min sur 4 niveaux (Facile, Modéré, Soutenu, Difficile) : récupération, endurance,
  technique, tempo, sweet spot, seuil, over-under, VO2max, sprints, pyramides.
- Note de difficulté sur 100 : notes de référence attribuées par Claude, algorithme de l'appli calibré dessus
  (il notera les séances importées ou créées plus tard).
- Écran Séances : filtres par niveau et par durée, tri par difficulté, durée ou nom, choix mémorisés.
- La difficulté de la séance apparaît dans l'export « Copier pour Claude ».
- Réglages : bouton « Quitter Gruppetto » (déconnecte les capteurs et ferme l'appli).

## 0.9 — étape B : prête pour un ami testeur

- Publication automatique d'un build 0.9.N à chaque push sur `main`, proposé par la mise à jour in-app.
- Premier lancement guidé : profil (poids, FTP connue ou estimée), capteurs, contexte pour Claude.
- Le contexte personnel de l'export « Copier pour Claude » devient un réglage ; textes de l'interface neutres.
- Réglages → « Signaler un problème » : rapport de diagnostic à copier ou partager (version, appareil, capteurs, journal).
- Interface adaptée aux téléphones, en portrait et en paysage ; la tablette reste en paysage.

## v0.9.0 (étape A)

Première version de test de la V1, à valider sur le vélo avant la v1.0.0.

- Capteurs : association du Kickr Core (FTMS) et de la ceinture cardio, reconnexion automatique.
- Écran d'effort : puissance lissée 3 s, consigne, cadence, FC, intervalle en cours et suivant, profil de séance.
- 7 séances faciles de 20 à 30 min en mode ERG, intensité ajustable de ±5 %.
- Sortie libre : puissance fixe réglable de ±10 W.
- Tests FTP : rampe (arrêt automatique sous 50 rpm) et 20 minutes, avec validation de la nouvelle FTP.
- Protection ERG : consigne relâchée sous 40 rpm, rétablie au-dessus de 50 rpm.
- Fin de séance : NP, IF, TSS, temps par zone, sensation, note, bouton « Copier pour Claude ».
- Historique avec courbe puissance / FC, sauvegarde et restauration en fichier JSON.
- Enregistrement à 1 Hz sauvegardé au fil de l'eau ; une séance interrompue est récupérée au redémarrage.
- Mise à jour de l'appli depuis les GitHub Releases.

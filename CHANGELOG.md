# Journal des versions

Depuis le 20/12/2026 : tout se développe dans la 0.9, sur `main`, sans tag de version avant la V1.
Chaque push sur `main` publie un build 0.9.N (release « dev »).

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

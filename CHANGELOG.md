# Journal des versions

## v0.9.0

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

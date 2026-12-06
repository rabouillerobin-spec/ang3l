# Mettre ANG3L MANAGER en ligne avec Render

## Architecte IA de serveur

La génération de salons fonctionne sans clé externe grâce aux modèles locaux par thème. Pour activer les propositions Gemini, ajoute `GEMINI_API_KEY` dans les variables d’environnement du service Render (**Environment**), puis redémarre le service. La clé reste côté serveur et n’est jamais renvoyée au navigateur ; le dashboard n’affiche que son état actif/inactif. Ne place jamais cette clé dans `public/`, dans Git ou dans le code. En cas d’absence ou d’indisponibilité de Gemini, le mode local prend le relais automatiquement.

Le Blueprint `render.yaml` configure le bot Discord et son dashboard dans un seul service Node.js. Le disque persistant garde `data/` (configuration JSON et sessions) après les redémarrages. L'URL `RENDER_EXTERNAL_URL` fournie par Render sert automatiquement pour `BASE_URL` et le callback OAuth.

## Déploiement

1. Pousse le dépôt sur GitHub, puis ouvre le tableau de bord Render et choisis **New + > Blueprint**.
2. Connecte le dépôt `rabouillerobin-spec/ang3l`, sélectionne la branche `main` et crée le Blueprint.
3. Renseigne `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` et `DISCORD_CLIENT_SECRET` dans les champs secrets Render. Ne les ajoute jamais au dépôt ni à un message.
4. Attends que le premier déploiement fournisse l'URL `https://<nom-du-service>.onrender.com`.
5. Dans Discord Developer Portal > application > OAuth2, ajoute cette URL suivie de `/auth/discord/callback` dans les Redirects. Par exemple : `https://<nom-du-service>.onrender.com/auth/discord/callback`.
6. Ouvre l'URL Render depuis le téléphone. La page est publique ; la connexion Discord est requise pour le panel, qui limite les actions aux personnes ayant les permissions serveur nécessaires.

## Données et fonctionnement

Le Blueprint demande un service avec disque persistant, ce qui requiert une offre Render payante et entraîne un coût chez l'hébergeur. Vérifie le tarif affiché par Render avant de confirmer la création. Le service utilise une seule instance pour éviter que plusieurs processus modifient en même temps les mêmes fichiers JSON.

`data/` est exclu de Git. Les données locales ne sont donc pas téléversées avec le code et un nouveau service commence avec un fichier JSON neuf. Si tu veux conserver les réglages, partenariats ou annonces de ton instance locale, sauvegarde puis migre `data/manager.json` de manière privée vers le disque Render ; ne le commits pas et ne le colle pas dans un ticket ou une conversation.

Render attribue automatiquement `PORT` et `RENDER_EXTERNAL_URL`. Le secret de session est généré par Render. Les trois identifiants Discord restent dans les variables secrètes du service. Après chaque mise à jour poussée sur la branche liée, Render reconstruit le projet avec `npm ci` puis le lance avec `npm start`.

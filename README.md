# Spotifree

Lecteur React avec un backend Express et PostgreSQL pour un compte Spotify. Le serveur écoute sur
`http://127.0.0.1:5020` et lance une synchronisation au démarrage, puis toutes les cinq minutes.
Les MP3 et les pochettes restent sur le disque de cette machine. Sauvegarder à la fois la base
et le dossier des médias pour pouvoir restaurer la bibliothèque.

## Organisation du projet

| Dossier ou fichier | Rôle |
| --- | --- |
| [client/src/App.jsx](client/src/App.jsx) | Assemble la navigation, la bibliothèque, le lecteur et les fenêtres de dialogue |
| [client/src/pages](client/src/pages) | Accueil, navigation dans les collections et téléchargements |
| [client/src/components](client/src/components) | Composants regroupés par fonction dans `layout`, `library`, `player`, `dialogs`, `storage` et `shared` |
| [client/src/hooks](client/src/hooks) | Navigation, lecture, préférences, playlists et synchronisation du catalogue |
| [client/src/services](client/src/services) | Appels HTTP au backend via `LibraryApi` |
| [client/src/utils](client/src/utils) | Recherche, classement des titres et génération des mix |
| [client/src/styles](client/src/styles) | Feuilles de style par partie de l’interface, réunies dans `index.css` |
| [server/server.js](server/server.js) | Création des services, démarrage et arrêt du serveur |
| [server/app.js](server/app.js) et [server/routes](server/routes) | Application Express, API, connexion Spotify et gestion des erreurs |
| [server/services](server/services) | Bibliothèque, synchronisation, téléchargements, stockage et notifications |
| [server/services/audio](server/services/audio) | Sources audio, comparaison des titres et encodage |
| [server/repositories](server/repositories) | Requêtes et transactions PostgreSQL pour les albums, les titres et les téléchargements |
| [server/db](server/db) | Connexion, schéma et initialisation de la base |

## Écouter dans Spotifree

Une fois le backend configuré, lancer les deux commandes depuis la racine du projet dans deux terminaux distincts.

```sh
npm --prefix server start
npm --prefix client start
```

À la première installation, exécuter aussi `npm --prefix client ci` avant de lancer le client.
Ouvrir [Spotifree](http://127.0.0.1:5173/). Si le client tourne déjà, la commande affiche son adresse et se termine. Le premier terminal garde le serveur actif. Utiliser `Ctrl+C` dans ce terminal pour l’arrêter.
La bibliothèque se rafraîchit toutes les 30 secondes. L’accueil propose des raccourcis, des mix par artiste,
les écoutes récentes et les découvertes. Les vues Titres, Albums et Artistes affichent 24 éléments par page.
L’accueil, la recherche, les playlists et l’historique affichent uniquement les titres dont le MP3 est présent
sur le disque et non vide. Le menu de chaque titre permet de consulter sa source, de l’ajouter à une
playlist ou de le placer à la suite du titre en cours.

### Récupérer un titre manquant

Ouvrir **Téléchargements** avec la flèche en haut à droite. Les titres écoutés sur Spotify passent avant
les découvertes. Le bouton **Réessayer** remet un titre en échec dans la file. Les découvertes attendent
la prochaine pause Spotify. Si un fichier a été déplacé, le remettre à sa place suffit aussi.
La date affichée sous une erreur indique quand le titre pourra être traité à nouveau.

Au quatrième essai, le serveur compare aussi la liste des pistes de l’album sur YouTube Music.
Pour accepter une variante de titre en japonais, il vérifie l’artiste, l’album, le nombre de pistes,
la position du morceau, la version et la durée à deux secondes près.

Après quatre tentatives infructueuses, Spotifree recherche le morceau par artiste et titre via
[l’API Audius](https://api.audius.co/v1). Si Audius ne fournit pas de fichier valide, le serveur
essaie ensuite [hearthis.at](https://hearthis.at/api/). Il transmet uniquement l’artiste et le titre
aux deux catalogues. Le téléchargement est automatique pour les pistes publiques
dont l’artiste a activé le téléchargement gratuit. Il faut que le titre et l’artiste correspondent,
avec deux secondes de tolérance sur la durée annoncée et celle du fichier. Les fichiers de plus
de 100 Mio sont ignorés. Le lien conservé pointe vers la page du morceau. Aucun compte
n’est nécessaire pour les téléchargements publics testés. Les pistes payantes ou réservées
aux abonnés sont ignorées.

Si cette recherche échoue, le serveur revérifie Audius, puis hearthis.at tous les sept jours pendant les cycles
de synchronisation. Les titres qui attendent cette vérification ne bloquent pas les nouvelles
découvertes. Utilise **Réessayer** pour relancer aussi les autres sources.

Le lien **Spotify2MP3** ouvre la page du titre dans un autre onglet et transmet son identifiant public
au site. Le site [exclut les téléchargements automatisés en masse](https://spotify2mp3.com/terms).
Pour un fichier que tu as le droit de copier, choisir **Importer** à côté du titre. Le serveur accepte un MP3
de 40 Mio maximum, vérifie sa durée à dix secondes près et réécrit les métadonnées. Il conserve la pochette
de l’album et refuse d’écraser un MP3 disponible. Vérifie la version choisie à l’oreille, car deux versions
peuvent avoir la même durée.

Le mix du jour alterne jusqu’à 30 morceaux disponibles parmi tes écoutes et les découvertes.
Il est calculé localement. Le bouton + permet de garder une copie de cette sélection.
Les playlists, les titres aimés, le volume, le nom du profil et les 200 dernières lectures locales
restent dans ce navigateur, à cette adresse. Ces données ne sont pas envoyées à Spotify.
La page Historique rassemble les lectures locales et les écoutes remontées par Spotify.
La détection des pauses du crawler repose uniquement sur la lecture du compte Spotify.

Utiliser `Ctrl+K` pour chercher. Hors des champs et boutons actifs, utiliser `Espace` pour la lecture ou la pause
et les flèches gauche et droite pour reculer ou avancer de dix secondes.

## Installation du backend

Depuis `server/`, avec Node.js 22.9 ou plus récent, Python 3.12, FFmpeg et FFprobe dans le PATH.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp -n .env.example .env
```

1. Configurer PostgreSQL dans `.env`. Pour Supabase, utiliser le pooler de session et `DB_SSL=true`. Le certificat se trouve dans `db/`. Le rôle qui applique le schéma doit pouvoir lire et écrire l'historique protégé par RLS. Le propriétaire de la table le peut par défaut.
2. Dans le [tableau de bord Spotify](https://developer.spotify.com/dashboard), déclarer exactement `http://127.0.0.1:3000/callback` comme URI de redirection. Renseigner `CLIENT_ID` et `CLIENT_SECRET`.
3. Appliquer le schéma avec `npm run seed`. Ce script conserve les morceaux existants.
4. Lancer `npm start` et le laisser tourner. Le même processus sert l’API sur le port 5020 et la connexion Spotify sur le port 3000. Le frontend Vite utilise le port 5173.
5. Pour une première connexion ou une nouvelle autorisation, ouvrir [la connexion Spotify](http://127.0.0.1:5020/login) et autoriser `user-read-recently-played` et `user-read-currently-playing`. Spotify revient sur le port 3000. Le serveur enregistre le jeton dans `.env` puis redirige vers [la confirmation](http://127.0.0.1:3000/spotify). Le lien de retour est à usage unique. Le compte est repris au prochain cycle et aux démarrages suivants.
6. Ouvrir [Swagger](http://127.0.0.1:5020/api/) ou [l’état du crawler](http://127.0.0.1:5020/crawler/status). Pour désactiver le démarrage automatique, définir `CRAWLER_ENABLED=false`. La commande `npm run token` reste disponible pour lancer uniquement la connexion, sans l’API.

Les fichiers de configuration privés sont exclus de Git. Garder ce serveur local, car ses routes ne demandent pas de mot de passe. Les origines de développement locales sur les ports 3000 et 5173 sont acceptées. Pour une autre origine, définir `CLIENT_ORIGIN`.

## Notifications Discord

Dans `server/.env`, colle l’URL complète du webhook du salon après `DISCORD_WEBHOOK_URL=`, puis enregistre le fichier. Aucun jeton de bot n’est nécessaire. Le serveur relit la configuration au prochain ajout ou à la consultation de [son état](http://127.0.0.1:5020/health). Pour désactiver les annonces, vide la valeur. Garde cette URL secrète.

Le serveur annonce un morceau quand son premier MP3 est enregistré, y compris pour les découvertes et les imports manuels. Les écoutes répétées, les échecs et les titres déjà disponibles ne déclenchent aucune annonce. Les ajouts sont regroupés sur 30 secondes, avec au maximum dix titres par message. Chaque fiche contient le titre, l’artiste, l’album, la durée, le lien Spotify et la pochette si elle est disponible.

Dans `GET /health`, `discord.enabled` indique que le format du lien est accepté. `lastSentAt` indique le dernier envoi confirmé par Discord, `pending` le nombre de titres en attente et `lastError` la dernière erreur. La file reste en mémoire. Un arrêt brutal ou un changement de webhook peut donc supprimer les annonces en attente. Les erreurs Discord ne bloquent pas les téléchargements.

## Stockage local

`STORAGE_LIMIT_GB=100` dans `server/.env` limite les MP3 et les pochettes de Spotifree à 100 Go (1 Go = 1 000 000 000 octets). Redémarre le backend après avoir modifié cette valeur. La jauge est visible dans **Téléchargements** et **Paramètres**, ainsi que dans la barre du haut sur grand écran. Elle indique la place restante dans le quota de Spotifree. Les fichiers temporaires de conversion utilisent aussi de l’espace sur le disque pendant le traitement.

À 80 % du quota, le webhook Discord reçoit une alerte. Après confirmation, le fichier `.spotifree-storage-alert` du dossier média évite de répéter l’alerte au redémarrage. L’alerte se réactive quand la bibliothèque repasse sous le seuil.

Si le prochain fichier dépasse le quota ou si le disque a moins de 2 Gio libres, Spotifree suspend les téléchargements, les découvertes et les imports. Les morceaux existants et la synchronisation des écoutes restent accessibles. Rien n’est supprimé automatiquement. Le serveur actualise le compteur à chaque ajout et vérifie les changements externes au prochain contrôle après une minute. Les téléchargements reprennent au prochain cycle où il y a assez de place.

## Fonctionnement

- La synchronisation lit les [50 écoutes les plus récentes](https://developer.spotify.com/documentation/web-api/reference/get-recently-played). Chaque paire morceau et date est unique. Après une longue interruption, les écoutes au-delà de cette fenêtre peuvent manquer. Les pistes locales, podcasts et entrées incomplètes sont ignorés.
- Si Spotify confirme une pause ou répond HTTP 204, cinq recherches au maximum explorent des pages aléatoires des artistes récemment écoutés. Les [recommandations Spotify](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api) sont restreintes pour les nouvelles applications. Les découvertes ne créent pas d'écoute. La file de découvertes est limitée à 100 titres en attente. Elle se remplit au fil des cycles, sans limite fixe pour la taille totale de la bibliothèque.
- Les titres écoutés ont priorité. Une lecture en cours ou un état inconnu bloque le démarrage de nouvelles découvertes. Les transferts déjà lancés peuvent finir. Le serveur respecte le délai `Retry-After` de Spotify.
- Spotify fournit les métadonnées et les pochettes. Pour les morceaux dont tu peux télécharger une copie, [yt-dlp](https://github.com/yt-dlp/yt-dlp) cherche sur YouTube. Les nouvelles tentatives consultent aussi le catalogue YouTube Music via `ytmusicapi`. Si la dernière recherche ne trouve aucun résultat fiable, le serveur essaie SoundCloud. Il compare le titre, l’artiste et la durée avec une marge de dix secondes maximum, réduite à deux secondes pour les variantes de titre sur YouTube Music et pour SoundCloud. FFmpeg encode le MP3 avec ses métadonnées. La version audio et la qualité peuvent différer de Spotify. Le champ `source_url` permet de vérifier la source retenue. Les recherches transmettent aux services concernés le nom de l’artiste, le titre et parfois l’album. Les jetons Spotify et les accès PostgreSQL restent sur le serveur.
- Deux transferts audio et deux pochettes peuvent avancer simultanément. Chaque fichier est publié par renommage après succès. Les tentatives suivantes varient la recherche et attendent 5, 10 puis 20 minutes au minimum avant le passage à Audius. Les réservations interrompues expirent après 10 minutes. Les transferts cessent de démarrer sous 2 Gio libres.
- Le dossier par défaut est `server/media/<idSpotifyAlbum>/`. Il contient `cover.jpg` et un fichier `<idSpotifyTitre>.mp3` par morceau. Pour changer de disque, déplacer ce dossier et définir `MEDIA_DIR` avant le redémarrage. Pour utiliser une autre installation récente de yt-dlp, définir `YTDLP_PATH`.

## API pour le frontend

Les chemins relatifs sont à résoudre par rapport à l’origine de l’API. Les identifiants dans les routes sont les entiers PostgreSQL.

| Requête | Résultat |
| --- | --- |
| `GET /tracks?limit=50&offset=0` | Titres uniques, ajouts récents en premier |
| `GET /history?limit=50&offset=0` | Une ligne par écoute avec `played_at`, dates décroissantes |
| `GET /tracks/:id/audio` | MP3 pour une balise audio, compatible HTTP Range |
| `POST /tracks/:id/retry` | Remet un titre en échec ou absent du disque dans la file |
| `POST /tracks/:id/import` | Corps binaire `audio/mpeg` de 40 Mio maximum, réponse 204 en cas de succès |
| `GET /albums/:id/cover` | Pochette JPEG locale |
| `GET /crawler/status` | Lecture, dernier cycle, découvertes, erreurs, tâches actives et stockage local (`storage`) |
| `POST /crawler/start`, `POST /crawler/stop` | Démarrer ou arrêter la collecte et les transferts |
| `POST /crawler/crawl` | Lancer un cycle unique quand le minuteur est arrêté |
| `GET /health` | État du serveur, du crawler et des notifications Discord |

Les listes acceptent de 1 à 200 lignes par page. Utiliser `title`, `artist`, `album`, `duration` en millisecondes et `cover_url`. Cette dernière pointe sur Spotify en attendant la copie locale. `audio_url` reste nul jusqu'à ce que `download_status` vaille `completed`. Afficher `last_error` en cas d'échec. `discovery` distingue les suggestions non écoutées. `spotify_url` renvoie vers le morceau d’origine. Voir les [règles de présentation Spotify](https://developer.spotify.com/documentation/design) pour l’affichage des pochettes et des liens.

## Vérifications

Depuis la racine du projet, les deux projets utilisent la même [configuration Prettier](.prettierrc.json). Pour appliquer le formatage, remplace `format:check` par `format`. Ces commandes ciblent les sources JavaScript, JSX, CSS, HTML et les tests. Elles laissent les médias, les secrets et les fichiers générés intacts.

```sh
npm --prefix client run format:check
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix server run format:check
npm --prefix server run lint
npm --prefix server test -- --runInBand
```

Les tests utilisent PostgreSQL embarqué via PGlite, un dossier temporaire et des réponses simulées. Ils n’accèdent pas au compte Spotify ni à la base configurée.

## Avant un commit

Depuis la racine, lance `python3 scripts/check-git.py` après avoir ajouté tes fichiers à l’index. Le contrôle vérifie les fichiers préparés pour le commit, recherche des formats de secrets courants et compare leur contenu aux valeurs sensibles de tes fichiers locaux `.env`. Il ne remplace pas une revue du diff.

Garde les identifiants dans `server/.env`. Seul le modèle vide `server/.env.example` doit être publié. Les variables `VITE_*` sont accessibles au navigateur. Ne mets jamais de secret dans ces variables. Conserve aussi les sauvegardes, les exports SQL et les médias hors du dépôt.

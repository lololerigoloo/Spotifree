# Spotifree

Écoute la musique stockée sur ton ordinateur depuis ton PC ou ton téléphone. Crée tes playlists, demande un mix à ton DJ et reprends le même morceau sur un autre appareil.

**Déjà installé ?** Ouvre [Spotifree sur le PC](http://127.0.0.1:5173/). Pour une première installation, commence par [installer Spotifree](#installer-spotifree).

[Docker](#installer-avec-docker-compose) · [GitHub Actions](#publier-une-version-avec-github-actions) · [Lecture](#écouter-et-organiser-ta-musique) · [Mon DJ](#mon-dj) · [Téléphone](#écouter-sur-ton-téléphone) · [Dépannage](#dépannage)

## Démarrer Spotifree

Depuis la racine du projet, ouvre deux terminaux et laisse-les ouverts pendant l’écoute.

| Terminal | Commande | Rôle |
| --- | --- | --- |
| 1 | `npm --prefix server start` | Démarre la bibliothèque, le serveur et l’accès mobile |
| 2 | `npm --prefix client start` | Démarre l’interface du PC |

Quand le serveur est prêt, ouvre **[http://127.0.0.1:5173](http://127.0.0.1:5173/)**. Pour arrêter Spotifree, fais `Ctrl+C` dans chaque terminal. Arrêter le serveur coupe aussi l’accès du téléphone.

## Se connecter

1. Choisis **Créer un compte**.
2. Entre ton courriel et un mot de passe unique de 12 à 256 caractères. Confirme-le et appuie sur **Créer mon compte**.
3. La première connexion est automatique. Sur tes autres appareils, choisis **Se connecter** avec les mêmes identifiants.

Si tu as déjà un identifiant configuré dans `server/.env`, utilise-le dans **Courriel ou ancien identifiant**. Créer un autre compte ouvre un profil distinct. Pour changer de compte, ouvre ton profil puis **Paramètres → Se déconnecter**.

Ta session dure 30 jours, même après un redémarrage du serveur. Ton **compte Spotifree** conserve tes préférences. Le **compte Spotify** connecté au serveur alimente la bibliothèque commune.

> **Réseau privé uniquement.** En HTTP, les mots de passe et les cookies de session circulent en clair. Utilise un mot de passe différent de celui de Spotify et n’expose pas le serveur à Internet. Toute personne ayant accès à la page d’inscription peut créer un compte et consulter la bibliothèque commune.
### Première ouverture

Sur le PC qui héberge Spotifree, connecte-toi avec le compte principal (`admin` par défaut avec Docker). L’assistant apparaît si Spotify n’est pas encore configuré. Tu peux le rouvrir dans **Profil → Paramètres → Bibliothèque et Spotify**. Ces réglages sont communs à tous les profils du serveur.

1. Garde le dossier proposé ou indique le chemin absolu d’un dossier vide dédié à Spotifree. Avec Docker, choisis le volume monté ou un sous-dossier direct. Pour changer le dossier hôte, il faut modifier le montage Docker. Le changement de dossier est bloqué si la bibliothèque contient des fichiers ou si une synchronisation est en cours.
2. Dans le [tableau de bord Spotify](https://developer.spotify.com/dashboard), crée ou ouvre ton application Web API et enregistre exactement `http://127.0.0.1:3000/callback` comme URI de redirection.
3. Copie le **Client ID** dans Spotifree, clique sur **Enregistrer et connecter Spotify** et autorise l’accès sur Spotify. La synchronisation démarre automatiquement. Tu peux aussi enregistrer uniquement le dossier et connecter Spotify plus tard.

Aucun secret client à saisir. Le serveur conserve le chemin et le jeton de renouvellement dans `server/.setup.json` ou `/data/.setup.json` sous Docker. Garde ce fichier privé. Les réglages de l’assistant prennent priorité sur les anciennes valeurs Spotify et le dossier de `.env`. Une installation déjà connectée conserve sa configuration tant que tu ne la modifies pas.


## Écouter et organiser ta musique

Depuis **Accueil**, sélectionne un titre ou un **Mix du jour** pour lancer la lecture. Pour retrouver un album ou un artiste précis, utilise la recherche. Seuls les titres dont le fichier audio est disponible apparaissent dans les résultats.

| Tu veux… | Action |
| --- | --- |
| Garder un morceau | Utilise le bouton de favori du lecteur. Retrouve le morceau dans **Titres aimés**. |
| Choisir le prochain morceau | Ouvre **⋯ → Écouter ensuite** sur le titre. |
| Voir la suite du mix | Ouvre **File d’attente** dans le lecteur et sélectionne un titre pour y accéder. |
| Créer une playlist | Sur mobile, touche **Créer**. Depuis un morceau, choisis **⋯ → Ajouter à une playlist → Nouvelle playlist**. |
| Retirer un morceau | Dans la playlist, sélectionne **⋯ → Retirer de cette playlist**. Le fichier reste dans la bibliothèque. |
| Retrouver un titre entendu récemment | Ouvre **Historique**. Cette vue rassemble tes lectures Spotifree et les écoutes du compte Spotify partagé. |

Sur ordinateur, utilise **Ctrl + K** pour chercher, **Espace** pour lire ou mettre en pause, et **← / →** pour reculer ou avancer de 10 secondes. Pour contrôler la lecture au clavier, quitte d’abord le champ de recherche.

## Mon DJ

Depuis l’accueil, ouvrir **Mon DJ**. Laisser le champ vide pour une sélection personnalisée ou écrire
« du rock des années 2000 », « rap ou jazz », « mes favoris » ou le nom d’un artiste.
Les suggestions dépendent de la bibliothèque. Le bouton **Remélanger** change le premier titre
quand plusieurs morceaux sont disponibles. Pendant la lecture, toucher le titre du mix en haut
du lecteur agrandi pour changer de demande.

Le DJ utilise uniquement les titres disponibles et lit chaque morceau en entier, sans voix ni fondu.
Le tirage favorise les artistes écoutés et les favoris, réduit le poids des passages rapides
et réserve régulièrement une place aux titres absents des favoris et de l’historique chargé.
À la fin d’une sélection de plusieurs titres, il renouvelle l’ordre de lecture.
Les demandes sont interprétées localement par mots-clés. Les ambiances reposent sur des associations
de genres, sans analyse du son.

## Écouter sur ton téléphone

1. Connecte ton téléphone au même Wi-Fi privé que l’ordinateur. Laisse le PC allumé et le serveur en marche.
2. Sur le PC, avec le compte principal, ouvre **Profil → Paramètres → Accès mobile**.
3. Sur le téléphone, ouvre l’adresse affichée, par exemple `http://192.168.1.20:5080`. Utilise bien l’adresse indiquée par ton PC. Sur le téléphone, `127.0.0.1` désigne le téléphone lui-même.
4. Connecte-toi avec le même compte Spotifree. Sur iPhone, ouvre le menu de partage de Safari et choisis **Sur l’écran d’accueil** pour créer un raccourci.

### Gestes du lecteur

- Touche la barre du morceau en bas de l’écran pour ouvrir le grand lecteur.
- Glisse la pochette vers la gauche pour passer au titre suivant, ou vers la droite pour revenir au précédent.
- Fais glisser le curseur de progression pour avancer ou reculer dans le morceau.
- Glisse verticalement sur la pochette ou touche le chevron pour réduire le lecteur.

### Passer du PC au téléphone

Lance un morceau sur le PC, puis ouvre Spotifree sur ton téléphone. Le lecteur affiche automatiquement le morceau en pause, sa position et la file d’attente. **Appuie sur Lecture sur le téléphone** pour mettre le PC en pause. Le transfert fonctionne aussi dans l’autre sens.

La position est enregistrée toutes les quatre secondes pendant la lecture, ainsi qu’à la pause et après un déplacement dans le morceau. Pour retrouver un passage précis, mets la lecture en pause et attends quelques secondes avant de changer d’appareil.

Les favoris, les playlists, le nom du profil, les écoutes et les titres passés sont synchronisés par compte. Le volume reste propre à chaque appareil. La lecture nécessite une connexion au serveur, même avec le raccourci sur l’écran d’accueil.

## Gérer la bibliothèque

Sur le PC, le compte principal peut ouvrir **Profil → Paramètres → Contrôler le crawler**. Ce service relève les écoutes Spotify toutes les cinq minutes et recherche des découvertes quand Spotify est en pause. Tu peux régler les genres préférés, la place des surprises et l’influence des favoris. Ces réglages agissent sur les futurs ajouts. Pour changer uniquement ce que tu écoutes maintenant, utilise **Mon DJ**.

La bibliothèque s’actualise toutes les 30 secondes. Ouvre **Téléchargements** pour suivre les titres en attente et vérifier l’espace disponible.

### Récupérer un titre manquant

Ouvrir **Téléchargements** avec la flèche en haut à droite. Les titres écoutés sur Spotify passent avant
les découvertes. Le bouton **Réessayer** remet un titre en échec dans la file. Les découvertes attendent
la prochaine pause Spotify. Si un fichier a été déplacé, le remettre à sa place suffit aussi.
La date affichée sous une erreur indique quand le titre pourra être traité à nouveau.

Pour un fichier que tu as le droit de copier, choisir **Importer** à côté du titre. Le serveur accepte un MP3
de 40 Mio maximum, vérifie sa durée à dix secondes près et réécrit les métadonnées. Il conserve la pochette
de l’album et refuse d’écraser un MP3 disponible. Vérifie la version choisie à l’oreille, car deux versions
peuvent avoir la même durée.

## Dépannage

| Problème | À vérifier |
| --- | --- |
| « Connexion impossible » | Ouvre [l’état du serveur](http://127.0.0.1:5020/health) sur le PC. Si la page ne répond pas, vérifie le premier terminal. Après un changement de configuration, redémarre le serveur et utilise une adresse en `http://`. |
| Compte temporairement bloqué | Après cinq échecs en cinq minutes, attends une minute avant de réessayer. |
| Port 5173 occupé | Essaie d’ouvrir [l’interface déjà lancée](http://127.0.0.1:5173/). Si une ancienne instance tourne, arrête-la dans son terminal avant de relancer le client. |
| Le téléphone ne trouve pas le PC | Vérifie le Wi-Fi, le réglage `MOBILE_HOST` et l’adresse dans **Accès mobile**. Si l’adresse a changé, redémarre le serveur et actualise ton raccourci. |
| Le téléphone affiche une ancienne interface | Depuis la racine du projet, lance `npm --prefix client run build`, puis rouvre l’application sur le téléphone. |
| Les playlists sont différentes | Vérifie que le compte est identique sur les deux appareils. Rouvre chaque ancien navigateur avec son compte d’origine et laisse la synchronisation se terminer avant d’effacer ses données. |

## Installer avec Docker Compose

Cette installation utilise une **nouvelle base PostgreSQL locale** et un dossier de médias vide. Elle ne copie aucune donnée de l’installation classique. Si tu utilises déjà Spotifree, conserve ton installation et tes sauvegardes. Arrête les serveurs classiques avant de lancer Docker sur les mêmes ports.

### Installation automatique sur Linux et macOS

Installe Docker avec Compose v2 ou plus récent, Bash, curl et OpenSSL. Démarre Docker, puis exécute cette commande depuis ton compte habituel, sans cloner le dépôt.

```bash
curl -fsSL https://raw.githubusercontent.com/lololerigoloo/Spotifree/main/install.sh -o install-spotifree.sh && bash install-spotifree.sh
```

Tu peux [lire le script](install.sh) avant de le lancer. Il crée `~/spotifree`, télécharge `compose.yaml`, génère deux mots de passe dans un fichier privé `.env`, lance les services et vérifie que l’API répond. Pour choisir un autre dossier vide, passe son chemin à la commande, par exemple `bash install-spotifree.sh "$HOME/ecole/container"`. Utilise uniquement un dossier de confiance.

Ouvre [Spotifree](http://127.0.0.1:5020/) sur ce PC. Pour retrouver les identifiants du compte principal, exécute les commandes suivantes dans un terminal privé.

```bash
cd ~/spotifree
grep '^ADMIN_' .env
```

Suis les étapes de la [première ouverture](#première-ouverture). Conserve le fichier `.env` avec tes sauvegardes privées. Relancer le script dans le même dossier conserve la configuration existante. Pour mettre à jour l’image, utilise les commandes du tableau ci-dessous depuis le dossier d’installation.

### Installation manuelle

Télécharge [compose.yaml](compose.yaml) et [.env.example](.env.example) dans un même dossier.

1. Copie `.env.example` en `.env` dans ce dossier. Ce fichier est distinct de `server/.env`.
2. Définis deux mots de passe uniques et différents pour `DB_PASSWORD` et `ADMIN_PASSWORD`. Note le premier en lieu sûr. PostgreSQL l’utilise à la création du volume. Le modifier dans le fichier seul ne change pas le mot de passe de la base existante.
3. Dans ce dossier, exécute `docker compose up -d`. Docker télécharge les images et initialise la base.
4. Ouvre [Spotifree sur le PC](http://127.0.0.1:5020/) et connecte-toi avec `admin` et ton mot de passe administrateur. Le client et l’API partagent le port 5020. Cette configuration Docker limite l’accès au PC. Pour le téléphone, utilise l’[installation classique](#installer-spotifree).
5. Connecte-toi avec le compte principal sur ce PC et suis les étapes de la [première ouverture](#première-ouverture).

| Besoin | Commande |
| --- | --- |
| Voir les erreurs de démarrage | `docker compose logs --tail 80 app` |
| Arrêter en conservant les données | `docker compose down` |
| Récupérer une nouvelle version | `docker compose pull app` puis `docker compose up -d` |
| Utiliser une version précise | Définir `SPOTIFREE_IMAGE=ghcr.io/lololerigoloo/spotifree:v1.0.0` dans `.env` avec une version publiée, puis relancer Compose |

Sauvegarde les volumes `postgres` et `data` avant une mise à jour. Le second contient notamment les médias et le jeton Spotify. **Ne lance pas `docker compose down -v` sur ton installation** car cette option supprime les volumes.

### Utiliser son propre dossier de musique

L’image publiée ne contient aucun morceau de la bibliothèque du développeur. Chaque installation démarre avec sa propre base et sa propre bibliothèque vide. Les comptes connectés à un même serveur partagent les morceaux de ce serveur.

Pour choisir un dossier visible sur ton ordinateur, télécharge [compose.music.yaml](compose.music.yaml) à côté de `compose.yaml` avant le premier démarrage. Crée un dossier vide nommé `music` à côté des deux fichiers, ou indique dans `.env` le chemin absolu d’un dossier dédié avec `MUSIC_DIR`. Le compte du conteneur (UID 1000 sous Linux) doit pouvoir y écrire. Lance ensuite :

```sh
docker compose -f compose.yaml -f compose.music.yaml up -d
```

Utilise les deux options `-f` à chaque démarrage et mise à jour. Sauvegarde aussi ce dossier. Sur une installation existante, ce montage masque les anciens médias du volume sans les effacer. Copie-les avant de basculer. Déposer directement des MP3 dans ce dossier ne les inscrit pas automatiquement au catalogue.

## Publier une version avec GitHub Actions

Le [workflow Spotifree](.github/workflows/spotifree.yml) s’exécute sur GitHub après l’envoi de ces fichiers au dépôt. Aucun mot de passe personnel, accès à Supabase ou secret Spotify n’est nécessaire dans GitHub Actions.

| Événement | Résultat si les contrôles réussissent |
| --- | --- |
| Pull request vers `main` | Tests, construction et démarrage temporaire de l’image sans publication |
| Push sur `main` ou lancement manuel sur `main` | Publication de `latest` et de `sha-<commit>` |
| Push d’une étiquette comme `v1.0.0` | Publication de `v1.0.0` et de `sha-<commit>` sans déplacer `latest` |

1. Dans **Actions → Spotifree**, ouvre l’exécution pour suivre les tâches `check` et `image`. Pour relancer manuellement, choisis **Run workflow → main**.
2. Les tests utilisent des données temporaires. Le workflow construit une image Linux AMD64, démarre PostgreSQL et Spotifree, puis vérifie l’API, la page d’accueil et la connexion administrateur.
3. GitHub publie l’image dans **Packages** avec son jeton temporaire `GITHUB_TOKEN`. Si l’image reste privée, les utilisateurs autorisés doivent se connecter via `docker login ghcr.io` avec un jeton classique doté de `read:packages`. Pour autoriser le téléchargement anonyme, vérifie le contenu de l’image avant de choisir la visibilité publique dans **Package settings**.
4. Pour marquer une version, depuis le commit à publier, exécute `git tag v1.0.0` puis `git push origin v1.0.0` en adaptant le numéro. Les installations existantes se mettent à jour uniquement lorsque leur utilisateur relance les commandes de mise à jour.

## Installer Spotifree

Depuis la racine du projet, installe les dépendances du client et prépare la version mobile.

```sh
npm --prefix client ci
npm --prefix client run build
```

### Préparer le serveur

Depuis `server/`, avec Node.js 22.13 ou plus récent, Python 3.12, FFmpeg et FFprobe dans le PATH.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp -n .env.example .env
```

Dans `server/.env`, renseigne `ADMIN_USERNAME` et `ADMIN_PASSWORD` pour le compte principal. Pour activer l’accès mobile, mets `MOBILE_HOST=auto` ou indique l’adresse IPv4 privée du PC. Laisse cette valeur vide pour désactiver l’accès mobile. Redémarre le serveur après chaque modification.

1. Configurer PostgreSQL dans `.env`. Pour Supabase, utiliser le pooler de session et `DB_SSL=true`. Le certificat se trouve dans `db/`. Le rôle qui applique le schéma doit pouvoir lire et écrire l'historique protégé par RLS. Le propriétaire de la table le peut par défaut.
2. Appliquer le schéma avec `npm run seed`. Ce script conserve les morceaux existants.
3. Lancer `npm start` et le laisser tourner. Le même processus sert l’API sur le port 5020 et la connexion Spotify sur le port 3000. Le frontend Vite utilise le port 5173.

4. Ouvrir [Swagger](http://127.0.0.1:5020/api/) ou [l’état du crawler](http://127.0.0.1:5020/crawler/status) pour vérifier le serveur.

Une fois le serveur lancé, ouvre un autre terminal à la racine du projet et lance `npm --prefix client start`. Rejoins ensuite [l’écran de connexion](#se-connecter).

## Notifications Discord

Dans `server/.env`, colle l’URL complète du webhook du salon après `DISCORD_WEBHOOK_URL=`, puis enregistre le fichier. Aucun jeton de bot n’est nécessaire. Le serveur relit la configuration au prochain ajout ou à la consultation de [son état](http://127.0.0.1:5020/health). Pour désactiver les annonces, vide la valeur. Garde cette URL secrète.

Le serveur annonce un morceau quand son premier MP3 est enregistré, y compris pour les découvertes et les imports manuels. Les écoutes répétées, les échecs et les titres déjà disponibles ne déclenchent aucune annonce. Les ajouts sont regroupés sur 30 secondes, avec au maximum dix titres par message. Chaque fiche contient le titre, l’artiste, l’album, la durée, le lien Spotify et la pochette si elle est disponible.

Dans `GET /health`, `discord.enabled` indique que le format du lien est accepté. `lastSentAt` indique le dernier envoi confirmé par Discord, `pending` le nombre de titres en attente et `lastError` la dernière erreur. La file reste en mémoire. Un arrêt brutal ou un changement de webhook peut donc supprimer les annonces en attente. Les erreurs Discord ne bloquent pas les téléchargements.

## Stockage local

`STORAGE_LIMIT_GB=100` dans `server/.env` limite les MP3 et les pochettes de Spotifree à 100 Go (1 Go = 1 000 000 000 octets). Redémarre le backend après avoir modifié cette valeur. La jauge est visible dans **Téléchargements** et **Paramètres**, ainsi que dans la barre du haut sur grand écran. Elle indique la place restante dans le quota de Spotifree. Les fichiers temporaires de conversion utilisent aussi de l’espace sur le disque pendant le traitement.

À 80 % du quota, le webhook Discord reçoit une alerte. Après confirmation, le fichier `.spotifree-storage-alert` du dossier média évite de répéter l’alerte au redémarrage. L’alerte se réactive quand la bibliothèque repasse sous le seuil.

Si le prochain fichier dépasse le quota ou si le disque a moins de 2 Gio libres, Spotifree suspend les téléchargements, les découvertes et les imports. Les morceaux existants et la synchronisation des écoutes restent accessibles. Rien n’est supprimé automatiquement. Le serveur actualise le compteur à chaque ajout et vérifie les changements externes au prochain contrôle après une minute. Les téléchargements reprennent au prochain cycle où il y a assez de place.

## Données et sauvegardes

Sauvegarde PostgreSQL et le dossier des médias ensemble. Le schéma `spotifree_private` contient les profils, les identifiants, les favoris, les sessions et la reprise de lecture. Les nouveaux mots de passe sont hachés avec scrypt et un sel individuel. Le courriel sert d’identifiant sans vérification par courriel. Le serveur importe les anciens favoris et sessions SQLite au démarrage. Conserve `server/accounts.sqlite` comme sauvegarde.

### Genres et pochettes

Le premier appel authentifié à `GET /dj/genres` lance l’identification des genres en arrière-plan.
Les genres du crawler sont réutilisés. Le serveur interroge Spotify si l’identifiant est connu. Si nécessaire, il recherche le nom
de l’artiste principal chez [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API), puis auprès
de la [recherche d’artistes Apple](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/)
en secours. Les demandes du DJ et les préférences personnelles ne sont pas envoyées à ces services.
PostgreSQL conserve les genres dans `artists.genres` avec une réactualisation après 28 jours.
La table `music_artists` relie les titres aux artistes dans l’ordre des crédits. Les anciens crédits
sont découpés sur la virgule suivie d’une espace. Les nouvelles synchronisations utilisent la liste Spotify.
Lancer `npm --prefix server run artists` pour migrer une installation existante.
Au premier démarrage avec l’ancienne table SQLite, le serveur reprend les dernières données,
vérifie les liens puis renomme cette table en `artist_genres_backup`. Un artiste peut avoir plusieurs styles ou rester sans genre connu.

La couleur des pochettes est enregistrée dans `album.cover_color` à chaque nouveau téléchargement. Pour une base existante, lancer `npm --prefix server run colors` depuis la racine avec la configuration du serveur (ou `npm run colors` depuis `server/`). La commande ajoute la colonne manquante et analyse avec FFmpeg les JPEG locaux sans couleur enregistrée. Elle peut être relancée sans recalculer les albums déjà traités.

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

# Spotifree

Spotifree est un lecteur de musique qui fonctionne sur votre ordinateur, dans un navigateur. Vous pouvez y écouter vos morceaux, créer des playlists et demander à **Mon DJ** de composer un mix à partir de votre bibliothèque.

**La bibliothèque est vide au départ.** Vous pouvez connecter Spotify pour retrouver vos écoutes récentes. Seuls les morceaux dont un fichier audio est disponible dans Spotifree sont lisibles. L’installation Docker décrite ici donne accès à Spotifree uniquement sur l’ordinateur où vous l’installez.

## 1. Préparer votre ordinateur

Ce guide s’adresse aux utilisateurs de **Linux et macOS**. Prévoyez une connexion Internet et de l’espace disque pour votre musique.

Installez [Docker Desktop](https://www.docker.com/products/docker-desktop/), ouvrez-le et attendez la fin du démarrage. Sous Linux, vous pouvez aussi utiliser Docker Engine avec le module Compose v2 ou plus récent.

Ouvrez l’application **Terminal** et exécutez ces deux commandes, une ligne à la fois.

```bash
docker info
docker compose version
```

Si la première affiche les informations du serveur et la seconde un numéro de version, vous pouvez continuer. En cas d’erreur, consultez le [dépannage](#dépannage).

## 2. Installer Spotifree

Copiez le bloc suivant dans le terminal. Il télécharge [le script d’installation](install.sh) depuis GitHub et le lance. Vous n’avez pas besoin de télécharger le projet ni d’installer Node.js ou PostgreSQL.

```bash
curl -fsSL https://raw.githubusercontent.com/lololerigoloo/Spotifree/main/install.sh -o install-spotifree.sh && bash install-spotifree.sh
```

Le script crée le dossier `~/spotifree`, génère vos mots de passe et démarre l’application et sa base de données. Le premier téléchargement peut prendre quelques minutes. Attendez que le terminal affiche **Ouvre http://127.0.0.1:5020/**.

## 3. Se connecter pour la première fois

Le compte principal existe déjà. Pour afficher ses identifiants, exécutez cette commande dans un terminal privé.

```bash
grep '^ADMIN_' ~/spotifree/.env
```

1. Ouvrez **[Spotifree](http://127.0.0.1:5020/)** sur le même ordinateur.
2. Dans **Courriel ou ancien identifiant**, saisissez `admin`.
3. Dans **Mot de passe**, copiez uniquement la valeur après `ADMIN_PASSWORD=`, puis cliquez sur **Se connecter**.

Ajoutez la page à vos favoris. Vous pouvez fermer le terminal et continuer à écouter votre musique tant que Docker fonctionne.

## 4. Connecter Spotify

Cette étape permet à Spotifree de consulter vos écoutes récentes. Votre mot de passe Spotify reste sur le site de Spotify.

1. Ouvrez le [tableau de bord Spotify](https://developer.spotify.com/dashboard) et créez une application utilisant **Web API**.
2. Dans **Redirect URIs**, ajoutez exactement `http://127.0.0.1:3000/callback` et enregistrez.
3. Gardez la page des paramètres ouverte pour retrouver le **Client ID** et le **Client Secret**.

### Autoriser Spotifree à accéder à vos écoutes

Si un assistant apparaît, saisissez le **Client ID**, autorisez Spotify et passez à [Retrouver vos premiers morceaux](#retrouver-vos-premiers-morceaux).

Sans assistant, ouvrez le fichier de configuration dans le terminal.

```bash
cd ~/spotifree
nano .env
```

Conservez les lignes existantes. Ajoutez les trois lignes suivantes en remplaçant les deux premières valeurs par celles du tableau de bord Spotify.

```dotenv
CLIENT_ID=votre_identifiant
CLIENT_SECRET=votre_secret
CRAWLER_ENABLED=true
```

Enregistrez avec **Ctrl + O**, validez avec **Entrée**, puis quittez avec **Ctrl + X**. Appliquez les réglages.

```bash
docker compose up -d
```

Ouvrez [Connecter Spotify](http://127.0.0.1:5020/login) sur le même ordinateur et autorisez l’accès. Gardez le fichier `.env` privé, il contient vos mots de passe et votre secret Spotify.

### Retrouver vos premiers morceaux

Spotifree vérifie vos écoutes toutes les cinq minutes. Ouvrez **Historique** pour retrouver les écoutes détectées et **Accueil** pour lire les titres disponibles. Les profils d’une même installation partagent la bibliothèque et la connexion Spotify. Chacun garde ses favoris et ses playlists.

## Arrêter, relancer ou mettre à jour Spotifree

Dans un nouveau terminal, commencez par rejoindre le dossier d’installation.

```bash
cd ~/spotifree
```

| Action | Commande |
| --- | --- |
| Arrêter Spotifree | `docker compose stop` |
| Relancer Spotifree | `docker compose start` |
| Vérifier que les services fonctionnent | `docker compose ps` |
| Installer la dernière version | `docker compose pull app && docker compose up -d` |

Docker conserve vos morceaux et vos données dans deux volumes nommés `data` et `postgres`. **Évitez `docker compose down -v`**, qui supprime ces volumes. Sauvegardez les deux volumes et le fichier `.env` avant de changer d’ordinateur.

## Dépannage

| Problème | Que faire ? |
| --- | --- |
| `permission denied` avec `docker.sock` | Sous Linux, suivez le [guide officiel des permissions Docker](https://docs.docker.com/engine/install/linux-postinstall/), puis fermez et rouvrez votre session. |
| `no configuration file provided` | Exécutez `cd ~/spotifree` avant les commandes Compose. Si vous avez seulement lancé `docker pull`, reprenez [l’étape 2](#2-installer-spotifree). |
| La page ne s’ouvre pas | Vérifiez que Docker est démarré. Dans `~/spotifree`, lancez `docker compose up -d`, puis ouvrez [Spotifree](http://127.0.0.1:5020/). Si la page reste inaccessible, consultez `docker compose logs --tail 50 app`. |
| Spotify refuse l’adresse de retour | Vérifiez que l’adresse enregistrée est exactement `http://127.0.0.1:3000/callback`, sans barre oblique finale. |

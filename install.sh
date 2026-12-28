#!/usr/bin/env bash
set -euo pipefail

install_spotifree() (
    umask 077
    local destination=${1:-"$HOME/spotifree"}
    local source=https://raw.githubusercontent.com/lololerigoloo/Spotifree/main/compose.yaml
    for tool in docker curl openssl; do
        command -v "$tool" >/dev/null || { echo "Installe $tool avant de continuer." >&2; exit 1; }
    done
    docker compose version >/dev/null
    docker info >/dev/null || { echo "Vérifie que Docker fonctionne et que ton compte y a accès." >&2; exit 1; }

    mkdir -p -- "$destination"
    cd -- "$destination"
    for file in compose.yaml .env; do
        if [[ -L $file || ( -e $file && ! -f $file ) ]]; then
            echo "Fichier non pris en charge dans $PWD : $file" >&2
            exit 1
        fi
    done
    if [[ -f compose.yaml && ! -f .env ]]; then
        echo "Un compose.yaml existe déjà. Restaure son .env ou choisis un dossier vide." >&2
        exit 1
    fi
    tmp=$(mktemp -d .spotifree-install.XXXXXXXX)
    trap 'rm -rf -- "$tmp"' EXIT
    if [[ ! -f compose.yaml ]]; then
        curl -fsSL --proto '=https' --retry 3 "$source" -o "$tmp/compose.yaml"
        if [[ ! -f .env ]]; then
            db=$(openssl rand -hex 32)
            admin=$(openssl rand -hex 16)
            printf 'DB_PASSWORD=%s\nADMIN_USERNAME=admin\nADMIN_PASSWORD=%s\n' "$db" "$admin" > "$tmp/.env"
            ln "$tmp/.env" .env
        fi
        docker compose --env-file .env -f "$tmp/compose.yaml" config -q
        ln "$tmp/compose.yaml" compose.yaml
    fi
    echo "Configuration dans $PWD"
    docker compose --env-file .env -f compose.yaml config -q
    docker compose --env-file .env -f compose.yaml up -d --wait
    curl -fsS --retry 20 --retry-delay 2 --retry-connrefused http://127.0.0.1:5020/health >/dev/null
    echo "Ouvre http://127.0.0.1:5020/"
    printf "Pour afficher tes identifiants en privé, lance cette commande dans ton terminal\n"
    printf "grep '^ADMIN_' %q\n" "$PWD/.env"
)

install_spotifree "$@"

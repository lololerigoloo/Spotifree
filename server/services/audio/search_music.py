"""Recherche publique de morceaux, sans cookies ni compte YouTube."""

import json
import sys

from ytmusicapi import YTMusic


def search(query, client=None):
    for song in (client or YTMusic()).search(query, filter="songs", limit=12):
        yield {
            "id": song.get("videoId"),
            "title": song.get("title"),
            "artists": [a["name"] for a in song.get("artists") or [] if a.get("name")],
            "duration": song.get("duration_seconds"),
            "album": (song.get("album") or {}).get("name"),
        }


def album_track(client, artist, title, number):
    """Vérifie aussi l'ordre des titres quand le catalogue localise leurs noms."""
    for item in client.search(artist + " " + title, filter="albums", limit=5)[:5]:
        if item.get("title", "").casefold() != title.casefold():
            continue
        if not any(
            a["name"].casefold() == artist.casefold()
            for a in item.get("artists") or []
        ):
            continue
        album = client.get_album(item["browseId"])
        tracks = album.get("tracks") or []
        if 1 <= number <= len(tracks) == album.get("trackCount"):
            song = tracks[number - 1]
            yield {
                "id": song.get("videoId"),
                "title": song.get("title"),
                "artists": [a["name"] for a in song.get("artists") or [] if a.get("name")],
                "duration": song.get("duration_seconds"),
                "album": album.get("title"),
                "track_number": number,
                "track_count": len(tracks),
            }
        break


if __name__ == "__main__":
    yt = YTMusic()
    songs = list(search(sys.argv[1], yt))
    if len(sys.argv) == 5:
        try:
            songs.extend(album_track(yt, sys.argv[2], sys.argv[3], int(sys.argv[4])))
        except Exception as error:
            # Une erreur sur l'album ne doit pas supprimer les résultats par titre.
            print(type(error).__name__, file=sys.stderr)
    print(json.dumps(songs))

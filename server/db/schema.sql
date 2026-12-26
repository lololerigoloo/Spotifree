-- Spotifree · PostgreSQL
-- Installation ou mise à jour du schéma avec spotify_id et album_id.
-- Exécuter le fichier entier. Les anciennes colonnes sont conservées.
BEGIN;

CREATE TABLE IF NOT EXISTS public.album (
    id SERIAL PRIMARY KEY,
    spotify_id TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    release_date DATE,
    number_of_tracks INTEGER NOT NULL,
    cover_image_url TEXT
);

CREATE TABLE IF NOT EXISTS public.music (
    id SERIAL PRIMARY KEY,
    spotify_id TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    album_id INTEGER REFERENCES public.album(id),
    duration INTEGER,
    track_number INTEGER
);

ALTER TABLE public.album
    ADD COLUMN IF NOT EXISTS folder_path TEXT;

-- Les anciennes lignes reçoivent la date de migration si created_at est absente.
ALTER TABLE public.music
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS file_path TEXT;

-- Une nouvelle colonne reste NULL jusqu'à la migration des anciens statuts.
ALTER TABLE public.music
    ADD COLUMN IF NOT EXISTS download_status TEXT
    CHECK (download_status IN ('pending', 'downloading', 'completed', 'failed'));

-- La clé JSON absente vaut NULL si l'ancien champ downloaded n'existe pas.
UPDATE public.music AS m
SET download_status = CASE
    WHEN to_jsonb(m) ->> 'downloaded' = 'true' THEN 'completed'
    ELSE 'pending'
END
WHERE m.download_status IS NULL;

ALTER TABLE public.music
    ALTER COLUMN download_status SET DEFAULT 'pending',
    ALTER COLUMN download_status SET NOT NULL;

CREATE INDEX IF NOT EXISTS music_album_id_idx ON public.music (album_id);
CREATE INDEX IF NOT EXISTS music_created_at_id_idx ON public.music (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS music_pending_idx ON public.music (id)
    WHERE download_status = 'pending';

-- Une écoute et un fichier sont deux choses distinctes.
CREATE TABLE IF NOT EXISTS public.listening_history (
    music_id INTEGER NOT NULL REFERENCES public.music(id) ON DELETE CASCADE,
    played_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (music_id, played_at)
);
-- En particulier sur Supabase, ne pas exposer l’historique aux rôles de l’API publique.
ALTER TABLE public.listening_history ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS history_recent_idx ON listening_history (played_at DESC, music_id);

ALTER TABLE public.music
    ADD COLUMN IF NOT EXISTS discovery BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS source_url TEXT,
    ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS next_attempt TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS last_error TEXT;

ALTER TABLE public.album
    ADD COLUMN IF NOT EXISTS cover_path TEXT,
    ADD COLUMN IF NOT EXISTS cover_color TEXT,
    ADD COLUMN IF NOT EXISTS cover_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cover_next_attempt TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS cover_error TEXT;

CREATE INDEX IF NOT EXISTS music_queue_idx ON music (discovery, next_attempt)
    WHERE download_status <> 'completed';
CREATE INDEX IF NOT EXISTS cover_queue_idx ON album (cover_next_attempt)
    WHERE cover_path IS NULL AND cover_image_url IS NOT NULL;

-- Artistes et crédits
CREATE TABLE IF NOT EXISTS public.artists (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    artist_key TEXT NOT NULL UNIQUE,
    spotify_id TEXT,
    genres TEXT[] NOT NULL DEFAULT '{}',
    genres_updated_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS public.music_artists (
    music_id INTEGER NOT NULL REFERENCES public.music(id) ON DELETE CASCADE,
    artist_id INTEGER NOT NULL REFERENCES public.artists(id),
    position INTEGER NOT NULL,
    PRIMARY KEY (music_id, position)
);
CREATE INDEX IF NOT EXISTS music_artists_artist_idx ON public.music_artists(artist_id);
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_artists ENABLE ROW LEVEL SECURITY;

-- Les anciens crédits ne contiennent que les noms séparés par une virgule.
INSERT INTO public.artists(name,artist_key)
SELECT min(trim(n)),lower(trim(n)) FROM public.music m
CROSS JOIN LATERAL unnest(string_to_array(m.artist, ', ')) AS names(n)
WHERE NOT EXISTS (SELECT 1 FROM public.music_artists ma WHERE ma.music_id=m.id)
GROUP BY lower(trim(n)) ON CONFLICT DO NOTHING;

INSERT INTO public.music_artists(music_id,artist_id,position)
SELECT m.id,a.id,names.pos-1 FROM public.music m
CROSS JOIN LATERAL unnest(string_to_array(m.artist, ', ')) WITH ORDINALITY AS names(n,pos)
JOIN public.artists a ON a.artist_key=lower(trim(n))
WHERE NOT EXISTS (SELECT 1 FROM public.music_artists ma WHERE ma.music_id=m.id)
ON CONFLICT DO NOTHING;
-- Fin des crédits
COMMIT;

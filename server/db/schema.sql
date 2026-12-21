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
    ADD COLUMN IF NOT EXISTS cover_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cover_next_attempt TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS cover_error TEXT;

CREATE INDEX IF NOT EXISTS music_queue_idx ON music (discovery, next_attempt)
    WHERE download_status <> 'completed';
CREATE INDEX IF NOT EXISTS cover_queue_idx ON album (cover_next_attempt)
    WHERE cover_path IS NULL AND cover_image_url IS NOT NULL;

COMMIT;

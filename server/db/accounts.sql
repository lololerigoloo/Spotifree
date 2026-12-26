CREATE SCHEMA IF NOT EXISTS spotifree_private;
REVOKE ALL ON SCHEMA spotifree_private FROM PUBLIC;
CREATE TABLE IF NOT EXISTS spotifree_private.users (
    username text PRIMARY KEY,
    profile jsonb NOT NULL DEFAULT '{"playlists":[],"recent":[],"skipped":[],"imports":[]}',
    revision integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS spotifree_private.favorites (
    username text REFERENCES spotifree_private.users(username),
    track integer NOT NULL,
    sequence bigserial,
    PRIMARY KEY (username, track)
);
CREATE TABLE IF NOT EXISTS spotifree_private.sessions (
    token_hash bytea PRIMARY KEY,
    username text NOT NULL REFERENCES spotifree_private.users(username),
    expires bigint NOT NULL,
    proof bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS spotifree_private.imports (source text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS spotifree_private.playback (
    username text PRIMARY KEY REFERENCES spotifree_private.users(username),
    device text NOT NULL,
    state jsonb NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS spotifree_private.credentials (
    email text PRIMARY KEY CHECK (email = lower(email)),
    username text NOT NULL UNIQUE REFERENCES spotifree_private.users(username),
    salt bytea NOT NULL,
    password_hash bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE spotifree_private.credentials ENABLE ROW LEVEL SECURITY;

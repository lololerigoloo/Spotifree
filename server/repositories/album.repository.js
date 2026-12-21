class AlbumRepository {
    constructor(pool) {
        this.pool = pool;
    }

    async saveAll(albums, db = this.pool) {
        const values = albums.map((album) => ({
            spotify_id: album.id,
            title: album.name,
            artist: album.artists.map((a) => a.name).join(', '),
            release_date: /^\d{4}-\d{2}-\d{2}$/.test(album.release_date) ? album.release_date : null,
            number_of_tracks: album.total_tracks,
            cover_image_url: album.images?.[0]?.url ?? null,
        }));
        const { rows } = await db.query(
            `
            INSERT INTO album (spotify_id, title, artist, release_date, number_of_tracks, cover_image_url)
            SELECT * FROM jsonb_to_recordset($1) AS t(spotify_id text, title text, artist text,
                release_date date, number_of_tracks integer, cover_image_url text)
            ON CONFLICT (spotify_id) DO UPDATE SET
                title = EXCLUDED.title, artist = EXCLUDED.artist,
                release_date = COALESCE(EXCLUDED.release_date, album.release_date),
                number_of_tracks = EXCLUDED.number_of_tracks,
                cover_image_url = COALESCE(EXCLUDED.cover_image_url, album.cover_image_url)
            RETURNING id, spotify_id
        `,
            [JSON.stringify(values)]
        );
        return new Map(rows.map((row) => [row.spotify_id, row.id]));
    }
}

module.exports = AlbumRepository;

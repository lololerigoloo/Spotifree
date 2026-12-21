import { Cover } from '../shared/Controls';

export function CollectionGrid({ groups, artists, visit }) {
    return (
        <div className={'cards groups' + (artists ? ' artists' : '')}>
            {groups.map((group) => (
                <button
                    key={group.key}
                    className="card-main"
                    onClick={() => visit(artists ? 'artist' : 'album', group.key)}
                >
                    <Cover track={group.tracks[0]} />
                    <span className="song-label">
                        <strong>{group.name}</strong>
                        <span>
                            {artists
                                ? group.tracks.length + (group.tracks.length > 1 ? ' titres' : ' titre')
                                : group.tracks[0].album_artist}
                        </span>
                    </span>
                </button>
            ))}
        </div>
    );
}

export function PageHeading({ name, track, subtitle, isArtist, children }) {
    return (
        <div className={'page-heading' + (isArtist ? ' artists' : '')}>
            {track && <Cover track={track} />}
            <div>
                <h1>{name}</h1>
                {subtitle && <p>{subtitle}</p>}
            </div>
            {children}
        </div>
    );
}

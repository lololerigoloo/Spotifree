import { AudioLines, Play } from 'lucide-react';
import { Cover } from '../shared/Controls';

const colors = ['#75e6ec', '#e6ed62', '#ff859f', '#c6a1ff', '#fba566', '#a1f8b3', '#91aeff', '#ffe292'];

export function MixCards({ mixes, visit, player }) {
    return mixes.map((songs, i) => {
        const name = 'Mix du jour ' + String(i + 1).padStart(2, '0');
        const artists = [...new Set(songs.map((t) => t.artist.split(', ')[0]))].slice(0, 3);
        const artwork =
            songs.find((t) => t.discovery && t.cover_url && t.album_id !== songs[0].album_id) || songs[0];
        return (
            <div className="song-card mix-card" key={i} style={{ '--mix': colors[i] }}>
                <button className="card-main" onClick={() => visit('daily', String(i))} aria-label={name}>
                    <span className="art">
                        <Cover track={artwork} eager />
                        <AudioLines className="mix-logo" />
                        <span className="mix-caption">
                            <b>Mix du jour</b>
                            <b>{String(i + 1).padStart(2, '0')}</b>
                        </span>
                    </span>
                    <span className="mix-artists">{artists.join(', ')}</span>
                </button>
                <button
                    className="card-play"
                    title={'Lire ' + name}
                    aria-label={'Lire ' + name}
                    onClick={() => player.start(songs)}
                >
                    <Play fill="currentColor" />
                </button>
            </div>
        );
    });
}

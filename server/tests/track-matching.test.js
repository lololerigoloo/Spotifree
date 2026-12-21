const matching = require('../services/audio/track-matching');

test('filtre les mauvaises durées, les autres artistes et les versions live', () => {
    const video = { title: 'Chanson', channel: 'Artiste - Topic', duration: 121, id: 'abcdefghijk' };
    const wrong = [
        { ...video, duration: 200 },
        { ...video, channel: 'Autre' },
        { ...video, title: 'Chanson LIVE' },
    ];
    const input = { artist: 'Artiste', title: 'Chanson', duration: 120000 };
    expect(matching.selectVideo(input, wrong)).toBeUndefined();
    expect(matching.selectVideo(input, [...wrong, video])).toBe(video.id);
});

test('une reprise doit correspondre à la chaîne de l’interprète et à la durée précise', () => {
    const track = { title: 'Chanson', artist: 'Groupe', duration: 180000 };
    const cover = { title: 'Chanson (cover)', channel: 'Groupe', duration: 181, id: 'abcdefghijk' };
    expect(matching.selectVideo(track, [cover])).toBe(cover.id);
    expect(matching.selectVideo(track, [{ ...cover, duration: 186 }])).toBeUndefined();
    expect(
        matching.selectVideo(track, [{ ...cover, title: 'Groupe Chanson (cover)', channel: 'Fan' }])
    ).toBeUndefined();
});

test('le catalogue musical reconnaît les variantes bilingues et écarte les mauvaises versions', () => {
    const title = { artist: 'Artiste', title: 'Lumière', duration: 180000 };
    const song = { artists: ['Artiste'], title: '光 - Lumière', duration: 181, id: 'abcdefghijk' };
    expect(matching.selectSong(title, [song])).toBe(song.id);
    expect(
        matching.selectSong(title, [
            { ...song, artists: ['Autre'] },
            { ...song, duration: 195 },
            { ...song, title: 'Autre morceau - Lumière' },
            { ...song, title: 'Lumière (Live)' },
        ])
    ).toBeUndefined();
    expect(
        matching.selectSong({ ...title, title: 'Lumière (from a movie)' }, [{ ...song, title: 'Lumière' }])
    ).toBe(song.id);
});

test('SoundCloud exige le titre, le crédit artiste, la durée et une URL de piste', () => {
    const song = { artist: 'Artiste', title: 'Chanson', duration: 120000 };
    const entry = {
        title: 'Chanson',
        artist: 'Artiste',
        uploader: 'Label',
        duration: 120.3,
        webpage_url: 'https://soundcloud.com/label/chanson',
    };
    expect(matching.selectSoundCloud(song, [entry])).toBe(entry.webpage_url);
    expect(matching.selectSoundCloud(song, [{ ...entry, artist: undefined, artists: ['Artiste'] }])).toBe(
        entry.webpage_url
    );
    expect(
        matching.selectSoundCloud(song, [
            { ...entry, artist: 'Autre' },
            { ...entry, duration: 124 },
            { ...entry, title: 'Chanson Remix' },
            { ...entry, webpage_url: 'https://example.org/label/chanson' },
        ])
    ).toBeUndefined();
});

test('les variantes Mix et Remix gardent le nom exact du remix et excluent les éditions courtes', () => {
    const t = { title: 'Chanson - Blue Box Remix', artist: 'Groupe', duration: 180000 };
    const v = { title: 'Groupe - Chanson (Blue Box Mix)', duration: 181, id: 'abcdefghijk' };
    expect(matching.selectVideo(t, [v])).toBe(v.id);
    expect(
        matching.selectVideo(t, [
            { ...v, title: 'Groupe - Chanson (Red Box Mix)' },
            { ...v, title: 'Groupe - Chanson (Blue Box Mix Edit)' },
        ])
    ).toBeUndefined();
});

test('un titre localisé doit être au même emplacement sur la même édition de l’album', () => {
    const t = {
        artist: 'Groupe',
        title: 'Kaze',
        duration: 238000,
        album: 'Album',
        track_number: 7,
        number_of_tracks: 12,
    };
    const song = {
        artists: ['Groupe'],
        title: '風',
        id: 'abcdefghijk',
        duration: 239,
        album: 'ALBUM',
        track_number: 7,
        track_count: 12,
    };
    expect(matching.selectSong(t, [song])).toBe(song.id);
    for (const diff of [
        { album: 'Autre' },
        { track_number: 6 },
        { track_count: 13 },
        { duration: 246 },
        { title: 'Other' },
        { title: '風 (Live)' },
    ])
        expect(matching.selectSong(t, [{ ...song, ...diff }])).toBeUndefined();
});

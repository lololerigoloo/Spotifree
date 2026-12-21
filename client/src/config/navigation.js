import { Compass, Disc3, Heart, History, House, Music2, UsersRound } from 'lucide-react';

export const mainNav = [
    ['home', 'Accueil', House],
    ['discover', 'Découvertes', Compass],
    ['history', 'Historique', History],
];
export const libraryNav = [
    ['tracks', 'Tous les titres', Music2],
    ['liked', 'Titres aimés', Heart],
    ['albums', 'Albums', Disc3],
    ['artists', 'Artistes', UsersRound],
];
export const labels = Object.fromEntries([
    ...mainNav,
    ...libraryNav,
    ['mix', 'Ton mix du jour'],
    ['replay', 'En boucle'],
    ['new', 'Ajouts récents'],
    ['recovery', 'Téléchargements'],
    ['mixes', 'Mix du jour'],
]);
export const tabs = [
    ['home', 'Tout'],
    ['tracks', 'Titres'],
    ['albums', 'Albums'],
    ['artists', 'Artistes'],
    ['discover', 'Découvertes'],
];

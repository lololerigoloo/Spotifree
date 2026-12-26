import { useHandoff } from './hooks/useHandoff';
import { useMemo } from 'react';
import { DjDialog } from './components/dialogs/DjDialog';
import { MobileNav } from './components/layout/MobileNav';
import { AudioLines } from 'lucide-react';
import { useLibrary } from './hooks/useLibrary';
import { useCatalog } from './hooks/useCatalog';
import { useProfile } from './hooks/useProfile';
import { useNavigation } from './hooks/useNavigation';
import { useToast } from './hooks/useToast';
import usePlayer from './hooks/usePlayer';
import { TopBar } from './components/layout/TopBar';
import { Sidebar } from './components/layout/Sidebar';
import { LibraryPage } from './pages/LibraryPage';
import { Player } from './components/player/Player';
import { NowPlaying } from './components/player/NowPlaying';
import { Dialog } from './components/shared/Controls';
import { SettingsDialog, Explanation } from './components/dialogs/SettingsDialog';
import { SongDialog } from './components/dialogs/SongDialog';
import { PlaylistDialogs } from './components/dialogs/PlaylistDialogs';

export default function App({ account, logout }) {
    const { toast, notify } = useToast();
    const library = useLibrary();
    const profile = useProfile(account, notify, logout);
    const catalog = useCatalog(library, profile.localHistory);
    const navigation = useNavigation();

    const signals = useMemo(
        () => ({
            liked: profile.likes.liked,
            skipped: profile.skipped,
            history: account.owner ? catalog.listened : profile.localHistory,
        }),
        [profile.likes.liked, profile.skipped, account.owner, catalog.listened, profile.localHistory]
    );
    const player = usePlayer(catalog.playable, profile.recordListen, notify, profile.recordSkip, signals);
    useHandoff(player, catalog.tracks, account.username, notify);
    const { panel, open, visit, menu, close } = navigation;
    const { likes, playlists, details, setDetails } = profile;
    const showDetails = details && Boolean(player.track);

    return (
        <div className={'app' + (showDetails ? ' with-details' : '')}>
            <TopBar {...{ navigation, catalog, profile, showDetails }} />
            <Sidebar {...{ navigation, catalog, playlists, profile }} />
            <LibraryPage {...{ navigation, catalog, profile, player, notify }} />
            {showDetails && (
                <NowPlaying {...{ player, visit, likes, menu, open }} hide={() => setDetails(false)} />
            )}
            <Player {...{ player, likes, panel, open, menu }} />
            <MobileNav navigation={navigation} />
            {panel === 'dj' && <DjDialog tracks={catalog.tracks} {...{ signals, player, close }} />}
            {panel === 'info' && (
                <Dialog title="Tes découvertes" close={close}>
                    <Explanation />
                </Dialog>
            )}
            {panel === 'settings' && <SettingsDialog {...{ catalog, profile, navigation }} />}
            {panel === 'song' && <SongDialog {...{ profile, navigation, player }} />}
            <PlaylistDialogs {...{ profile, navigation, notify }} />
            {toast && (
                <div className="toast" role="status">
                    <AudioLines />
                    {toast}
                </div>
            )}
        </div>
    );
}

import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import type { StoreApi } from 'zustand/vanilla';
import { ClubNotice } from '@/components/club/ClubNotice';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { EventSettings } from '@/components/club/EventSettings';
import { MoveInCard } from '@/components/club/MoveInCard';
import { AppShell } from '@/components/layout/AppShell';
import { KitchenBase } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { applyChanges, loadKitchen, readNotices } from '@/data-layer/clubs';
import { createClubKeeper } from '@/data-layer/clubKeeper';
import { listenToClub } from '@/data-layer/live';
import { ClubError, messageOf } from '@/data-layer/errors';
import { CrewPage } from '@/pages/app/CrewPage';
import { DecoderPage } from '@/pages/app/DecoderPage';
import { IntelligencePage } from '@/pages/app/IntelligencePage';
import { KitchenPage } from '@/pages/app/KitchenPage';
import { SettingsPage } from '@/pages/app/SettingsPage';
import { ClubContext, useClub, type ClubRoom } from '@/store/clubContext';
import { createKitchenStore, KitchenContext, type KitchenState } from '@/store/useKitchenStore';
import { BorrowedPage } from './BorrowedPage';
import { ClosePage } from './ClosePage';
import { EventPage } from './EventPage';
import { EventsPage } from './EventsPage';
import { GuestsPage } from './GuestsPage';
import { HandoverPage } from './HandoverPage';
import { PeoplePage } from './PeoplePage';
import { RecipePage } from './RecipePage';
import { RecipesPage } from './RecipesPage';
import { ServicePage } from './ServicePage';
import { SponsorPage } from './SponsorPage';
import { SponsorsPage } from './SponsorsPage';
import { TillPage } from './TillPage';
import { TodayPage } from './TodayPage';
import { useAccount } from './useAccount';

interface OpenClub {
  kitchen: StoreApi<KitchenState>;
  room: StoreApi<ClubRoom>;
  listen: () => () => void;
}

async function openClub(slug: string, user: string): Promise<OpenClub> {
  const first = await loadKitchen(slug);
  const { keeper, room, listen } = createClubKeeper(
    first,
    {
      load: () => loadKitchen(slug),
      apply: (request, changes) => applyChanges(first.club.id, request, changes),
      readNotices: (ids) => readNotices(first.club.id, ids),
      listen: (onChange, onConnection) => listenToClub(first.club.id, onChange, onConnection),
    },
    (message) => toast.error(message, { duration: 8000 }),
    user,
  );
  return { kitchen: createKitchenStore(keeper), room, listen };
}

/** One club at /k/its-address. The same screens as the demo, kept together with other people. */
export function ClubKitchen({ slug }: { slug: string }) {
  const account = useAccount();
  const [user, setUser] = useState<string | null>(null);
  // Someone else signing in on this device starts over, without the first person's kitchen
  if (account && account.id !== user) setUser(account.id);

  if (account === undefined) return <DoorWaiting>Opening the kitchen</DoorWaiting>;
  if (!user) return <Navigate to={`/sign-in?next=/k/${slug}`} replace />;
  return <ClubDoor key={user} user={user} slug={slug} signedIn={account !== null} />;
}

function ClubDoor({ slug, user, signedIn }: { slug: string; user: string; signedIn: boolean }) {
  const [club, setClub] = useState<OpenClub | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let wanted = true;
    openClub(slug, user).then(
      (opened) => wanted && setClub(opened),
      (error: unknown) => wanted && setProblem(error),
    );
    return () => {
      wanted = false;
    };
  }, [slug, user, tries]);

  useEffect(() => club?.listen(), [club]);
  // Signing in again, here or in another tab, carries on where the connection stopped
  useEffect(() => {
    if (signedIn) club?.room.getState().retry();
  }, [signedIn, club]);

  if (!club) {
    if (!problem) return <DoorWaiting>Opening the kitchen</DoorWaiting>;
    const kind = problem instanceof ClubError ? problem.kind : 'offline';
    if (kind === 'signed-out') return <Navigate to={`/sign-in?next=/k/${slug}`} replace />;
    if (kind === 'gone') return <NoClub />;
    return (
      <Door title="The kitchen did not open">
        <div className="space-y-4">
          <Problem>{messageOf(problem)}</Problem>
          <Button
            variant="outline"
            onClick={() => {
              setProblem(null);
              setTries(tries + 1);
            }}
          >
            Try again
          </Button>
        </div>
      </Door>
    );
  }

  return (
    <ClubContext.Provider value={club.room}>
      <KitchenContext.Provider value={club.kitchen}>
        <KitchenBase.Provider value={`/k/${slug}`}>
          <ClubScreens signedIn={signedIn} slug={slug} />
        </KitchenBase.Provider>
      </KitchenContext.Provider>
    </ClubContext.Provider>
  );
}

function NoClub() {
  return (
    <Door
      title="There is no kitchen here for you"
      lead="The address may be wrong, or you are not a member of this club. If you were, ask an organiser."
    >
      <Link to="/clubs" className="text-sm font-semibold text-[#B03227] underline">
        Your clubs
      </Link>
    </Door>
  );
}

function ClubScreens({ signedIn, slug }: { signedIn: boolean; slug: string }) {
  const club = useClub()!;
  if (club.link === 'gone') return <NoClub />;
  // Signed out on purpose, perhaps in another tab: show nothing more, unless work would be lost
  if (!signedIn && club.unsent === 0) return <Navigate to={`/sign-in?next=/k/${slug}`} replace />;

  return (
    <Routes>
      <Route element={<AppShell notice={<ClubNotice />} />}>
        <Route index element={<TodayPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/:event" element={<EventPage />} />
        <Route path="events/:event/guests" element={<GuestsPage />} />
        <Route path="events/:event/close" element={<ClosePage />} />
        <Route path="recipes" element={<RecipesPage />} />
        <Route path="recipes/:recipe" element={<RecipePage />} />
        <Route path="handover" element={<HandoverPage />} />
        <Route path="kitchen" element={<KitchenPage />} />
        <Route path="crew" element={<CrewPage />} />
        <Route path="intelligence" element={<IntelligencePage />} />
        <Route path="decoder" element={<DecoderPage />} />
        <Route path="till" element={<TillPage />} />
        <Route path="sponsors" element={<SponsorsPage />} />
        <Route path="sponsors/:company" element={<SponsorPage />} />
        <Route path="borrowed" element={<BorrowedPage />} />
        <Route path="people" element={<PeoplePage />} />
        <Route path="settings" element={<SettingsPage extra={<><EventSettings /><MoveInCard /></>} />} />
      </Route>
      <Route path="events/:event/service" element={<ServicePage />} />
      <Route path="*" element={<Navigate to={`/k/${slug}`} replace />} />
    </Routes>
  );
}

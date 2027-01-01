import { Link, useLocation, useParams } from 'react-router-dom';
import { Door } from '@/components/club/Door';
import { sharedKitchensOn } from '@/data-layer/config';
import { ClubKitchen } from './ClubKitchen';
import { ClubsPage } from './ClubsPage';
import { ConfirmPage } from './ConfirmPage';
import { DoorPage } from './DoorPage';
import { JoinPage } from './JoinPage';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';
import { TicketPage } from './TicketPage';

/** Everything about shared clubs: the door, the list of clubs, and the kitchens themselves. */
export function SharedKitchens() {
  const { pathname } = useLocation();
  const { slug, token, address } = useParams();

  if (!sharedKitchensOn) {
    return (
      <Door
        title="Shared kitchens are not open here yet"
        lead="This copy of ORDER UP is not connected to a place to keep clubs. The demo works without one."
      >
        <Link to="/app" className="text-sm font-semibold text-[#B03227] underline">
          Open the demo kitchen
        </Link>
      </Door>
    );
  }
  if (slug) return <ClubKitchen key={slug} slug={slug} />;
  if (address) return <SignUpPage key={address} address={address} />;
  if (pathname === '/ticket') return <TicketPage />;
  if (pathname === '/door') return <DoorPage />;
  if (token) return <JoinPage key={token} token={token} />;
  if (pathname.startsWith('/sign-in')) return <SignInPage />;
  if (pathname.startsWith('/auth/')) return <ConfirmPage />;
  return <ClubsPage />;
}

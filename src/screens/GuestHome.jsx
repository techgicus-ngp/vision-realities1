import { useSession } from '../context/SessionContext';
import DashboardHero, { DashboardTopBand } from '../components/DashboardHero';
import MapsTab, { useAllowedMaps } from './MapsTab';
import { BRAND_NAME_UPPER } from '../constants';

export default function GuestHome() {
  const { user, signOut } = useSession();
  const { maps, loading, reload } = useAllowedMaps();

  return (
    <div className="page li-portal-page">
      <DashboardTopBand user={user} roleLabel="Guest" onSignOut={signOut} />

      <div className="pt-shell">
        <DashboardHero
          headingId="guest-greeting"
          eyebrow={`${BRAND_NAME_UPPER} · GUEST ACCESS`}
          title="Explore Layout Maps"
          subtitle={`Welcome, ${user.name}. Inspect interactive masterplans, plot boundaries, and open spaces across available developments.`}
          maps={maps}
          loading={loading}
          isGuestView
        />

        <main className="li-workspace-main">
          <MapsTab maps={maps} loading={loading} reload={reload} />
        </main>
      </div>
    </div>
  );
}

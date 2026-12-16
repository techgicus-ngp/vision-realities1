import { useMemo, useState } from 'react';
import { BRAND } from '../constants';
import PortalHeader from './PortalHeader';
import { IconApartment, IconGrid, IconInfo, IconMap } from '../icons';

const BANNER_SRC = BRAND.banner;

/**
 * Full-bleed hero banner with overlaid top pills and smooth bottom fade
 * directly into the dark midnight-navy workspace.
 */
export function DashboardTopBand({ user, roleLabel = 'Associate', onSignOut }) {
  const [bannerError, setBannerError] = useState(!BANNER_SRC);

  return (
    <div className="pt-top-band">
      <PortalHeader user={user} roleLabel={roleLabel} onSignOut={onSignOut} />

      {!bannerError && (
        <div className="pt-banner">
          <img
            src={BANNER_SRC}
            alt={BRAND.name}
            className="pt-banner-img"
            decoding="async"
            onError={() => setBannerError(true)}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Greeting + dark-glass KPI cards seamlessly below the hero banner.
 */
export default function DashboardHero({
  eyebrow,
  title,
  subtitle,
  headingId,
  maps = [],
  loading = false,
  isGuestView = false,
}) {
  const totalPlots = useMemo(() => {
    let count = 0;
    for (const m of maps) {
      for (const p of m.plots ?? []) {
        if ((p.type ?? 'plot') === 'plot') count += 1;
      }
    }
    return count;
  }, [maps]);

  return (
    <section className="pt-hero" aria-labelledby={headingId}>
      <div className="pt-hero-copy">
        <div className="pt-eyebrow-row">
          <IconApartment size={14} className="pt-eyebrow-icon" />
          <span className="pt-eyebrow">{eyebrow}</span>
        </div>
        <h1 id={headingId} className="pt-display">{title}</h1>
        <p className="pt-lede">{subtitle}</p>
      </div>

      <div className="pt-kpis">
        {isGuestView ? (
          <>
            <div className="pt-kpi">
              <div className="pt-kpi-icon pt-kpi-icon--blue">
                <IconMap size={20} />
              </div>
              <div className="pt-kpi-body">
                <span className="pt-kpi-label">Layout Maps</span>
                <strong>{loading ? '—' : maps.length}</strong>
                <span className="pt-kpi-sub">Active site layouts</span>
              </div>
            </div>

            <div className="pt-guest-note">
              <IconInfo size={18} />
              <span>Guest access: view layout maps and plot details</span>
            </div>
          </>
        ) : (
          <>
            <div className="pt-kpi">
              <div className="pt-kpi-icon pt-kpi-icon--gold">
                <IconGrid size={20} />
              </div>
              <div className="pt-kpi-body">
                <span className="pt-kpi-label">Total Plots</span>
                <strong>{loading ? '—' : totalPlots}</strong>
                <span className="pt-kpi-sub">Surveyed parcels</span>
              </div>
            </div>

            <div className="pt-kpi">
              <div className="pt-kpi-icon pt-kpi-icon--blue">
                <IconMap size={20} />
              </div>
              <div className="pt-kpi-body">
                <span className="pt-kpi-label">Layout Maps</span>
                <strong>{loading ? '—' : maps.length}</strong>
                <span className="pt-kpi-sub">Active site layouts</span>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

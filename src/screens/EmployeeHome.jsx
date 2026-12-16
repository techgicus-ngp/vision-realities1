import { useState } from 'react';
import { useSession } from '../context/SessionContext';
import MapsTab, { useAllowedMaps } from './MapsTab';
import DashboardHero, { DashboardTopBand } from '../components/DashboardHero';
import { BRAND, BRAND_NAME_UPPER } from '../constants';
import { IconMap } from '../icons';

// QUOTATIONS + SITE VISITS — disabled for this client for now (code kept, just commented out).
// To enable later: uncomment the imports, TABS entries, KPI cards and <main> lines marked below.
import QuotationsTab, { useEmployeeQuotations } from './QuotationsTab';
// import SiteVisitTab from './SiteVisitTab';
// import { formatCurrency } from '../utils/format';
// import { IconCamera, IconDoc } from '../icons';

const BRAND_NAME = BRAND_NAME_UPPER;

const TABS = [
  ['maps', 'Layout Maps', IconMap],
  // ['quotations', 'Quotations', IconDoc],
  // ['visits', 'Site Visit', IconCamera],
];

export default function EmployeeHome() {
  const { user, signOut } = useSession();
  const [tab, setTab] = useState('maps');

  const mapsState = useAllowedMaps();
  // const qState = useEmployeeQuotations(user.uid);
  // const list = qState.list ?? [];
  // const total = list.reduce((s, q) => s + (q.finalTotalAmount ?? 0), 0);
  const mapCount = mapsState.maps?.length ?? 0;

  const tabCounts = {
    maps: mapCount,
    // quotations: list.length,
    // visits: null,
  };

  return (
    <div className="page li-portal-page">
      {/* ================= FULL-BLEED BANNER + OVERLAY PILLS ================= */}
      <DashboardTopBand user={user} roleLabel="Associate" onSignOut={signOut} />

      <div className="pt-shell">
        {/* ================= GREETING + KPI ================= */}
        <DashboardHero
          headingId="portal-greeting"
          eyebrow={`${BRAND_NAME} · ${BRAND.portalLabel.toUpperCase()}`}
          title={`Welcome back, ${user?.name}`}
          subtitle="Manage interactive site layouts, parcel inventories, and road networks across your active developments."
          maps={mapsState.maps}
          loading={mapsState.loading}
          isGuestView={false}
        />

        {/* QUOTATIONS KPI cards — disabled for now
        <div className="pt-kpis">
          <div className="pt-kpi">
            <div className="pt-kpi-body">
              <span className="pt-kpi-label">Quotations</span>
              <div className="pt-kpi-line"><strong>{list.length}</strong><span>Generated proposals</span></div>
            </div>
            <div className="pt-kpi-icon"><IconDoc size={24} /></div>
          </div>

          <div className="pt-kpi">
            <div className="pt-kpi-body">
              <span className="pt-kpi-label">Total Value</span>
              <div className="pt-kpi-line"><strong title={formatCurrency(total)}>{formatCurrency(total)}</strong><span>Pipeline volume</span></div>
            </div>
            <div className="pt-kpi-icon"><span className="li-currency-glyph">₹</span></div>
          </div>
        </div>
        */}

        {/* Tabs — only drawn once there is more than one workspace */}
        {TABS.length > 1 && (
          <nav className="pt-tabs" aria-label="Workspace navigation">
            {TABS.map(([id, label, Icon]) => {
              const active = tab === id;
              const count = tabCounts[id];

              return (
                <button
                  type="button"
                  key={id}
                  className={`pt-tab ${active ? 'active' : ''}`}
                  onClick={() => setTab(id)}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                  {count !== null && count !== undefined && (
                    <span className="pt-tab-badge">{count}</span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* ================= WORKSPACE CONTENT ================= */}
        <main className="li-workspace-main">
          {tab === 'maps' && <MapsTab {...mapsState} />}
          {/* QUOTATIONS + SITE VISITS — disabled for now
          {tab === 'quotations' && <QuotationsTab state={qState} />}
          {tab === 'visits' && <SiteVisitTab user={user} maps={mapsState.maps} />}
          */}
        </main>
      </div>
    </div>
  );
}

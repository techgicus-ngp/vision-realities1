import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadAllowedMaps } from '../services/mapService';
import { CenterSpinner, EmptyState, SearchBar } from '../components/Common';
import { toDate, formatDate } from '../utils/format';
import { isAmenityPlot, isOpenSpaceType } from '../utils/plotHelpers';
import { panoramaFor } from '../lib/panorama';
import { usePanoramas } from '../hooks/usePanoramas';
import { Icon360, IconMap, IconOpenNew, IconRefresh } from '../icons';

const FILTERS = [
  { id: 'all', label: 'All Layouts' },
  { id: 'large', label: 'Most Plots' },
  { id: 'small', label: 'Compact' },
];

export function useAllowedMaps() {
  const [maps, setMaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    try {
      setMaps(await loadAllowedMaps());
    } catch (e) {
      console.error('Error loading maps:', e);
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);
  return { maps, loading, reload: load };
}

function MapCard({ map, index = 0, onOpen, has360, onOpen360 }) {
  const plots = map.plots ?? [];
  const created = toDate(map.createdDate);

  const { plotCount, roadCount, spaceCount } = useMemo(() => {
    let pCount = 0;
    let rCount = 0;
    let sCount = 0;

    for (const p of plots) {
      const type = p.type ?? 'plot';
      if (type === 'plot') pCount += 1;
      else if (type === 'road') rCount += 1;
      else if (isOpenSpaceType(p) || isAmenityPlot(p)) sCount += 1;
    }

    return { plotCount: pCount, roadCount: rCount, spaceCount: sCount };
  }, [plots]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };

  return (
    <article
      className="card map-card pt-map-card"
      style={{ animationDelay: `${index * 40}ms` }}
      onClick={onOpen}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`Open ${map.name ?? 'Unnamed Map'}`}
    >
      <header className="pt-map-head">
        <div className="pt-map-titles">
          <span className="pt-eyebrow">Site Layout</span>
          <h3 className="pt-map-title">{map.name ?? 'Unnamed Map'}</h3>
          <span className="pt-map-date">
            Created {created ? formatDate(created) : '—'}
          </span>
        </div>
        <span className="pt-map-glyph" aria-hidden="true">
          <IconMap size={20} />
        </span>
      </header>

      <div className="pt-metrics">
        <div className="pt-metric pt-metric--plots">
          <strong>{plotCount}</strong>
          <span>Plots</span>
        </div>
        <div className="pt-metric pt-metric--roads">
          <strong>{roadCount}</strong>
          <span>Roads</span>
        </div>
        <div className="pt-metric pt-metric--spaces">
          <strong>{spaceCount}</strong>
          <span>Spaces</span>
        </div>
      </div>

      <div className="pt-map-pills" aria-hidden="true">
        <span className="pt-map-pill pt-map-pill--plots">{plotCount} Plots</span>
        <span className="pt-map-pill pt-map-pill--roads">{roadCount} Roads</span>
        <span className="pt-map-pill pt-map-pill--spaces">{spaceCount} Spaces</span>
      </div>

      <button
        type="button"
        className="pt-btn pt-btn-primary pt-btn-block pt-map-cta"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      >
        <span>Open Layout Map</span>
        <IconOpenNew size={16} />
      </button>

      {/* only for layouts that have a 360° photo */}
      {has360 && (
        <button
          type="button"
          className="pt-btn pt-btn-secondary pt-btn-block pt-map-cta pt-map-cta-360"
          onClick={(e) => {
            e.stopPropagation();
            onOpen360();
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <span>Open 360° View</span>
          <Icon360 size={18} />
        </button>
      )}
    </article>
  );
}

export default function MapsTab({ maps, loading, reload }) {
  const navigate = useNavigate();
  const photos = usePanoramas();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    let list = maps.filter((m) =>
      (m.name ?? '').toLowerCase().includes(q.toLowerCase()),
    );
    const plotCount = (m) =>
      (m.plots ?? []).filter((p) => (p.type ?? 'plot') === 'plot').length;

    if (filter === 'large') {
      list = [...list].sort((a, b) => plotCount(b) - plotCount(a));
    } else if (filter === 'small') {
      list = [...list].sort((a, b) => plotCount(a) - plotCount(b));
    }
    return list;
  }, [maps, q, filter]);

  if (loading) {
    return (
      <div className="li-loading-box">
        <CenterSpinner />
      </div>
    );
  }

  return (
    <div className="tab-body li-maps-tab">
      {/* Search & Filter Toolbar */}
      <section
        id="layout-directory"
        className="li-maps-toolbar"
        aria-label="Layout maps directory controls"
      >
        <div className="li-maps-search-row">
          <div className="li-maps-search-wrap">
            <SearchBar
              value={q}
              onChange={setQ}
              placeholder="Search site layouts by name..."
            />
          </div>

          <button
            type="button"
            className="pt-btn pt-btn-secondary li-refresh-btn"
            onClick={reload}
            title="Refresh maps"
          >
            <IconRefresh size={17} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="li-maps-subbar">
          <div className="li-filter-group" role="group" aria-label="Sort maps">
            {FILTERS.map((f) => (
              <button
                type="button"
                key={f.id}
                className={`li-filter-pill ${filter === f.id ? 'active' : ''}`}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="li-maps-count">
            <span className="li-maps-count-dot" />
            <span>
              <strong>{filtered.length}</strong> Map{filtered.length !== 1 ? 's' : ''} Available
            </span>
          </div>
        </div>
      </section>

      {/* Empty State or Compact Card Grid */}
      {filtered.length === 0 ? (
        <div className="li-empty-box">
          <EmptyState
            icon={<IconMap size={42} />}
            title={q ? 'No matching layouts found' : 'No maps available'}
            subtitle={
              q
                ? 'Try searching with a different project or layout name'
                : 'Active site layouts will appear here once published'
            }
          />
        </div>
      ) : (
        <div className="li-maps-grid">
          {filtered.map((m, idx) => (
            <MapCard
              key={m.id}
              map={m}
              index={idx}
              onOpen={() => navigate(`/map/${m.id}`)}
              has360={!!panoramaFor(m, photos)}
              onOpen360={() => navigate(`/map/${m.id}?view=360`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

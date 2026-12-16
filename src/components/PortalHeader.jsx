import { useMemo } from 'react';
import { BRAND, BRAND_NAME_UPPER } from '../constants';
import { IconLogout } from '../icons';

/** Floating dark-glass pill header overlaid on the top hero banner. */
export default function PortalHeader({ user, roleLabel = 'Associate', onSignOut }) {
  const initials = useMemo(() => {
    if (!user?.name) return BRAND.shortName;
    return user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }, [user?.name]);

  return (
    <header className="pt-header">
      <div className="pt-header-inner">
        <div className="pt-brand-pill">
          <span className="pt-brand-dot" aria-hidden="true" />
          <span className="pt-brand-pill-name">{BRAND_NAME_UPPER}</span>
          <span className="pt-brand-sep" aria-hidden="true">·</span>
          <span className="pt-brand-pill-role">{roleLabel.toUpperCase()}</span>
        </div>

        <div className="pt-user">
          <div className="pt-user-chip">
            <span className="pt-avatar" aria-hidden="true">{initials}</span>
            <div className="pt-user-meta">
              <span className="pt-user-role">Signed in as</span>
              <strong className="pt-user-name">{user?.name}</strong>
            </div>
          </div>

          <button
            type="button"
            className="pt-btn pt-signout"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
          >
            <IconLogout size={16} />
            <span className="pt-signout-text">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}

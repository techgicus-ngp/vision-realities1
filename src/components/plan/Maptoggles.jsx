import React from 'react';

import { HAIR, SANS } from '../../theme/tokens';

/* The switch itself */
function Switch({ on }) {
  return (
    <span className={`map-switch ${on ? 'is-on' : ''}`}>
      <span className="map-switch-knob" />
    </span>
  );
}

function Toggle({ label, on, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="map-toggle"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        font: `500 14px/1 ${SANS}`,
        color: '#E4E2DD',
        background: 'rgba(19,20,17,0.88)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: `1px solid ${HAIR}`,
        borderRadius: 12,
        padding: '10px 14px',
        cursor: 'pointer',
      }}
    >
      {label}
      <Switch on={on} />
    </button>
  );
}

/* NO SETTER, NO SWITCH.

   A shared link is given setShowStatus null, and that is the whole
   test — the same one DetailPanel uses to decide whether to draw its
   quotation button and its status chips. So a buyer opening the link on
   WhatsApp gets the plan with no sale colours and nothing to turn them
   on with, while the salesman's own app is unchanged.

   Nothing here asks whether it is a share. If a third surface appears
   later that shouldn't expose the sale book, it withholds the setter
   and this file needs no edit.

   With every switch withheld the whole corner is dropped rather than
   left as an empty absolutely-positioned box: an invisible div in the
   bottom-right still eats the taps and drags that land on it, and that
   corner is map a customer is trying to turn. */
export default function MapToggles({
  showNumbers,
  setShowNumbers,
  showStatus,
  setShowStatus,
  right = 20,
  bottom = 20,
}) {
  if (!setShowStatus) return null;

  return (
    <>
      <style>
        {`
          .map-toggles-wrap {
            position: absolute;
            right: ${right}px;
            bottom: calc(${bottom}px + env(safe-area-inset-bottom, 0px));
            z-index: 8;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 10px;
          }
          .map-switch {
            width: 44px;
            height: 24px;
            border-radius: 999px;
            flex: 0 0 auto;
            background: rgba(255,255,255,0.22);
            transition: background 160ms ease;
            display: block;
            position: relative;
          }
          .map-switch.is-on {
            background: #A5D0B9;
          }
          .map-switch-knob {
            position: absolute;
            top: 3px;
            left: 3px;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: #FFFFFF;
            transition: left 160ms ease;
          }
          .map-switch.is-on .map-switch-knob {
            left: 23px;
          }

          @media (max-width: 1024px) {
            .map-toggles-wrap {
              right: 12px;
              bottom: calc(12px + env(safe-area-inset-bottom, 0px));
            }
          }

          @media (max-width: 768px) {
            .map-toggles-wrap {
              right: 8px;
              bottom: calc(8px + env(safe-area-inset-bottom, 0px));
            }
            .map-toggle {
              gap: 8px !important;
              font-size: 12px !important;
              padding: 7px 10px !important;
              border-radius: 10px !important;
            }
            .map-switch {
              width: 34px;
              height: 18px;
            }
            .map-switch-knob {
              width: 14px;
              height: 14px;
              top: 2px;
              left: 2px;
            }
            .map-switch.is-on .map-switch-knob {
              left: 18px;
            }
          }
        `}
      </style>

      <div className="map-toggles-wrap">
        {/* <Toggle
          label="Numbers"
          on={showNumbers}
          onChange={setShowNumbers}
        /> */}

        <Toggle
          label="Status"
          on={showStatus}
          onChange={setShowStatus}
        />
      </div>
    </>
  );
}

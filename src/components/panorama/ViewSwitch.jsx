import { Icon360, IconMap } from '../../icons';

/** "Map | 360° View": shown only for layouts that have a 360° photo. */
export default function ViewSwitch({ is360, onMap, on360 }) {
  return (
    <div className="view-switch" role="group" aria-label="View layout on">
      <button type="button" aria-pressed={!is360} onClick={is360 ? onMap : undefined}>
        <IconMap size={17} aria-hidden="true" /> Map
      </button>
      <button type="button" aria-pressed={is360} onClick={is360 ? undefined : on360}>
        <Icon360 size={18} aria-hidden="true" /> 360° View
      </button>
    </div>
  );
}

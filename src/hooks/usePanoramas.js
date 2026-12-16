import { useEffect, useState } from 'react';
import { loadPanoramas } from '../lib/panorama';

/** The 360° photos listed in .env; empty until their details have loaded. */
export function usePanoramas() {
  const [photos, setPhotos] = useState([]);
  useEffect(() => {
    let alive = true;
    loadPanoramas().then((p) => { if (alive && p.length) setPhotos(p); });
    return () => { alive = false; };
  }, []);
  return photos;
}

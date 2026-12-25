import { useState } from 'react';
import { BASE_MAPS, SATELLITE } from '../config';

/**
 * The base map, and a satellite photo that can be shown over the user's choice
 * and hidden again without losing it.
 */
export function useBaseMap() {
  const [baseMapId, setBaseMapId]     = useState(BASE_MAPS[0].id);
  const [beforePhoto, setBeforePhoto] = useState(null);

  const pickBaseMap = (id) => {
    setBaseMapId(id);
    setBeforePhoto(null);
  };

  const togglePhoto = () => {
    setBaseMapId(beforePhoto ?? SATELLITE);
    setBeforePhoto(beforePhoto ? null : baseMapId);
  };

  // No toggle when the user picked the satellite map, as there is nothing to go back to.
  const photoToggle = beforePhoto || baseMapId !== SATELLITE
    ? { isShown: beforePhoto !== null, onToggle: togglePhoto }
    : null;

  return { baseMapId, setBaseMapId, pickBaseMap, photoToggle };
}

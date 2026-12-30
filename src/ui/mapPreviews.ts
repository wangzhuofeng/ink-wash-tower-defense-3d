/// <reference types="vite/client" />
import { MapId } from '../game/types';

/**
 * Returns the URL of the real 3D WebGL scene photograph captured from each stage's
 * signature scenic camera angle & default time-of-day atmosphere.
 */
export function getMapPreviewUrl(mapId: MapId): string {
  const base = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}map-previews/${mapId}.jpg`;
}

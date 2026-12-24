import { STATE_POLYGONS } from "@/components/veloz/statePolygons";

/** Which of the 48 contiguous states a point is in, or null when outside all of them. */
export function stateCodeAt(lat: number, lng: number): string | null {
  for (const [code, rings] of Object.entries(STATE_POLYGONS)) {
    for (const ring of rings) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [yi, xi] = ring[i]!;
        const [yj, xj] = ring[j]!;
        if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) return code;
    }
  }
  return null;
}

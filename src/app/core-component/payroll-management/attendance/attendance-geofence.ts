export interface AttendanceArea {
  latitude: number;
  longitude: number;
  radiusMeter: number;
}

// Keep the accuracy margin and Earth radius in sync with AttendanceHelper.applyLocation.
export function assessLocation(areas: AttendanceArea[], coords: GeolocationCoordinates) {
  const { latitude, longitude, accuracy } = coords;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      !Number.isFinite(accuracy) || accuracy <= 0) {
    return { problem: 'A valid GPS reading is required. Enable precise location and retry.', details: '' };
  }
  const radians = Math.PI / 180;
  let margin = -Infinity;
  let details = '';
  for (const area of areas) {
    if (!area || !Number.isFinite(area.latitude) || Math.abs(area.latitude) > 90 ||
        !Number.isFinite(area.longitude) || Math.abs(area.longitude) > 180 ||
        !Number.isInteger(area.radiusMeter) || area.radiusMeter < 1) continue;
    const x = Math.sin((latitude - area.latitude) * radians / 2);
    const y = Math.sin((longitude - area.longitude) * radians / 2);
    const h = x * x + Math.cos(latitude * radians) * Math.cos(area.latitude * radians) * y * y;
    const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
    if (area.radiusMeter - distance <= margin) continue;
    margin = area.radiusMeter - distance;
    details = `Distance ${distance.toFixed(1)} m · GPS accuracy ±${accuracy.toFixed(1)} m · Allowed radius ${area.radiusMeter} m`;
    if (distance + accuracy <= area.radiusMeter) return { problem: '', details };
  }
  const problem = margin >= 0
    ? 'Your reading is inside the radius, but GPS accuracy is too low to confirm it. Enable precise location and retry near a window or outdoors.'
    : 'You are outside your assigned attendance area. Move closer and retry.';
  return { problem, details };
}

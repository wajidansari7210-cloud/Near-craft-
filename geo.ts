export interface LocalityPreset {
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
}

export const KNOWN_LOCALITIES: LocalityPreset[] = [
  { area: 'Indiranagar', city: 'Bengaluru', pincode: '560038', lat: 12.9716, lng: 77.6412 },
  { area: 'Koramangala', city: 'Bengaluru', pincode: '560034', lat: 12.9352, lng: 77.6245 },
  { area: 'HSR Layout', city: 'Bengaluru', pincode: '560102', lat: 12.9121, lng: 77.6446 },
  { area: 'Jayanagar', city: 'Bengaluru', pincode: '560011', lat: 12.9255, lng: 77.5838 },
  { area: 'MG Road', city: 'Bengaluru', pincode: '560001', lat: 12.9756, lng: 77.6066 },
  { area: 'Whitefield', city: 'Bengaluru', pincode: '560066', lat: 12.9698, lng: 77.7500 },
  { area: 'Bandra West', city: 'Mumbai', pincode: '400050', lat: 19.0596, lng: 72.8295 },
  { area: 'Hauz Khas', city: 'New Delhi', pincode: '110016', lat: 28.5494, lng: 77.2001 },
];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function resolveLocalityByQuery(query: string): LocalityPreset | null {
  const clean = query.trim().toLowerCase();
  if (!clean) return null;
  return (
    KNOWN_LOCALITIES.find(
      (loc) =>
        loc.pincode === clean ||
        loc.area.toLowerCase().includes(clean) ||
        loc.city.toLowerCase().includes(clean)
    ) ?? null
  );
}

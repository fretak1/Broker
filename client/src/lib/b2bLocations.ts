import { ethiopiaLocations } from '@/lib/ethiopiaLocations';
import type { City } from '@/types';

export interface B2BCityMeta {
  value: City;
  labelEn: string;
  labelAm: string;
  center: { lat: number; lng: number };
}

export const B2B_CITIES: B2BCityMeta[] = [
  {
    value: 'ADDIS_ABABA',
    labelEn: 'Addis Ababa',
    labelAm: 'አዲስ አበባ',
    center: { lat: 9.0192, lng: 38.7525 },
  },
  {
    value: 'BAHIR_DAR',
    labelEn: 'Bahir Dar',
    labelAm: 'ባህር ዳር',
    center: { lat: 11.5742, lng: 37.3614 },
  },
];

export function getCityMeta(city: City): B2BCityMeta {
  return B2B_CITIES.find((c) => c.value === city) ?? B2B_CITIES[0];
}

export function getSubcitiesForCity(city: City): string[] {
  if (city === 'ADDIS_ABABA') {
    return Object.keys(ethiopiaLocations['Addis Ababa']?.['Addis Ababa'] ?? {});
  }
  return Object.keys(ethiopiaLocations['Amhara']?.['Bahir Dar'] ?? {});
}

export function getZonesForSubcity(city: City, subcity: string): string[] {
  if (!subcity) return [];
  const subcityMap =
    city === 'ADDIS_ABABA'
      ? ethiopiaLocations['Addis Ababa']?.['Addis Ababa']
      : ethiopiaLocations['Amhara']?.['Bahir Dar'];

  if (!subcityMap) return [];
  const exact = subcityMap[subcity];
  if (exact) return exact;

  const matchedKey = Object.keys(subcityMap).find(
    (key) => key.toLowerCase() === subcity.trim().toLowerCase()
  );
  return matchedKey ? subcityMap[matchedKey] : [];
}

export function normalizeCityEnum(input?: string | null): City {
  if (!input) return 'ADDIS_ABABA';
  const normalized = input.trim().toUpperCase().replace(/\s+/g, '_');
  return normalized === 'BAHIR_DAR' ? 'BAHIR_DAR' : 'ADDIS_ABABA';
}

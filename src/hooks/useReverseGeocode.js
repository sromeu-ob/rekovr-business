import { useCallback } from 'react';
import { useGeocodingProvider } from '../contexts/PublicConfigContext';
import { mapboxReverseGeocode } from '../lib/geocoding/mapbox';
import { googleReverseGeocode } from '../lib/geocoding/google';

const FALLBACK = (lat, lng) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

export function useReverseGeocode() {
  const provider = useGeocodingProvider();

  return useCallback(async (lat, lng, { language } = {}) => {
    try {
      if (provider === 'google') {
        try {
          return await googleReverseGeocode(lat, lng, { language });
        } catch (err) {
          // Billing off or Geocoding API not enabled: Mapbox still names the place.
          console.warn('Google reverse geocoding failed, trying Mapbox:', err);
        }
      }
      return await mapboxReverseGeocode(lat, lng, { language });
    } catch (err) {
      console.warn('Reverse geocoding failed, using coordinates:', err);
      return FALLBACK(lat, lng);
    }
  }, [provider]);
}

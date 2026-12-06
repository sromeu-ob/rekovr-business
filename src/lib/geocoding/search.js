import { loadGoogleMaps } from './google';

/**
 * Place search for the location pickers: suggestions as the user types, then
 * the coordinates of the one they pick.
 *
 * Two providers share one shape:
 *   suggest(query, opts) -> [{ id, title, subtitle, provider, raw }]
 *   retrieve(suggestion, opts) -> { latitude, longitude, address }
 *
 * Both search places by name ("Hotel Caribe") as well as by address.
 * Google is used when the admin config asks for it; if Google cannot serve the
 * request (no key, billing off on the Cloud project, Places API (New) not
 * enabled), the search falls back to Mapbox for the rest of the page's life
 * instead of showing an empty list.
 */

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
const MAPBOX_SEARCH = 'https://api.mapbox.com/search/searchbox/v1';

let googleBroken = false;

function newSessionToken() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** "Name, address" unless the address already starts with the name. */
function labelFor(name, address) {
  if (!name) return address || '';
  if (!address) return name;
  return address.toLowerCase().includes(name.toLowerCase()) ? address : `${name}, ${address}`;
}

// ── Google (Places API (New)) ───────────────────────────────────────────────

const google = {
  name: 'google',
  session: null,

  async suggest(query, { language, near } = {}) {
    const g = await loadGoogleMaps();
    const { AutocompleteSuggestion, AutocompleteSessionToken } = await g.maps.importLibrary('places');
    if (!this.session) this.session = new AutocompleteSessionToken();
    const request = { input: query, sessionToken: this.session };
    if (language) request.language = language;
    if (near) {
      request.locationBias = { center: { lat: near.latitude, lng: near.longitude }, radius: 50000 };
    }
    const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
    return suggestions
      .map((s) => s.placePrediction)
      .filter(Boolean)
      .map((p) => ({
        id: p.placeId,
        title: p.mainText?.text || p.text?.text || '',
        subtitle: p.secondaryText?.text || '',
        provider: 'google',
        raw: p,
      }));
  },

  async retrieve(suggestion) {
    const place = suggestion.raw.toPlace();
    await place.fetchFields({ fields: ['location', 'formattedAddress', 'displayName'] });
    this.session = null; // a session ends with the details call
    if (!place.location) throw new Error('Google place has no location');
    return {
      latitude: place.location.lat(),
      longitude: place.location.lng(),
      address: labelFor(place.displayName, place.formattedAddress),
    };
  },
};

// ── Mapbox (Search Box API) ─────────────────────────────────────────────────

const mapbox = {
  name: 'mapbox',
  session: null,

  async suggest(query, { language, near, signal } = {}) {
    if (!MAPBOX_TOKEN) throw new Error('VITE_MAPBOX_TOKEN is not configured');
    if (!this.session) this.session = newSessionToken();
    const params = new URLSearchParams({
      q: query,
      limit: '6',
      session_token: this.session,
      access_token: MAPBOX_TOKEN,
      types: 'poi,address,street,place,locality,neighborhood,postcode',
    });
    if (language) params.set('language', language);
    if (near) params.set('proximity', `${near.longitude},${near.latitude}`);
    const res = await fetch(`${MAPBOX_SEARCH}/suggest?${params}`, { signal });
    if (!res.ok) throw new Error(`Mapbox suggest failed: ${res.status}`);
    const data = await res.json();
    return (data.suggestions || []).map((s) => ({
      id: s.mapbox_id,
      title: s.name,
      subtitle: s.place_formatted || s.full_address || '',
      provider: 'mapbox',
      raw: s,
    }));
  },

  async retrieve(suggestion, { language } = {}) {
    const params = new URLSearchParams({ session_token: this.session || newSessionToken(), access_token: MAPBOX_TOKEN });
    if (language) params.set('language', language);
    const res = await fetch(`${MAPBOX_SEARCH}/retrieve/${encodeURIComponent(suggestion.id)}?${params}`);
    this.session = null;
    if (!res.ok) throw new Error(`Mapbox retrieve failed: ${res.status}`);
    const feature = (await res.json()).features?.[0];
    if (!feature) throw new Error('Mapbox place not found');
    const [longitude, latitude] = feature.geometry.coordinates;
    const p = feature.properties || {};
    const address = p.feature_type === 'poi'
      ? labelFor(p.name, p.full_address || p.place_formatted)
      : (p.full_address || labelFor(p.name, p.place_formatted));
    return { latitude, longitude, address };
  },
};

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Suggestions for `query`. `preferred` is the configured provider; the result
 * says which provider actually answered, so the UI can show its attribution.
 */
export async function suggestPlaces(query, { preferred, language, near, signal } = {}) {
  if (preferred === 'google' && !googleBroken) {
    try {
      return { provider: 'google', suggestions: await google.suggest(query, { language, near }) };
    } catch (err) {
      googleBroken = true;
      console.warn(
        'Google Places search is unavailable, falling back to Mapbox. '
        + 'Check that billing is enabled on the Cloud project and that "Places API (New)" is enabled for the key.',
        err,
      );
    }
  }
  return { provider: 'mapbox', suggestions: await mapbox.suggest(query, { language, near, signal }) };
}

export function retrievePlace(suggestion, { language } = {}) {
  return (suggestion.provider === 'google' ? google : mapbox).retrieve(suggestion, { language });
}

/** Small static map image of a point, or null when no Mapbox token is set. */
export function staticMapUrl({ latitude, longitude }, { width = 480, height = 140, zoom = 14 } = {}) {
  if (!MAPBOX_TOKEN || latitude == null || longitude == null) return null;
  const lng = Number(longitude).toFixed(5);
  const lat = Number(latitude).toFixed(5);
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-s+0d9488(${lng},${lat})/${lng},${lat},${zoom}/${width}x${height}@2x?access_token=${MAPBOX_TOKEN}`;
}

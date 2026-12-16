import api from './api';

// Map settings from the server (GET /api/map-config), fetched once per app run.
// "google": true is the switch (MAP_PROVIDER=google in Railway) that turns on Google Maps.
let cache = null;
export async function mapConfig() {
  if (cache) return cache;
  try {
    const res = await api.get('/map-config');
    if (res.data && typeof res.data === 'object') cache = res.data;
  } catch (_) { /* no map preview this time */ }
  return cache || {};
}

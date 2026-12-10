const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const CACHE_MS = 30 * 60 * 1000;
const placeCache = new Map();

const PLACE_TYPES = {
  hotel: 'Hotel',
  food: 'Food & drink',
  activity: 'Activity',
};

const TAG_FILTERS = {
  hotel: ['node["tourism"="hotel"]', 'way["tourism"="hotel"]', 'relation["tourism"="hotel"]', 'node["tourism"="hostel"]', 'way["tourism"="hostel"]'],
  food: ['node["amenity"~"restaurant|cafe|fast_food|bar|pub"]', 'way["amenity"~"restaurant|cafe|fast_food|bar|pub"]', 'relation["amenity"~"restaurant|cafe|fast_food|bar|pub"]'],
  activity: ['node["tourism"~"attraction|museum|gallery|zoo|aquarium"]', 'way["tourism"~"attraction|museum|gallery|zoo|aquarium"]', 'relation["tourism"~"attraction|museum|gallery|zoo|aquarium"]', 'node["leisure"~"park|garden|sports_centre"]', 'way["leisure"~"park|garden|sports_centre"]', 'relation["leisure"~"park|garden|sports_centre"]'],
};

function parseCoordinates(value, minimum, maximum, name) {
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate) || coordinate < minimum || coordinate > maximum) {
    throw new Error(`A valid ${name} is required.`);
  }
  return coordinate;
}

function placeFromElement(element, type) {
  const tags = element.tags || {};
  const name = tags.name || tags.brand || tags.operator;
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;
  if (!name || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) return null;

  const address = [
    tags['addr:housenumber'] && tags['addr:street']
      ? `${tags['addr:housenumber']} ${tags['addr:street']}`
      : tags['addr:street'],
    tags['addr:city'],
  ].filter(Boolean).join(', ');
  const category = tags.cuisine || tags.amenity || tags.tourism || tags.leisure || type;

  return {
    id: `${element.type}-${element.id}`,
    name,
    category: String(category).replaceAll('_', ' '),
    address,
    latitude: Number(latitude),
    longitude: Number(longitude),
    url: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`,
  };
}

const RADIUS_METERS = 2500;
const WIDE_RADIUS_METERS = 8000;
const USER_AGENT = 'SnappyDCConcertPlanner/1.0 (capstone project; nearby places lookup)';
const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_QUERIES = {
  hotel: ['hotel', 'hostel'],
  food: ['restaurant', 'cafe', 'bar'],
  activity: ['museum', 'park', 'attraction'],
};
const NOMINATIM_CATEGORIES = new Set(['amenity', 'tourism', 'leisure']);

function distanceMeters(lat1, lon1, lat2, lon2) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function overpassPlaces(endpoint, query, type, timeoutMs) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': USER_AGENT,
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  return (data.elements || []).map((element) => placeFromElement(element, type)).filter(Boolean);
}

// Nominatim's usage policy allows at most one request per second, so requests
// from this server are queued and spaced out.
let nominatimQueue = Promise.resolve();
function nominatimFetch(url) {
  const run = nominatimQueue.then(async () => {
    try {
      return await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
    } finally {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 1100));
    }
  });
  nominatimQueue = run.catch(() => {});
  return run;
}

function placeFromNominatim(item, type) {
  if (!NOMINATIM_CATEGORIES.has(item?.category)) return null;
  const name = item.name || item.namedetails?.name;
  const latitude = Number(item.lat);
  const longitude = Number(item.lon);
  if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const address = item.address || {};
  const street = [address.house_number, address.road].filter(Boolean).join(' ');
  const osmType = { node: 'node', way: 'way', relation: 'relation' }[item.osm_type] || 'place';
  return {
    id: `${osmType}-${item.osm_id}`,
    name,
    category: String(item.type || type).replaceAll('_', ' '),
    address: [street, address.city || address.town || address.village].filter(Boolean).join(', '),
    latitude,
    longitude,
    url: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`,
  };
}

async function nominatimPlaces(lat, lon, type, radius = RADIUS_METERS) {
  // Bounding box roughly `radius` around the venue; results are then
  // filtered by true distance.
  const dLat = radius / 111320;
  const dLon = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  const viewbox = [lon - dLon, lat + dLat, lon + dLon, lat - dLat].map((value) => value.toFixed(5)).join(',');
  const places = [];
  let succeeded = false;
  let lastError = null;
  for (const term of NOMINATIM_QUERIES[type]) {
    try {
      const url = `${NOMINATIM_ENDPOINT}?${new URLSearchParams({
        format: 'jsonv2', q: term, viewbox, bounded: '1', limit: '40', addressdetails: '1',
      })}`;
      const response = await nominatimFetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      succeeded = true;
      places.push(...(Array.isArray(data) ? data : []).map((item) => placeFromNominatim(item, type)).filter(Boolean));
    } catch (error) {
      lastError = error;
    }
  }
  if (!succeeded) throw lastError || new Error('no response');
  return places;
}

let snapshotData;
function snapshotPlaces(lat, lon, type) {
  if (snapshotData === undefined) {
    try {
      snapshotData = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'places-snapshot.json'), 'utf8'));
    } catch {
      snapshotData = null;
    }
  }
  const entry = snapshotData?.entries?.find((item) => item.type === type && distanceMeters(lat, lon, item.lat, item.lon) <= 150 && item.places.length);
  if (!entry) return null;
  return {
    type,
    label: PLACE_TYPES[type],
    radiusMeters: RADIUS_METERS,
    attribution: `© OpenStreetMap contributors (saved ${snapshotData.savedAt.slice(0, 10)})`,
    places: entry.places,
    saved: true,
  };
}

const LIVE_DEADLINE_MS = 15000;

async function findNearbyPlaces({ latitude, longitude, type, live = false }) {
  if (!Object.hasOwn(PLACE_TYPES, type)) throw new Error('Choose a supported place category.');
  const lat = parseCoordinates(latitude, -90, 90, 'latitude');
  const lon = parseCoordinates(longitude, -180, 180, 'longitude');
  const filters = TAG_FILTERS[type]
    .map((selector) => `${selector}(around:2500,${lat},${lon});`)
    .join('\n');
  const query = `[out:json][timeout:30];(${filters});out center tags 40;`;
  const cacheKey = `${type}:${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = placeCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.result;
  // Demo venues answer instantly from saved OpenStreetMap results.
  if (!live) {
    const saved = snapshotPlaces(lat, lon, type);
    if (saved) return saved;
  }
  return Promise.race([
    lookupLive(lat, lon, type, query, cacheKey),
    new Promise((_, reject) => setTimeout(() => reject(new Error('OpenStreetMap places are slow right now. Please try again in a minute.')), LIVE_DEADLINE_MS)),
  ]);
}

async function lookupLive(lat, lon, type, query, cacheKey) {

  // The public Overpass servers are often slow, overloaded or unreachable
  // (HTTP 406/429/504, timeouts). Try the main server briefly, then fall back to
  // the OpenStreetMap Nominatim search API, then to an Overpass mirror.
  let places = null;
  const errors = [];
  try {
    places = await overpassPlaces(OVERPASS_ENDPOINTS[0], query, type, 6000);
    if (!places.length) places = null; // an empty answer usually means the server cut the query short
  } catch (error) {
    errors.push(`Overpass: ${error.message}`);
  }
  if (!places) {
    try {
      places = await nominatimPlaces(lat, lon, type);
    } catch (error) {
      errors.push(`Nominatim: ${error.message}`);
    }
  }
  for (const endpoint of OVERPASS_ENDPOINTS.slice(1)) {
    if (places) break;
    try {
      places = await overpassPlaces(endpoint, query, type, 12000);
    } catch (error) {
      errors.push(`Overpass mirror: ${error.message}`);
    }
  }
  if (!places) throw new Error(`OpenStreetMap places are busy right now (${errors.at(-1) || 'no response'}). Please try again in a minute.`);

  // Outside dense DC (e.g. Merriweather in Columbia, MD) there may be only a
  // couple of hotels or attractions within 2.5 km, so widen the search.
  let radius = RADIUS_METERS;
  const nearbyCount = places.filter((place) => distanceMeters(lat, lon, place.latitude, place.longitude) <= RADIUS_METERS).length;
  if (nearbyCount < 6) {
    try {
      places = [...places, ...(await nominatimPlaces(lat, lon, type, WIDE_RADIUS_METERS))];
      radius = WIDE_RADIUS_METERS;
    } catch {
      // keep the nearby results we already have
    }
  }

  const seen = new Set();
  places = places
    .map((place) => ({ ...place, distanceMeters: Math.round(distanceMeters(lat, lon, place.latitude, place.longitude)) }))
    .filter((place) => place.distanceMeters <= radius)
    .filter((place) => {
      const key = place.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 40);

  const result = {
    type,
    label: PLACE_TYPES[type],
    radiusMeters: radius,
    attribution: '© OpenStreetMap contributors',
    places,
  };
  placeCache.set(cacheKey, { at: Date.now(), result });
  return result;
}

module.exports = { findNearbyPlaces, parseCoordinates, placeFromElement, placeFromNominatim, distanceMeters };

const test = require('node:test');
const assert = require('node:assert/strict');
const { findNearbyPlaces, parseCoordinates, placeFromElement } = require('../lib/nearby-places');

test('rejects invalid coordinates before contacting the map service', () => {
  assert.throws(() => parseCoordinates('91', -90, 90, 'latitude'), /valid latitude/);
  assert.throws(() => parseCoordinates('west', -180, 180, 'longitude'), /valid longitude/);
});

test('normalizes named OpenStreetMap places with map links and addresses', () => {
  const place = placeFromElement({
    type: 'node',
    id: 123,
    lat: 38.88,
    lon: -77.02,
    tags: {
      name: 'Example Cafe',
      amenity: 'cafe',
      cuisine: 'coffee_shop',
      'addr:housenumber': '10',
      'addr:street': 'Main Street',
      'addr:city': 'Washington',
    },
  }, 'food');

  assert.deepEqual(place, {
    id: 'node-123',
    name: 'Example Cafe',
    category: 'coffee shop',
    address: '10 Main Street, Washington',
    latitude: 38.88,
    longitude: -77.02,
    url: 'https://www.openstreetmap.org/?mlat=38.88&mlon=-77.02#map=17/38.88/-77.02',
  });
});

test('skips unnamed or unlocated OpenStreetMap objects', () => {
  assert.equal(placeFromElement({ type: 'way', id: 1, center: { lat: 38.8, lon: -77 }, tags: {} }, 'activity'), null);
  assert.equal(placeFromElement({ type: 'way', id: 2, tags: { name: 'Unknown location' } }, 'hotel'), null);
});

test('queries the selected place category near the event venue', async () => {
  const originalFetch = global.fetch;
  let requestBody;
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://overpass-api.de/api/interpreter');
    requestBody = options.body;
    return {
      ok: true,
      json: async () => ({
        elements: [{
          type: 'node',
          id: 4,
          lat: 38.88,
          lon: -77.02,
          tags: { name: 'Dinner Spot', amenity: 'restaurant' },
        }],
      }),
    };
  };

  try {
    const result = await findNearbyPlaces({ latitude: '38.8781', longitude: '-77.0261', type: 'food' });
    const query = new URLSearchParams(requestBody).get('data');
    assert.match(query, /around:2500,38\.8781,-77\.0261/);
    assert.match(query, /restaurant\|cafe\|fast_food\|bar\|pub/);
    assert.equal(result.places[0].name, 'Dinner Spot');
    assert.equal(result.attribution, '© OpenStreetMap contributors');
  } finally {
    global.fetch = originalFetch;
  }
});

test('falls back to Nominatim when Overpass is unavailable and sorts by distance', async () => {
  const originalFetch = global.fetch;
  const nominatimTerms = [];
  global.fetch = async (url) => {
    const target = String(url);
    if (target.includes('overpass')) throw new Error('timeout');
    const params = new URL(target).searchParams;
    nominatimTerms.push(params.get('q'));
    assert.equal(params.get('bounded'), '1');
    const items = params.get('q') === 'hotel'
      ? [
        { category: 'tourism', type: 'hotel', name: 'Far Hotel', lat: '38.8900', lon: '-77.0261', osm_type: 'way', osm_id: 2, address: {} },
        { category: 'tourism', type: 'hotel', name: 'Near Hotel', lat: '38.8790', lon: '-77.0261', osm_type: 'node', osm_id: 1, address: { house_number: '5', road: 'M Street', city: 'Washington' } },
        { category: 'highway', type: 'road', name: 'Hotel Street', lat: '38.8785', lon: '-77.0261', osm_type: 'way', osm_id: 3, address: {} },
      ]
      : [];
    return { ok: true, json: async () => items };
  };

  try {
    const result = await findNearbyPlaces({ latitude: '38.8781', longitude: '-77.0262', type: 'hotel' });
    assert.deepEqual(nominatimTerms.slice(0, 2), ['hotel', 'hostel']);
    assert.ok(nominatimTerms.length === 4, 'sparse results trigger one wider search');
    assert.deepEqual(result.places.map((place) => place.name), ['Near Hotel', 'Far Hotel']);
    assert.equal(result.places[0].address, '5 M Street, Washington');
    assert.ok(result.places[0].distanceMeters < result.places[1].distanceMeters);
  } finally {
    global.fetch = originalFetch;
  }
});

test('demo venues answer instantly from saved results', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error('network should not be used'); };
  try {
    for (const type of ['hotel', 'food', 'activity']) {
      const result = await findNearbyPlaces({ latitude: '38.8791', longitude: '-77.0236', type });
      assert.ok(result.places.length > 5, `${type} has saved places`);
      assert.equal(result.saved, true);
    }
  } finally {
    global.fetch = originalFetch;
  }
});

// Saves real OpenStreetMap nearby-place results for each demo venue, so the
// "Plan this night" search answers instantly even when the free map servers are slow.
// Usage: node scripts/snapshot-places.js
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { sampleRawEvents } = require('../lib/demo-events');
const { findNearbyPlaces } = require('../lib/nearby-places');

(async () => {
  const venues = new Map();
  for (const event of sampleRawEvents().ticketmaster) {
    const venue = event._embedded.venues[0];
    venues.set(venue.name, { lat: venue.location.latitude, lon: venue.location.longitude });
  }
  const snapshot = { savedAt: new Date().toISOString(), source: '© OpenStreetMap contributors', entries: [] };
  for (const [name, { lat, lon }] of venues) {
    for (const type of ['hotel', 'food', 'activity']) {
      try {
        const result = await findNearbyPlaces({ latitude: lat, longitude: lon, type, live: true });
        snapshot.entries.push({ venue: name, lat, lon, type, places: result.places });
        console.log(`${name} ${type}: ${result.places.length}`);
      } catch (error) {
        console.log(`${name} ${type}: failed (${error.message})`);
      }
    }
  }
  writeFileSync(join(__dirname, '..', 'data', 'places-snapshot.json'), JSON.stringify(snapshot));
  console.log(`Saved ${snapshot.entries.length} entries`);
})();

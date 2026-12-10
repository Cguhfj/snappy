// Raw, Ticketmaster-shaped events built from the REAL, verified DC shows in
// lib/verified-dc-shows.js (checked against the venues' own calendars).
// Used by scripts/snapshot-places.js to know which venues to look up.
// No invented artists, dates or prices live here anymore.

const { verifiedDCShows } = require('./verified-dc-shows');

function sampleRawEvents() {
  const ticketmaster = verifiedDCShows().map((show) => ({
    name: show.artist,
    dates: { start: { localDate: show.date, localTime: `${show.time}:00` } },
    _embedded: {
      venues: [{
        name: show.venue,
        city: { name: 'Washington' },
        state: { stateCode: 'DC' },
        location: { latitude: show.latitude, longitude: show.longitude },
      }],
      attractions: [{ name: show.artist }],
    },
    classifications: [{ primary: true, genre: { name: show.genre } }],
    priceRanges: [],
    url: show.providers[0].url,
  }));
  return { ticketmaster, seatgeek: [] };
}

module.exports = { sampleRawEvents };

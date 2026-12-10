const test = require('node:test');
const assert = require('node:assert/strict');
const { combineEvents, getDCEvents, isInWashingtonDC } = require('../lib/ticket-sources');

const ticketmasterEvent = {
  name: 'The National: Homecoming Tour',
  dates: { start: { localDate: '2027-03-10', localTime: '20:00:00' } },
  _embedded: {
    attractions: [{ name: 'The National' }],
    venues: [{ name: 'The Anthem', city: { name: 'Washington' }, state: { stateCode: 'DC' }, location: { latitude: '38.8781', longitude: '-77.0261' } }],
  },
  priceRanges: [{ min: 55, max: 125, currency: 'USD' }],
  url: 'https://www.ticketmaster.com/event/123',
};

const seatgeekEvent = {
  title: 'The National',
  datetime_local: '2027-03-10T20:00:00',
  performers: [{ name: 'The National', image: 'https://images.example.test/national.jpg' }],
  venue: { name: 'The Anthem', city: 'Washington', state: 'DC', location: { lat: 38.8781, lon: -77.0261 } },
  stats: { lowest_price: 75 },
  url: 'https://seatgeek.com/the-national-tickets',
};

test('averages starting prices only when two providers list the same dated show', () => {
  const [event] = combineEvents([ticketmasterEvent], [seatgeekEvent]);

  assert.equal(event.artist, 'The National');
  assert.equal(event.averagePrice, 65);
  assert.equal(event.startingPrice, 55);
  assert.equal(event.pricedProviderCount, 2);
  assert.equal(event.latitude, 38.8781);
  assert.equal(event.longitude, -77.0261);
  assert.deepEqual(event.providers.map((provider) => provider.name), ['Ticketmaster', 'SeatGeek']);
});

test('does not call one provider price an average', () => {
  const [event] = combineEvents([ticketmasterEvent], []);

  assert.equal(event.averagePrice, null);
  assert.equal(event.startingPrice, 55);
  assert.equal(event.pricedProviderCount, 1);
});

test('does not treat a non-USD Ticketmaster range as a USD price', () => {
  const nonUsdEvent = {
    ...ticketmasterEvent,
    priceRanges: [{ min: 45, max: 100, currency: 'EUR' }],
  };
  const [event] = combineEvents([nonUsdEvent], []);

  assert.equal(event.averagePrice, null);
  assert.equal(event.startingPrice, null);
  assert.equal(event.providers[0].price, null);
});

test('keeps different event dates separate and rejects unsafe seller URLs', () => {
  const anotherDate = {
    ...seatgeekEvent,
    datetime_local: '2027-03-11T20:00:00',
    url: 'javascript:alert(1)',
  };
  const events = combineEvents([ticketmasterEvent], [anotherDate]);

  assert.equal(events.length, 2);
  assert.equal(events[1].providers[0].url, null);
  assert.equal(events.every((event) => event.averagePrice === null), true);
});

test('reports provider setup requirements without returning sample prices', async () => {
  const result = await getDCEvents({ SNAPPY_DISABLE_SAMPLE_DATA: '1' });

  assert.deepEqual(result.events, []);
  assert.equal(result.sample, false);
  assert.deepEqual(result.providers.map((provider) => provider.state), ['not-configured', 'not-configured']);
});

test('shows the real, dated list of Washington, DC shows when no provider is configured', async () => {
  const result = await getDCEvents({});

  assert.equal(result.sample, false);
  assert.equal(result.verifiedList.checkedOn, '2026-12-07');
  assert.ok(result.events.every((event) => event.verified === true && event.city === 'Washington, DC'));
  assert.ok(result.events.every((event) => event.providers[0].url.startsWith('https://impconcerts.com/event/')));
  assert.ok(result.events.every((event) => event.latitude !== null && event.longitude !== null));
});

test('keeps only shows in the District itself', () => {
  assert.equal(isInWashingtonDC({ city: 'Washington, DC' }), true);
  assert.equal(isInWashingtonDC({ city: 'Silver Spring, MD' }), false);
  assert.equal(isInWashingtonDC({ city: 'Alexandria, VA' }), false);
});

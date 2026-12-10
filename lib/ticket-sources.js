const { verifiedDCShows, CHECKED_ON, SOURCE_URL } = require('./verified-dc-shows');

const DC_CENTER ='38.9072,-77.0369';
const SEARCH_RADIUS_MILES = 10; // feeds are queried near downtown, then trimmed to DC itself below
const MAX_EVENTS = 100;

function eventDate(value) {
  return typeof value === 'string' ? value.slice(0, 10) : '';
}

function normalizeArtist(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(featuring|feat|ft|with|live|tour|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function similarArtist(left, right) {
  const a = normalizeArtist(left);
  const b = normalizeArtist(right);
  if (!a || !b) return false;
  if (a === b) return true;

  const leftWords = new Set(a.split(' '));
  const rightWords = new Set(b.split(' '));
  const shared = [...leftWords].filter((word) => rightWords.has(word)).length;
  const union = new Set([...leftWords, ...rightWords]).size;
  return Math.min(leftWords.size, rightWords.size) > 1 && shared / union >= 0.8;
}

function validPrice(value) {
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : null;
}

function validCoordinate(value, minimum, maximum) {
  if (value === null || value === undefined || value === '') return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum ? coordinate : null;
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function sourceEvent(event, provider) {
  if (provider === 'Ticketmaster') {
    const venue = event?._embedded?.venues?.[0];
    const artist = event?._embedded?.attractions?.[0]?.name || event?.name;
    const image = event?.images?.find((item) => item.ratio === '16:9')?.url || event?.images?.[0]?.url;
    const range = event?.priceRanges?.find((item) => item.currency === 'USD');
    return {
      artist,
      date: eventDate(event?.dates?.start?.localDate),
      time: event?.dates?.start?.localTime || '',
      venue: venue?.name || 'Venue to be announced',
      city: [venue?.city?.name, venue?.state?.stateCode].filter(Boolean).join(', ') || 'Washington, DC',
      genre: event?.classifications?.find((item) => item.primary)?.genre?.name || 'Live music',
      image: safeUrl(image),
      latitude: validCoordinate(venue?.location?.latitude, -90, 90),
      longitude: validCoordinate(venue?.location?.longitude, -180, 180),
      provider: {
        name: provider,
        price: validPrice(range?.min),
        currency: range?.currency || 'USD',
        url: safeUrl(event?.url),
      },
    };
  }

  const performer = event?.performers?.[0];
  const venue = event?.venue;
  return {
    artist: performer?.name || event?.title,
    date: eventDate(event?.datetime_local),
    time: typeof event?.datetime_local === 'string' ? event.datetime_local.slice(11, 16) : '',
    venue: venue?.name || 'Venue to be announced',
    city: [venue?.city, venue?.state].filter(Boolean).join(', ') || 'Washington, DC',
    genre: performer?.genres?.[0]?.name || 'Live music',
    image: safeUrl(performer?.image),
    latitude: validCoordinate(venue?.location?.lat, -90, 90),
    longitude: validCoordinate(venue?.location?.lon, -180, 180),
    provider: {
      name: provider,
      price: validPrice(event?.stats?.lowest_price),
      currency: 'USD',
      url: safeUrl(event?.url),
    },
  };
}

function combineEvents(ticketmasterEvents = [], seatgeekEvents = []) {
  const combined = [];
  const insert = (rawEvent, providerName) => {
    const incoming = sourceEvent(rawEvent, providerName);
    if (!incoming.artist || !incoming.date) return;

    let existing = combined.find((event) => (
      event.date === incoming.date && similarArtist(event.artist, incoming.artist)
    ));
    if (!existing) {
      existing = {
        id: `${incoming.date}-${normalizeArtist(incoming.artist).replace(/\s+/g, '-')}-${combined.length}`,
        artist: incoming.artist,
        date: incoming.date,
        time: incoming.time,
        venue: incoming.venue,
        city: incoming.city,
        genre: incoming.genre,
        image: incoming.image,
        latitude: incoming.latitude,
        longitude: incoming.longitude,
        providers: [],
      };
      combined.push(existing);
    }

    if (!existing.providers.some((provider) => provider.name === providerName)) {
      existing.providers.push(incoming.provider);
    }
    if (existing.venue === 'Venue to be announced' && incoming.venue !== 'Venue to be announced') existing.venue = incoming.venue;
    if (!existing.image && incoming.image) existing.image = incoming.image;
    if (!existing.time && incoming.time) existing.time = incoming.time;
    if (existing.latitude === null && incoming.latitude !== null) existing.latitude = incoming.latitude;
    if (existing.longitude === null && incoming.longitude !== null) existing.longitude = incoming.longitude;
  };

  ticketmasterEvents.forEach((event) => insert(event, 'Ticketmaster'));
  seatgeekEvents.forEach((event) => insert(event, 'SeatGeek'));

  return combined.map((event) => {
    const priced = event.providers.filter((provider) => provider.price !== null);
    const averagePrice = priced.length >= 2
      ? Math.round((priced.reduce((sum, provider) => sum + provider.price, 0) / priced.length) * 100) / 100
      : null;
    const startingPrice = priced.length
      ? Math.min(...priced.map((provider) => provider.price))
      : null;
    return { ...event, averagePrice, startingPrice, pricedProviderCount: priced.length };
  });
}

async function getJson(url, providerName) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`${providerName} returned HTTP ${response.status}`);
  return response.json();
}

async function loadTicketmaster(apiKey) {
  if (!apiKey) return { state: 'not-configured', message: 'Set TICKETMASTER_API_KEY on the server.', events: [] };
  const url = new URL('https://app.ticketmaster.com/discovery/v2/events.json');
  url.search = new URLSearchParams({
    apikey: apiKey,
    latlong: DC_CENTER,
    radius: String(SEARCH_RADIUS_MILES),
    unit: 'miles',
    classificationName: 'music',
    sort: 'date,asc',
    size: String(MAX_EVENTS),
    startDateTime: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  });
  const data = await getJson(url, 'Ticketmaster');
  return { state: 'connected', events: data?._embedded?.events || [] };
}

async function loadSeatGeek(clientId) {
  if (!clientId) return { state: 'not-configured', message: 'Set SEATGEEK_CLIENT_ID on the server.', events: [] };
  const url = new URL('https://api.seatgeek.com/2/events');
  url.search = new URLSearchParams({
    client_id: clientId,
    lat: DC_CENTER.split(',')[0],
    lon: DC_CENTER.split(',')[1],
    range: `${SEARCH_RADIUS_MILES}mi`,
    'taxonomies.name': 'concert',
    sort: 'datetime_local.asc',
    per_page: String(MAX_EVENTS),
    'datetime_local.gte': new Date().toISOString(),
  });
  const data = await getJson(url, 'SeatGeek');
  return { state: 'connected', events: data?.events || [] };
}

async function sourceResult(name, load) {
  try {
    return { name, ...(await load()) };
  } catch (error) {
    return { name, state: 'unavailable', message: error.message, events: [] };
  }
}

// Keep only shows in the District itself (not Maryland or Virginia suburbs).
function isInWashingtonDC(event) {
  return /(^|,\s*)DC$/i.test(String(event.city || '').trim());
}

async function getDCEvents(env = process.env) {
  const [ticketmaster, seatgeek] = await Promise.all([
    sourceResult('Ticketmaster', () => loadTicketmaster(env.TICKETMASTER_API_KEY)),
    sourceResult('SeatGeek', () => loadSeatGeek(env.SEATGEEK_CLIENT_ID)),
  ]);
  // No ticket feed configured: show the real, hand-checked list of upcoming DC shows.
  const useVerifiedList = ticketmaster.state === 'not-configured' && seatgeek.state === 'not-configured'
    && env.SNAPPY_DISABLE_SAMPLE_DATA !== '1';
  const today = new Date().toISOString().slice(0, 10);
  const events = (useVerifiedList
    ? verifiedDCShows(today)
    : combineEvents(ticketmaster.events, seatgeek.events).filter(isInWashingtonDC))
    .filter((event) => event.date >= today)
    .sort((a, b) => {
      const aPrice = a.averagePrice ?? a.startingPrice;
      const bPrice = b.averagePrice ?? b.startingPrice;
      if (aPrice === null && bPrice !== null) return 1;
      if (bPrice === null && aPrice !== null) return -1;
      if (aPrice !== null && bPrice !== null && aPrice !== bPrice) return aPrice - bPrice;
      return a.date.localeCompare(b.date);
    });

  return {
    events,
    sample: false,
    verifiedList: useVerifiedList ? { checkedOn: CHECKED_ON, source: SOURCE_URL } : null,
    providers: [ticketmaster, seatgeek].map(({ name, state, message, events: sourceEvents }) => ({
      name,
      state,
      message: message || null,
      eventCount: sourceEvents.length,
    })),
    fetchedAt: new Date().toISOString(),
    location: { name: 'Washington, DC' },
  };
}

module.exports = { combineEvents, getDCEvents, isInWashingtonDC };

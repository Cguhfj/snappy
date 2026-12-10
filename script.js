const storageKey = 'snappy-dc-itinerary';
const plansStorageKey = 'snappy-dc-plans';
const sessionStorageKey = 'snappy-supabase-session';
const displayNameKey = 'snappy-chat-display-name';
const content = document.querySelector('#view-content');
const viewTitle = document.querySelector('#view-title');
const viewKicker = document.querySelector('#view-kicker');
const planCount = document.querySelector('#plan-count');
const sourceStatus = document.querySelector('#source-status');
const filters = document.querySelector('#concert-filters');
const refreshButton = document.querySelector('#refresh-events');
const groupCount = document.querySelector('#group-count');
// Team mode shows the tools we use to demo and evaluate Snappy (rules baseline,
// review queue, reset). Fans don't see them. Turn on with ?team=1, off with ?team=0.
const teamMode = (() => {
  const params = new URLSearchParams(location.search);
  try {
    if (params.get('team') === '1' || params.get('demo') === '1') localStorage.setItem('snappy-team-mode', '1');
    if (params.get('team') === '0') localStorage.removeItem('snappy-team-mode');
    return localStorage.getItem('snappy-team-mode') === '1';
  } catch {
    return params.get('team') === '1' || params.get('demo') === '1';
  }
})();
document.body.classList.toggle('team-mode', teamMode);
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

let concerts = [];
let itinerary = loadItinerary();
let plans = loadPlans();
let providers = [];
let sampleMode = false;
let verifiedList = null;
let activeView = 'concerts';
let refreshing = false;
let selectedEventId = null;
let selectedPlaceType = 'food';
let nearbyPlaces = [];
let placesLoading = false;
let supabaseConfig = null;
let authSession = loadSession();
let groups = [];
let activeGroupId = null;
let groupMessages = [];
let groupPolling = null;
let displayName = localStorage.getItem(displayNameKey) || '';
let groupMessageError = '';

function loadItinerary() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(saved)
      ? saved.filter((item) => item && typeof item.id === 'string' && typeof item.artist === 'string')
      : [];
  } catch {
    return [];
  }
}

function loadPlans() {
  try {
    const saved = JSON.parse(localStorage.getItem(plansStorageKey) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function savePlans() {
  try {
    localStorage.setItem(plansStorageKey, JSON.stringify(plans));
    return true;
  } catch (error) {
    showToast(`Could not save your trip plan: ${error.message}`, true);
    return false;
  }
}

const localGroupsKey = 'snappy-local-groups';
const localUserId = 'this-device';

function supabaseReady() {
  return Boolean(supabaseConfig?.supabaseUrl && supabaseConfig?.supabaseAnonKey);
}

function currentUserId() {
  return supabaseReady() ? authSession?.user?.id : localUserId;
}

function loadLocalGroups() {
  try {
    const saved = JSON.parse(localStorage.getItem(localGroupsKey) || '{}');
    return {
      groups: Array.isArray(saved.groups) ? saved.groups : [],
      messages: saved.messages && typeof saved.messages === 'object' ? saved.messages : {},
    };
  } catch {
    return { groups: [], messages: {} };
  }
}

function saveLocalGroups(data) {
  localStorage.setItem(localGroupsKey, JSON.stringify(data));
}

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(sessionStorageKey) || 'null');
  } catch {
    return null;
  }
}

function saveItinerary() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(itinerary));
    planCount.textContent = String(itinerary.length);
    return true;
  } catch (error) {
    showToast(`Could not save your itinerary: ${error.message}`, true);
    return false;
  }
}

function ensurePlan(event) {
  if (!event) return null;
  selectedEventId = event.id;
  if (!plans[event.id]) {
    plans[event.id] = { event, tickets: 2, stops: [] };
  } else {
    plans[event.id].event = event;
  }
  if (!itinerary.some((saved) => saved.id === event.id)) {
    itinerary.push(event);
    saveItinerary();
  }
  savePlans();
  return plans[event.id];
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function showToast(message, isError = false) {
  let toast = document.querySelector('#snappy-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'snappy-toast';
    toast.className = 'snappy-toast';
    toast.setAttribute('role', 'status');
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.classList.add('is-visible');
  window.setTimeout(() => toast.classList.remove('is-visible'), 3500);
}

function formatDate(date) {
  if (!date) return 'Date to be announced';
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric'
  });
}

const realPrices = {};
let realPriceRender = null;

function priceForSort(event) {
  return realPrices[event.id]?.allIn ?? event.averagePrice ?? event.startingPrice;
}

// Runs the AI all-in check for every show (results are cached on the server) so each
// card can lead with the real price instead of the advertised starting price.
async function prefetchRealPrices() {
  const queue = concerts.filter((event) => !realPrices[event.id]);
  queue.forEach((event) => { realPrices[event.id] = { status: 'loading' }; });
  scheduleRealPriceRender();
  const worker = async () => {
    while (queue.length) {
      const event = queue.shift();
      try {
        const response = await fetch('/api/allin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, qty: 2 }) });
        const result = await response.json();
        const best = result.ai?.status === 'ok' ? result.ai.rows.find((row) => row.status === 'ranked') : null;
        realPrices[event.id] = best ? { status: 'ok', allIn: best.allIn, seller: best.seller, listed: best.price } : { status: 'unavailable' };
      } catch {
        realPrices[event.id] = { status: 'unavailable' };
      }
      scheduleRealPriceRender();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

function scheduleRealPriceRender() {
  if (realPriceRender) return;
  realPriceRender = setTimeout(() => {
    realPriceRender = null;
    if (activeView === 'concerts') renderConcerts();
  }, 250);
}

function filteredConcerts() {
  const form = new FormData(filters);
  const query = String(form.get('query') || '').trim().toLowerCase();
  const date = String(form.get('date') || '');
  const budget = form.get('budget') === '' ? null : Number(form.get('budget'));
  const sort = form.get('sort');
  const matching = concerts.filter((event) => {
    const text = `${event.artist} ${event.venue} ${event.city} ${event.genre}`.toLowerCase();
    const price = priceForSort(event);
    return (!query || text.includes(query))
      && (!date || event.date >= date)
      && (budget === null || (price !== null && price <= budget));
  });

  return matching.sort((a, b) => {
    if (sort === 'date') return a.date.localeCompare(b.date) || (priceForSort(a) ?? Infinity) - (priceForSort(b) ?? Infinity);
    const aPrice = priceForSort(a);
    const bPrice = priceForSort(b);
    if (aPrice === null && bPrice !== null) return 1;
    if (bPrice === null && aPrice !== null) return -1;
    return (aPrice ?? 0) - (bPrice ?? 0) || a.date.localeCompare(b.date);
  });
}

function priceSummary(event) {
  const real = realPrices[event.id];
  const listed = event.averagePrice ?? event.startingPrice;
  if (real?.status === 'ok') {
    return `<div class="price-summary real-price">
    <span>Example all-in price · simulated listings</span>
    <strong>${money.format(real.allIn)}</strong>
    <small>per ticket, cheapest verified (${escapeHtml(real.seller)}) · listed from ${listed == null ? '—' : money.format(listed)} before fees</small>
  </div>`;
  }
  if (real?.status === 'loading') {
    return `<div class="price-summary real-price is-loading">
    <span>Example all-in price · simulated listings</span>
    <strong>Checking…</strong>
    <small>Listed from ${listed == null ? '—' : money.format(listed)} before fees</small>
  </div>`;
  }
  const hasAverage = event.averagePrice !== null && event.averagePrice !== undefined;
  const price = hasAverage ? event.averagePrice : event.startingPrice;
  const heading = hasAverage
    ? 'Average starting price'
    : event.pricedProviderCount === 1 ? 'One provider · not an average' : 'No starting price reported';
  const note = hasAverage
    ? `Average of ${event.pricedProviderCount} provider starting prices · before fees`
    : event.pricedProviderCount === 1 ? 'Single source only · before fees' : 'Open a seller to check availability';
  return `<div class="price-summary">
    <span>${heading}</span>
    <strong>${price === null || price === undefined ? '—' : money.format(price)}</strong>
    <small>${note}</small>
  </div>`;
}

function providerLinks(event) {
  return `<div class="provider-prices" aria-label="Provider starting prices">${(event.providers || []).map((provider) => {
    const url = safeHttpsUrl(provider.url);
    const price = provider.price === null || provider.price === undefined ? 'Price unavailable' : money.format(provider.price);
    const label = `${provider.name}: ${price}`;
    return url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} <span aria-hidden="true">↗</span></a>`
      : `<span>${escapeHtml(label)}</span>`;
  }).join('')}</div>`;
}

function eventCard(event) {
  const saved = itinerary.some((item) => item.id === event.id);
  const image = safeHttpsUrl(event.image);
  return `<article class="concert-card">
    ${image ? `<img class="event-image" src="${escapeHtml(image)}" alt="" loading="lazy" />` : `<div class="event-image event-image-empty" aria-hidden="true"><span>♪</span><b>${escapeHtml(event.artist)}</b><small>${escapeHtml(event.venue)}</small></div>`}
    <div class="concert-card-body">
      <div class="concert-card-top"><span class="concert-date">${escapeHtml(formatDate(event.date))}</span><span class="concert-tag">${escapeHtml(event.genre || 'Live music')}</span>${event.sample ? '<span class="concert-tag sample-tag">Sample</span>' : ''}${event.soldOut ? '<span class="concert-tag sample-tag">Sold out</span>' : ''}</div>
      <h4>${escapeHtml(event.artist)}</h4><p class="concert-venue">${escapeHtml(event.venue)} · ${escapeHtml(event.city)}</p>
      <p class="event-time">${escapeHtml(event.time ? `${event.timeLabel ? `${event.timeLabel} ` : ''}${formatClock(event.time.slice(0, 5))}` : 'Time to be announced')}</p>
      ${priceSummary(event)}
      ${providerLinks(event)}
      <div class="concert-card-actions">
        <button class="small-button allin-button" type="button" data-action="allin" data-id="${escapeHtml(event.id)}">✦ AI price check: see the all-in price</button>
        <button class="small-button" type="button" data-action="plan" data-id="${escapeHtml(event.id)}">Plan this night</button>
        <button class="quiet-button" type="button" data-action="share" data-id="${escapeHtml(event.id)}">Share with friends ↗</button>
        <button class="small-button" type="button" data-action="add" data-id="${escapeHtml(event.id)}" ${saved ? 'disabled' : ''}>${saved ? '✓ Saved' : '♡ Save show'}</button>
      </div>
    </div>
  </article>`;
}

function sourceStatusMarkup() {
  if (verifiedList) {
    return `<p class="source-sample"><b>Real Washington, DC shows</b> Checked ${escapeHtml(formatDate(verifiedList.checkedOn))} against the venues' own calendars (9:30 Club, The Anthem, The Atlantis, Lincoln Theatre). Open a show for today's price.</p>`;
  }
  if (sampleMode) {
    return '<p class="source-sample"><b>Demo lineup</b> Example DC concerts and prices for previewing Snappy.</p>';
  }
  return providers
    .filter((provider) => provider.state !== 'not-configured')
    .map((provider) => {
      const stateLabel = provider.state === 'connected' ? `Connected · ${provider.eventCount} events` : 'Feed unavailable';
      return `<div class="source-provider source-${escapeHtml(provider.state)}"><span>${escapeHtml(provider.name)}</span><b>${escapeHtml(stateLabel)}</b></div>`;
    }).join('');
}

function renderSourceStatus() {
  sourceStatus.innerHTML = sourceStatusMarkup();
}

function renderConcerts() {
  viewKicker.textContent = verifiedList ? 'REAL SHOWS · WASHINGTON, DC' : sampleMode ? 'DEMO LINEUP · WASHINGTON, DC' : 'LIVE EVENTS · WASHINGTON, DC';
  viewTitle.textContent = 'Upcoming concerts';
  const events = filteredConcerts();
  if (!events.length) {
    const noFeedsConfigured = concerts.length === 0 && providers.length && providers.every((provider) => provider.state === 'not-configured');
    const noLiveResults = concerts.length === 0;
    content.innerHTML = `<div class="empty-state">
      <strong>${noFeedsConfigured ? 'No DC shows to show right now' : noLiveResults ? 'No live events returned' : 'No concerts match these filters'}</strong>
      <p>${noFeedsConfigured
        ? 'Check back soon for upcoming concerts around Washington, DC.'
        : noLiveResults
          ? 'Try refreshing later or check the provider status above.'
          : 'Adjust your search, date, or price limit to see more events.'}</p>
      ${noLiveResults ? '<a class="small-button" href="https://www.ticketmaster.com/browse/concerts" target="_blank" rel="noopener noreferrer">Browse Ticketmaster ↗</a>' : ''}
    </div>`;
    return;
  }
  content.innerHTML = `<p class="results-count">${events.length} ${events.length === 1 ? 'show' : 'shows'} · sorted by ${filters.elements.sort.value === 'date' ? 'date' : 'example all-in price'}</p><div class="concert-grid">${events.map(eventCard).join('')}</div>`;
}

function renderItinerary() {
  viewKicker.textContent = 'SAVED ON THIS DEVICE';
  viewTitle.textContent = 'My saved shows';
  content.innerHTML = itinerary.length
    ? `<div class="plan-list">${itinerary.map((event) => `<article class="plan-item">
        <div><span class="concert-tag">${escapeHtml(event.genre || 'Live music')} · ${escapeHtml(formatDate(event.date))}</span><h4>${escapeHtml(event.artist)}</h4>
          <p>${escapeHtml(event.venue)} · ${escapeHtml(event.city)} · ${escapeHtml(event.time || 'Time TBA')}</p>
          ${priceSummary(event)}${providerLinks(event)}
        </div>
        <div class="plan-actions"><button class="small-button" type="button" data-action="plan" data-id="${escapeHtml(event.id)}">Plan this night</button>
          <button class="danger-button" type="button" data-action="remove" data-id="${escapeHtml(event.id)}">Remove</button></div>
      </article>`).join('')}</div>`
    : '<div class="empty-state"><strong>No shows saved yet</strong><p>Save a DC-area concert and it will appear here.</p><button class="small-button" type="button" data-view="concerts">Find shows</button></div>';
}

function currentPlan() {
  const event = itinerary.find((item) => item.id === selectedEventId) || itinerary[0];
  if (!event) return null;
  selectedEventId = event.id;
  return ensurePlan(event);
}

function renderPlanStops(plan) {
  return plan.stops.length
    ? `<div class="trip-stops">${plan.stops.map((stop, index) => {
      const placeUrl = safeHttpsUrl(stop.url);
      return `<article class="trip-stop">
        <div class="trip-stop-copy">
          <span class="concert-tag">${escapeHtml(stop.category)} · ${index + 1}</span>
          <h4>${placeUrl ? `<a href="${escapeHtml(placeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(stop.name)} ↗</a>` : escapeHtml(stop.name)}</h4>
          <p>${escapeHtml(stop.address || 'Address not listed')}</p>
        </div>
        <div class="trip-stop-controls">
          <label>Time<input type="time" data-stop-field="time" data-stop-id="${escapeHtml(stop.id)}" value="${escapeHtml(stop.time || '')}" /></label>
          <label>Budget ($)<input type="number" min="0" step="1" data-stop-field="cost" data-stop-id="${escapeHtml(stop.id)}" value="${escapeHtml(stop.cost ?? 0)}" /></label>
          <button type="button" class="quiet-button" data-action="move-stop" data-direction="-1" data-stop-id="${escapeHtml(stop.id)}" ${index === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="quiet-button" data-action="move-stop" data-direction="1" data-stop-id="${escapeHtml(stop.id)}" ${index === plan.stops.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="danger-button" data-action="remove-stop" data-stop-id="${escapeHtml(stop.id)}">Remove</button>
        </div>
      </article>`;
    }).join('')}</div>`
    : '<div class="empty-state compact-empty"><strong>No stops yet</strong><p>Add a nearby place to start organizing your concert night.</p></div>';
}

function formatDistance(meters) {
  const miles = meters / 1609.34;
  return miles < 0.1 ? `${Math.round(meters * 3.281)} ft` : `${miles.toFixed(1)} mi`;
}

function renderNearbyPlaces() {
  if (placesLoading) return '<div class="loading-state"><span class="loading-dot"></span> Looking nearby…</div>';
  if (!nearbyPlaces.length) return '<p class="muted small-muted">Tap Hotels, Food & drink or Activities to see places near the venue.</p>';
  return `<div class="nearby-place-list">${nearbyPlaces.map((place) => `<article class="nearby-place">
    <div><h4>${escapeHtml(place.name)}</h4><p>${escapeHtml(place.category)}${place.address ? ` · ${escapeHtml(place.address)}` : ''}${Number.isFinite(place.distanceMeters) ? ` · ${escapeHtml(formatDistance(place.distanceMeters))} from venue` : ''}</p></div>
    <button class="small-button" type="button" data-action="add-stop" data-place-id="${escapeHtml(place.id)}">Add to plan</button>
  </article>`).join('')}</div><p class="map-attribution">Place data © OpenStreetMap contributors · within 2.5 km of the venue</p>`;
}

function renderPlanner() {
  viewKicker.textContent = 'YOUR DC CONCERT NIGHT';
  viewTitle.textContent = 'Trip planner';
  const plan = currentPlan();
  if (!plan) {
    content.innerHTML = '<div class="empty-state"><strong>Save a concert to start planning</strong><p>Pick a DC-area show first, then add places and build your night.</p><button class="small-button" type="button" data-view="concerts">Find concerts</button></div>';
    return;
  }
  const event = plan.event;
  const planCost = planCosts(plan);
  const ticketCount = planCost.tickets;
  const ticketEstimate = planCost.ticketTotal;
  const stopsEstimate = planCost.stopsTotal;
  const grandEstimate = planCost.total;
  content.innerHTML = `<section class="trip-planner">
    <div class="selected-show">
      <div><span class="concert-tag">YOUR SHOW</span><h4>${escapeHtml(event.artist)}</h4><p>${escapeHtml(event.venue)} · ${escapeHtml(formatDate(event.date))}</p></div>
      <label>Tickets<input id="trip-ticket-count" type="number" min="1" max="12" value="${ticketCount}" /></label>
    </div>
    <div class="trip-budget">
      <span>Estimated trip total</span><strong>${grandEstimate === null ? 'Ticket price unavailable' : money.format(grandEstimate)}</strong>
      <small>${ticketEstimate === null ? 'Ticket price not included' : `${money.format(ticketEstimate)} tickets ${planCost.allIn ? 'all-in' : 'before fees'}`} + ${money.format(stopsEstimate)} planned stops · estimates only</small>
    </div>
    ${groups.length
      ? `<div class="plan-share-row"><label>Share with group<select id="plan-share-group">${groups.map((group) => `<option value="${escapeHtml(group.id)}" ${group.id === activeGroupId ? 'selected' : ''}>${escapeHtml(group.name)}</option>`).join('')}</select></label><button class="outline-button" type="button" data-action="share-plan">Share this plan ↗</button></div>`
      : '<button class="outline-button" type="button" data-view="groups">Create a friend group to share this plan ↗</button>'}
    <div class="trip-section-heading"><div><p class="workspace-kicker">NEAR ${escapeHtml(event.venue.toUpperCase())}</p><h4>Add places to your night</h4></div></div>
    ${event.latitude == null || event.longitude == null
      ? `<p class="empty-state compact-empty">This event feed did not provide venue coordinates, so nearby place search is unavailable. <a href="https://www.google.com/maps/search/hotels+restaurants+near+${encodeURIComponent(event.venue + ' ' + event.city)}" target="_blank" rel="noopener noreferrer">Search this area on Maps ↗</a></p>`
      : `<div class="place-category-tabs" role="group" aria-label="Nearby place type">
        <button type="button" data-action="places" data-type="hotel" class="${selectedPlaceType === 'hotel' ? 'is-active' : ''}">🏨 Hotels</button>
        <button type="button" data-action="places" data-type="food" class="${selectedPlaceType === 'food' ? 'is-active' : ''}">🍽️ Food & drink</button>
        <button type="button" data-action="places" data-type="activity" class="${selectedPlaceType === 'activity' ? 'is-active' : ''}">🎨 Activities</button>
      </div>
      ${renderNearbyPlaces()}`}
    <div class="trip-section-heading stop-heading"><div><p class="workspace-kicker">YOUR SCHEDULE</p><h4>Stops in your itinerary</h4></div></div>
    ${renderPlanStops(plan)}
    <div class="review-plan-bar">
      <div><b>${plan.confirmedAt ? 'Plan confirmed ✓' : 'Ready to check your night?'}</b><small>${plan.stops.length} ${plan.stops.length === 1 ? 'stop' : 'stops'} · ${grandEstimate === null ? 'ticket price unavailable' : `${money.format(grandEstimate)} estimated`}</small></div>
      <button class="button" type="button" data-action="review-plan">${plan.confirmedAt ? 'View confirmed plan' : 'Review & confirm plan'} <span>→</span></button>
    </div>
    <p class="price-disclaimer">Hotel, restaurant and activity details come from OpenStreetMap and may be incomplete. Prices are your own estimates; confirm opening hours and bookings directly.</p>
  </section>`;
}

function displayNameForm() {
  return `<label class="group-name-field">Your name for the group<input id="group-display-name" maxlength="40" value="${escapeHtml(displayName)}" placeholder="e.g. Alex" required /></label>`;
}

function activeGroup() {
  return groups.find((group) => group.id === activeGroupId) || null;
}

function renderGroupMessages() {
  return groupMessages.length
    ? groupMessages.map((message) => {
      const shared = message.shared_event;
      const eventCardMarkup = shared
        ? `<div class="shared-event-card"><span>🎟️ SHOW OPTION</span><b>${escapeHtml(shared.artist)}</b><small>${escapeHtml(shared.venue)} · ${escapeHtml(formatDate(shared.date))}</small>${shared.averagePrice != null ? `<strong>Average start: ${money.format(shared.averagePrice)}</strong>` : shared.startingPrice != null ? `<strong>Starting price: ${money.format(shared.startingPrice)} · one source</strong>` : ''}${safeHttpsUrl(shared.url) ? `<a href="${escapeHtml(safeHttpsUrl(shared.url))}" target="_blank" rel="noopener noreferrer">Open ticket seller ↗</a>` : ''}${Array.isArray(shared.stops) && shared.stops.length ? `<div class="shared-stops"><b>Planned stops</b>${shared.stops.map((stop) => `<small>${escapeHtml(stop.time || 'Time TBD')} · ${escapeHtml(stop.name)}${stop.address ? ` — ${escapeHtml(stop.address)}` : ''}</small>`).join('')}</div>` : ''}</div>`
        : '';
      return `<article class="chat-message ${message.user_id === currentUserId() ? 'is-mine' : ''}">
        <div class="chat-message-meta"><b>${escapeHtml(message.display_name || 'Friend')}</b><time>${escapeHtml(new Date(message.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</time></div>
        ${message.body ? `<p>${escapeHtml(message.body)}</p>` : ''}${eventCardMarkup}
      </article>`;
    }).join('')
    : '<div class="empty-state compact-empty"><strong>Start the conversation</strong><p>Share a show idea or say hello.</p></div>';
}

function renderGroups() {
  viewKicker.textContent = 'PLAN WITH YOUR PEOPLE';
  viewTitle.textContent = 'Friends & group chat';
  const groupButtons = groups.map((group) => `<button class="group-select-button ${group.id === activeGroupId ? 'is-active' : ''}" type="button" data-action="select-group" data-group-id="${escapeHtml(group.id)}">${escapeHtml(group.name)}</button>`).join('');
  const eventOptions = [...itinerary, ...concerts.filter((event) => !itinerary.some((saved) => saved.id === event.id))]
    .map((event) => `<option value="${escapeHtml(event.id)}" ${event.id === selectedEventId ? 'selected' : ''}>${escapeHtml(event.artist)} · ${escapeHtml(formatDate(event.date))}</option>`).join('');
  const group = activeGroup();
  const joinCode = new URLSearchParams(location.search).get('join') || '';
  content.innerHTML = `<section class="groups-workspace">
    <div class="groups-setup">
      <div class="group-forms">
        <form id="create-group-form" class="group-form">
          <h4>Create a trip group</h4>${displayNameForm()}
          <label>Group name<input name="groupName" maxlength="80" placeholder="e.g. Hozier night in DC" required /></label>
          <label>Share a concert option<select name="eventId"><option value="">Choose later</option>${eventOptions}</select></label>
          <button class="small-button" type="submit">Create group & invite friends</button>
        </form>
        <form id="join-group-form" class="group-form">
          <h4>Join with an invite</h4>
          <label>Invite code or link<input name="invite" value="${escapeHtml(joinCode)}" placeholder="Paste a friend's invite link" required /></label>
          <button class="outline-button" type="submit">Join group</button>
        </form>
      </div>
      <div class="group-list"><h4>Your groups <span class="pill">${groups.length}</span></h4>${groupButtons || '<p class="small-muted">Your joined groups will show here.</p>'}</div>
    </div>
    ${group ? `<section class="group-chat-panel">
      <header class="group-chat-header"><div><p class="workspace-kicker">GROUP CHAT</p><h4>${escapeHtml(group.name)}</h4></div>
        <button class="outline-button" type="button" data-action="copy-invite" data-code="${escapeHtml(group.invite_code)}">Copy invite link</button></header>
      <div class="group-share-show">
        <label>Share a concert with this group<select id="group-share-event"><option value="">Choose a show…</option>${eventOptions}</select></label>
        <button class="small-button" type="button" data-action="share-event" data-group-id="${escapeHtml(group.id)}">Share show</button>
      </div>
      <p class="group-chat-error" role="status">${escapeHtml(groupMessageError)}</p>
      <div class="chat-messages shared-chat-messages" id="group-chat-messages" aria-live="polite">${renderGroupMessages()}</div>
      <form class="chat-form shared-chat-form" id="group-message-form">
        <label class="sr-only" for="group-message-input">Message your group</label>
        <input id="group-message-input" name="message" maxlength="1200" placeholder="Message your friends…" required />
        <button class="small-button" type="submit">Send</button>
      </form>
      <p class="small-muted">${supabaseReady() ? 'Group chats refresh every few seconds. Keep the invite link private.' : 'In this demo, groups and chats are saved on this device only, so invite links open in the same browser. Keep invite links private.'}</p>
    </section>` : '<div class="empty-state compact-empty"><strong>Select a group or create one</strong><p>Invite friends with a private link to share concerts and chat.</p></div>'}
  </section>`;
}

async function findPlaces(type) {
  const plan = currentPlan();
  if (!plan || plan.event.latitude == null || plan.event.longitude == null) return;
  selectedPlaceType = ['hotel', 'food', 'activity'].includes(type) ? type : 'food';
  nearbyPlaces = [];
  placesLoading = true;
  renderPlanner();
  try {
    const params = new URLSearchParams({
      lat: String(plan.event.latitude),
      lon: String(plan.event.longitude),
      type: selectedPlaceType,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let response;
    try {
      response = await fetch(`/api/places?${params}`, { signal: controller.signal });
    } catch (error) {
      throw new Error(error.name === 'AbortError' ? 'the map service took too long. Try again, or try another category' : error.message);
    } finally {
      clearTimeout(timer);
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Place search returned HTTP ${response.status}`);
    nearbyPlaces = Array.isArray(result.places) ? result.places : [];
    if (!nearbyPlaces.length) showToast('No nearby places were returned. Try another category.', true);
  } catch (error) {
    showToast(`Could not load nearby places: ${error.message}`, true);
  } finally {
    placesLoading = false;
    renderPlanner();
  }
}

function showConfigGuidance(error) {
  showToast(error.message, true);
}

async function supabaseRequest(path, { method = 'GET', body, prefer } = {}) {
  if (!supabaseConfig?.supabaseUrl || !supabaseConfig?.supabaseAnonKey) {
    throw new Error('Supabase is not configured on the server.');
  }
  const request = async () => {
    const headers = {
      apikey: supabaseConfig.supabaseAnonKey,
      Authorization: `Bearer ${authSession?.access_token || supabaseConfig.supabaseAnonKey}`,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    return fetch(`${supabaseConfig.supabaseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  };
  let response = await request();
  if (response.status === 401 && authSession?.refresh_token) {
    await refreshAnonymousSession();
    response = await request();
  }
  const text = await response.text();
  let result = null;
  if (text) {
    try {
      result = JSON.parse(text);
    } catch {
      result = text;
    }
  }
  if (!response.ok) {
    const reason = typeof result === 'object' && result ? result.message || result.error_description || result.hint : result;
    throw new Error(reason || `Supabase returned HTTP ${response.status}`);
  }
  return result;
}

async function refreshAnonymousSession() {
  const response = await fetch(`${supabaseConfig.supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: supabaseConfig.supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: authSession.refresh_token }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) {
    authSession = null;
    localStorage.removeItem(sessionStorageKey);
    throw new Error('Your group chat session expired. Reload and rejoin with the group invite link.');
  }
  authSession = result;
  localStorage.setItem(sessionStorageKey, JSON.stringify(authSession));
}

async function ensureAnonymousSession() {
  if (authSession?.access_token && authSession?.user?.id) {
    if (authSession.expires_at && authSession.expires_at * 1000 < Date.now() + 60000 && authSession.refresh_token) {
      await refreshAnonymousSession();
    }
    return authSession;
  }
  const response = await fetch(`${supabaseConfig.supabaseUrl.replace(/\/$/, '')}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: supabaseConfig.supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: { app: 'snappy-dc' } }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token || !result.user?.id) {
    throw new Error(result.msg || result.message || result.error_description || 'Could not start anonymous group chat. Check that Supabase anonymous sign-ins are enabled.');
  }
  authSession = result;
  localStorage.setItem(sessionStorageKey, JSON.stringify(authSession));
  return authSession;
}

function saveDisplayName(value) {
  const name = String(value || '').trim().slice(0, 40);
  if (!name) throw new Error('Add your name before creating or joining a group.');
  displayName = name;
  localStorage.setItem(displayNameKey, name);
  return name;
}

async function loadGroups({ preferredId } = {}) {
  if (!supabaseReady()) {
    groups = loadLocalGroups().groups.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    groupCount.textContent = String(groups.length);
    if (preferredId && groups.some((group) => group.id === preferredId)) activeGroupId = preferredId;
    else if (!groups.some((group) => group.id === activeGroupId)) activeGroupId = groups[0]?.id || null;
    if (activeGroupId) await loadGroupMessages({ render: false });
    if (activeView === 'groups') renderGroups();
    return;
  }
  await ensureAnonymousSession();
  const query = new URLSearchParams({
    select: 'group_id,display_name,group:trip_groups!group_members_group_id_fkey(id,name,invite_code,event_snapshot,created_at)',
    user_id: `eq.${authSession.user.id}`,
    order: 'joined_at.desc',
  });
  const memberships = await supabaseRequest(`group_members?${query}`);
  groups = memberships.map((membership) => membership.group).filter(Boolean);
  groupCount.textContent = String(groups.length);
  if (preferredId && groups.some((group) => group.id === preferredId)) activeGroupId = preferredId;
  else if (!groups.some((group) => group.id === activeGroupId)) activeGroupId = groups[0]?.id || null;
  if (activeGroupId) await loadGroupMessages({ render: false });
  renderGroups();
  if (activeView === 'groups') startGroupPolling();
}

async function createGroup(form) {
  const formData = new FormData(form);
  const name = saveDisplayName(document.querySelector('#group-display-name')?.value);
  const groupName = String(formData.get('groupName') || '').trim().slice(0, 80);
  if (!groupName) throw new Error('Add a name for your group.');
  const selectedEvent = concerts.find((event) => event.id === formData.get('eventId'));
  if (selectedEvent && !itinerary.some((event) => event.id === selectedEvent.id)) {
    itinerary.push(selectedEvent);
    saveItinerary();
  }
  const inviteCode = crypto.randomUUID().replaceAll('-', '');
  if (!supabaseReady()) {
    const data = loadLocalGroups();
    const group = { id: crypto.randomUUID(), name: groupName, invite_code: inviteCode, event_snapshot: selectedEvent || {}, created_at: new Date().toISOString() };
    data.groups.push(group);
    data.messages[group.id] = [];
    if (selectedEvent) {
      data.messages[group.id].push(localMessage(group.id, name, `What do you think about ${selectedEvent.artist}?`, sharedEventFor(selectedEvent)));
    }
    saveLocalGroups(data);
    groupMessageError = '';
    await loadGroups({ preferredId: group.id });
    showToast(`Created ${groupName}. Copy the invite link to add friends.`);
    return;
  }
  const created = await supabaseRequest('trip_groups?select=id,name,invite_code,event_snapshot,created_at', {
    method: 'POST',
    prefer: 'return=representation',
    body: [{
      name: groupName,
      created_by: authSession.user.id,
      invite_code: inviteCode,
      event_snapshot: selectedEvent || {},
    }],
  });
  const group = Array.isArray(created) ? created[0] : null;
  if (!group?.id) throw new Error('The group was created but could not be loaded.');
  await supabaseRequest('group_members', {
    method: 'POST',
    prefer: 'return=minimal',
    body: [{ group_id: group.id, user_id: authSession.user.id, display_name: name }],
  });
  groupMessages = [];
  groupMessageError = '';
  await loadGroups({ preferredId: group.id });
  showToast(`Created ${groupName}. Copy the invite link to add friends.`);
}

function extractInviteCode(input) {
  const value = String(input || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value, location.origin);
    return url.searchParams.get('join') || value;
  } catch {
    return value;
  }
}

async function joinGroup(form) {
  const formData = new FormData(form);
  const name = saveDisplayName(document.querySelector('#group-display-name')?.value);
  const code = extractInviteCode(formData.get('invite'));
  if (!/^[a-f0-9]{20,64}$/i.test(code)) throw new Error('Enter a valid Snappy invite link or code.');
  let groupId;
  if (!supabaseReady()) {
    groupId = loadLocalGroups().groups.find((group) => group.invite_code === code)?.id;
    if (!groupId) throw new Error('That invite link is invalid or the group no longer exists.');
  } else {
    const result = await supabaseRequest('rpc/join_trip_group', {
      method: 'POST',
      body: { code, member_name: name },
    });
    groupId = typeof result === 'string' ? result : result?.join_trip_group;
  }
  if (!groupId) throw new Error('Supabase did not return the group. Check the database migration and invite code.');
  const url = new URL(location.href);
  url.searchParams.delete('join');
  history.replaceState(null, '', url);
  groupMessageError = '';
  await loadGroups({ preferredId: groupId });
  showToast('You joined the group. Say hello!');
}

async function loadGroupMessages({ render = true } = {}) {
  if (!activeGroupId || !currentUserId()) return;
  const requestedGroupId = activeGroupId;
  if (!supabaseReady()) {
    groupMessages = (loadLocalGroups().messages[requestedGroupId] || []).slice(-100);
    groupMessageError = '';
    if (render && activeView === 'groups') renderGroups();
    return;
  }
  const query = new URLSearchParams({
    select: 'id,group_id,user_id,display_name,body,shared_event,created_at',
    group_id: `eq.${requestedGroupId}`,
    order: 'created_at.desc',
    limit: '100',
  });
  try {
    const newestFirst = await supabaseRequest(`group_messages?${query}`);
    if (activeGroupId !== requestedGroupId) return;
    groupMessages = newestFirst.reverse();
    groupMessageError = '';
  } catch (error) {
    if (activeGroupId !== requestedGroupId) return;
    groupMessageError = error.message;
    if (render) renderGroups();
    return;
  }
  if (render && activeView === 'groups') {
    const messageList = document.querySelector('#group-chat-messages');
    if (messageList) {
      const nearBottom = messageList.scrollHeight - messageList.scrollTop - messageList.clientHeight < 100;
      messageList.innerHTML = renderGroupMessages();
      if (nearBottom) messageList.scrollTop = messageList.scrollHeight;
    }
    const errorBox = document.querySelector('.group-chat-error');
    if (errorBox) errorBox.textContent = groupMessageError;
  }
}

async function sendGroupMessage({ body = '', sharedEvent = null }) {
  const group = activeGroup();
  const message = String(body || '').trim().slice(0, 1200);
  if (!group || (!message && !sharedEvent)) throw new Error('Choose a group and enter a message.');
  const name = saveDisplayName(document.querySelector('#group-display-name')?.value || displayName || 'Concert fan');
  if (!supabaseReady()) {
    const data = loadLocalGroups();
    data.messages[group.id] = [...(data.messages[group.id] || []), localMessage(group.id, name, message, sharedEvent)];
    saveLocalGroups(data);
    await loadGroupMessages();
    scrollChatToBottom();
    return;
  }
  await supabaseRequest('group_messages', {
    method: 'POST',
    prefer: 'return=minimal',
    body: [{
      group_id: group.id,
      user_id: authSession.user.id,
      display_name: name,
      body: message,
      shared_event: sharedEvent,
    }],
  });
  await loadGroupMessages();
}

function localMessage(groupId, name, body, sharedEvent = null) {
  return { id: crypto.randomUUID(), group_id: groupId, user_id: localUserId, display_name: name, body: String(body || ''), shared_event: sharedEvent, created_at: new Date().toISOString() };
}

function sharedEventFor(event) {
  return {
    artist: event.artist,
    date: event.date,
    venue: event.venue,
    averagePrice: event.averagePrice ?? null,
    startingPrice: event.startingPrice ?? null,
    url: (event.providers || []).map((provider) => safeHttpsUrl(provider.url)).find(Boolean) || '',
  };
}

function scrollChatToBottom() {
  const messageList = document.querySelector('#group-chat-messages');
  if (messageList) messageList.scrollTop = messageList.scrollHeight;
}

async function copyInvite(code) {
  const invite = new URL(location.pathname, location.origin);
  invite.searchParams.set('join', code);
  invite.hash = 'experience';
  try {
    await navigator.clipboard.writeText(invite.toString());
    showToast('Invite link copied. Only share it with friends you want in this chat.');
  } catch {
    window.prompt('Copy this private group invite link:', invite.toString());
  }
}

function startGroupPolling() {
  stopGroupPolling();
  if (!activeGroupId || !supabaseConfig?.supabaseUrl) return;
  groupPolling = window.setInterval(() => loadGroupMessages(), 5000);
}

function stopGroupPolling() {
  if (groupPolling) window.clearInterval(groupPolling);
  groupPolling = null;
}

// ---------- All-in price check (AI step + rules baseline + human review) ----------
const reportsKey = 'snappy-price-reports';
const reviewerKey = 'snappy-reviewer-name';
const allInState = { event: null, result: null, loading: false, error: '', tab: 'ai', qty: 2 };

function loadReports() {
  try {
    const saved = JSON.parse(localStorage.getItem(reportsKey) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveReports(reports) {
  try {
    localStorage.setItem(reportsKey, JSON.stringify(reports));
  } catch (error) {
    showToast(`Could not save the report: ${error.message}`, true);
  }
}

function reportKey(event, listingId) {
  return `${event.artist}|${event.date}|${listingId}`;
}

function applyReviews(rows, event) {
  const reviews = loadReports().filter((report) => report.status === 'resolved');
  return rows.map((row) => {
    const review = reviews.find((item) => item.key === reportKey(event, row.id));
    if (!review) return row;
    const note = `Reviewed by ${review.reviewer}`;
    if (review.decision === 'not-ticket') return { ...row, status: 'excluded', flags: ['Not a concert ticket', note], reviewed: note };
    if (review.decision === 'fees-unclear') return { ...row, allIn: null, orderTotal: null, feesAdded: null, status: 'check', flags: ['Fees not verifiable', note], reviewed: note };
    if (review.decision === 'correct') return { ...row, reviewed: `${note}: price confirmed` };
    return row;
  });
}

function sellerUrl(event, seller) {
  const provider = (event.providers || []).find((item) => item.name === seller);
  return safeHttpsUrl(provider?.url);
}

async function runAllInCheck(event, qty = allInState.qty) {
  allInState.event = event;
  allInState.qty = Math.min(6, Math.max(1, Number(qty) || 2));
  allInState.loading = true;
  allInState.error = '';
  allInState.result = null;
  setView('allin');
  document.querySelector('#experience').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const response = await fetch('/api/allin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, qty: allInState.qty }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Price check returned HTTP ${response.status}`);
    allInState.result = result;
    allInState.tab = result.ai?.status === 'ok' ? 'ai' : 'rules';
    const best = result.ai?.status === 'ok' ? result.ai.rows.find((row) => row.status === 'ranked') : null;
    if (best && plans[event.id]) {
      plans[event.id].allInPerTicket = best.allIn;
      savePlans();
    }
  } catch (error) {
    allInState.error = error.message;
  } finally {
    allInState.loading = false;
    if (activeView === 'allin') renderAllIn();
  }
}

function allInRow(row, event) {
  const reading = row.reading || {};
  const url = sellerUrl(event, row.seller);
  const statusLabel = row.status === 'ranked' ? 'Comparable' : row.status === 'check' ? 'Needs checking' : 'Left out';
  const reported = loadReports().some((report) => report.key === reportKey(event, row.id) && report.status === 'open');
  return `<article class="allin-row allin-${escapeHtml(row.status)}">
    <div class="allin-row-main">
      <div><b>${escapeHtml(row.seller)}</b><span class="allin-status">${escapeHtml(statusLabel)}</span></div>
      <p class="allin-text">“${escapeHtml(row.text)}”</p>
      ${reading.reason ? `<p class="allin-reason">${escapeHtml(reading.source === 'ai' ? 'AI reading' : 'Rule')}: ${escapeHtml(reading.reason)}${reading.confidence && reading.confidence !== 'n/a' ? ` · confidence ${escapeHtml(reading.confidence)}` : ''}</p>` : ''}
      ${row.flags.length ? `<p class="allin-flags">${row.flags.map((flag) => `<span>${escapeHtml(flag)}</span>`).join('')}</p>` : ''}
    </div>
    <div class="allin-numbers">
      <small>Ticket ${money.format(row.price)}${row.feesAdded != null ? ` + fees ${money.format(row.feesAdded)}` : ''}</small>
      <strong>${row.allIn == null ? '—' : money.format(row.allIn)}</strong>
      <small>${row.allIn == null ? 'all-in unknown' : `all-in per ticket · ${money.format(row.orderTotal)} for ${allInState.qty}`}</small>
      <div class="allin-actions">
        ${url && row.status !== 'excluded' ? `<a class="small-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open seller ↗</a>` : ''}
        <button class="quiet-button" type="button" data-action="report-price" data-listing-id="${escapeHtml(row.id)}" ${reported ? 'disabled' : ''}>${reported ? 'Reported ✓' : 'Report wrong price'}</button>
      </div>
    </div>
  </article>`;
}

function reviewQueueMarkup(event) {
  const open = loadReports().filter((report) => report.status === 'open');
  const resolved = loadReports().filter((report) => report.status === 'resolved').slice(-5).reverse();
  const reviewer = localStorage.getItem(reviewerKey) || '';
  return `<section class="review-queue">
    <div class="trip-section-heading"><div><p class="workspace-kicker">HUMAN REVIEW</p><h4>Review queue <span class="pill">${open.length}</span></h4></div></div>
    <p class="small-muted">Reported prices are hidden behind a person's decision. The AI never changes a reviewed listing.</p>
    <label class="group-name-field">Reviewer name<input id="reviewer-name" maxlength="40" value="${escapeHtml(reviewer)}" placeholder="e.g. F.E." /></label>
    ${open.length ? open.map((report) => `<article class="review-item">
      <div><b>${escapeHtml(report.seller)} · ${escapeHtml(report.artist)}</b><small>${escapeHtml(formatDate(report.date))} · reported ${escapeHtml(new Date(report.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</small><p>“${escapeHtml(report.text)}”</p>${report.note ? `<p class="allin-reason">Reporter: ${escapeHtml(report.note)}</p>` : ''}</div>
      <div class="review-buttons">
        <button class="danger-button" type="button" data-action="review" data-report-id="${escapeHtml(report.id)}" data-decision="not-ticket">Not a ticket</button>
        <button class="quiet-button" type="button" data-action="review" data-report-id="${escapeHtml(report.id)}" data-decision="fees-unclear">Fees unclear</button>
        <button class="quiet-button" type="button" data-action="review" data-report-id="${escapeHtml(report.id)}" data-decision="correct">Price is correct</button>
      </div>
    </article>`).join('') : '<p class="small-muted">Nothing waiting for review.</p>'}
    ${resolved.length ? `<div class="review-history"><b>Recent decisions</b>${resolved.map((report) => `<small>${escapeHtml(report.seller)} · ${escapeHtml(report.artist)} — ${escapeHtml({ 'not-ticket': 'not a ticket', 'fees-unclear': 'fees unclear', correct: 'price correct' }[report.decision] || report.decision)} (${escapeHtml(report.reviewer)})</small>`).join('')}</div>` : ''}
  </section>`;
}

function renderAllIn() {
  viewKicker.textContent = 'AI-ASSISTED PRICE CHECK';
  viewTitle.textContent = 'All-in price check';
  const event = allInState.event;
  if (!event) {
    content.innerHTML = `<div class="empty-state"><strong>Pick a concert to check</strong><p>Choose <b>Check all-in price</b> on any show to see what you'd really pay once fees are added.</p><button class="small-button" type="button" data-view="concerts">Find shows</button></div>${teamMode ? reviewQueueMarkup({}) : ''}`;
    return;
  }
  const header = `<div class="selected-show allin-header">
    <div><span class="concert-tag">CHECKING</span><h4>${escapeHtml(event.artist)}</h4><p>${escapeHtml(event.venue)} · ${escapeHtml(formatDate(event.date))}</p></div>
    <label>Tickets<select id="allin-qty">${[1, 2, 3, 4, 5, 6].map((count) => `<option value="${count}" ${count === allInState.qty ? 'selected' : ''}>${count}</option>`).join('')}</select></label>
  </div>`;
  if (allInState.loading) {
    content.innerHTML = `${header}<div class="loading-state"><span class="loading-dot"></span> Reading each seller's fees…</div>`;
    return;
  }
  if (allInState.error) {
    content.innerHTML = `${header}<div class="empty-state"><strong>Could not check prices</strong><p>${escapeHtml(allInState.error)}</p><button class="small-button" type="button" data-action="allin" data-id="${escapeHtml(event.id)}">Try again</button></div>`;
    return;
  }
  const result = allInState.result;
  const aiOk = result.ai?.status === 'ok';
  const tab = aiOk ? allInState.tab : 'rules';
  const statusOrder = { ranked: 0, check: 1, excluded: 2 };
  const rows = applyReviews(tab === 'ai' ? result.ai.rows : result.rules, event)
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || (a.allIn ?? Infinity) - (b.allIn ?? Infinity));
  const best = rows.find((row) => row.status === 'ranked');
  const meta = result.ai?.meta;
  content.innerHTML = `<section class="allin-view">
    ${header}
    <p class="source-sample"><b>Simulated listings</b> Seller fee text is example data built from this show's starting prices; no ticket is reserved or bought.</p>
    ${aiOk ? '' : `<p class="allin-banner">${escapeHtml(result.ai?.message || 'Showing the rules-only estimate.')} Rules can misread fees, so check anything marked below.</p>`}
    ${teamMode ? `<div class="allin-tabs" role="group" aria-label="Which result to show">
      <button type="button" data-action="allin-tab" data-tab="ai" class="${tab === 'ai' ? 'is-active' : ''}" ${aiOk ? '' : 'disabled'}>AI reading</button>
      <button type="button" data-action="allin-tab" data-tab="rules" class="${tab === 'rules' ? 'is-active' : ''}">Rules baseline</button>
    </div>` : ''}
    <div class="trip-budget allin-best">
      <span>${tab === 'ai' ? 'Lowest verified all-in price' : 'Lowest price by simple rules'} (demo data)</span>
      <strong>${best ? money.format(best.allIn) : 'None verified'}</strong>
      <small>${best ? `${escapeHtml(best.seller)} · ${money.format(best.orderTotal)} for ${allInState.qty} tickets, fees included` : 'Open a seller to check the final total.'}${tab === 'ai' && aiOk && meta ? ` · ${escapeHtml(meta.model)}, ${meta.cached ? 'cached' : `${(meta.latencyMs / 1000).toFixed(1)}s`}, ~$${Number(meta.costUsd).toFixed(4)}` : ''}</small>
    </div>
    <div class="allin-list">${rows.map((row) => allInRow(row, event)).join('')}</div>
    <p class="price-disclaimer">Snappy never buys tickets or tells you when to buy. The AI only reads fee text; plain code does the maths, and anything it can't verify is marked “Needs checking”. The seller's checkout is final.</p>
    ${teamMode ? reviewQueueMarkup(event) : ''}
  </section>`;
}

function reportPrice(listingId) {
  const event = allInState.event;
  const result = allInState.result;
  if (!event || !result) return;
  const row = [...(result.ai?.rows || []), ...result.rules].find((item) => item.id === listingId);
  if (!row) return;
  const note = window.prompt(`What looks wrong with ${row.seller}'s price? (optional)`, '');
  if (note === null) return;
  const reports = loadReports();
  reports.push({
    id: crypto.randomUUID(), key: reportKey(event, row.id), status: 'open', at: new Date().toISOString(),
    artist: event.artist, date: event.date, seller: row.seller, text: row.text, note: note.trim().slice(0, 300),
  });
  saveReports(reports);
  showToast('Thanks. A person on our team will check this price.');
  renderAllIn();
}

function reviewReport(reportId, decision) {
  const reviewer = String(document.querySelector('#reviewer-name')?.value || '').trim().slice(0, 40);
  if (!reviewer) {
    showToast('Add the reviewer name first.', true);
    document.querySelector('#reviewer-name')?.focus();
    return;
  }
  localStorage.setItem(reviewerKey, reviewer);
  const reports = loadReports();
  const report = reports.find((item) => item.id === reportId);
  if (!report) return;
  Object.assign(report, { status: 'resolved', decision, reviewer, reviewedAt: new Date().toISOString() });
  saveReports(reports);
  showToast(`Review saved by ${reviewer}.`);
  renderAllIn();
}

function resetDemo() {
  if (!window.confirm('Reset the demo? This clears saved shows, trip plans, groups, chats and price reports in this browser.')) return;
  try {
    Object.keys(localStorage).filter((key) => key.startsWith('snappy-')).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage may be unavailable; reloading still resets in-memory state.
  }
  const url = new URL(location.href);
  url.search = '';
  url.hash = 'experience';
  location.replace(url);
  setTimeout(() => location.reload(), 50);
}

// ---------- Review & confirm plan ----------
function planTimeline(plan) {
  const event = plan.event;
  const showTime = (event.time || '').slice(0, 5);
  const items = plan.stops.map((stop, index) => ({ kind: 'stop', stop, index, time: stop.time || '' }));
  items.push({ kind: 'show', time: showTime });
  const timed = items.filter((item) => item.time).sort((a, b) => a.time.localeCompare(b.time));
  const untimed = items.filter((item) => !item.time);
  return { timed, untimed };
}

function formatClock(time) {
  if (!time) return 'Time not set';
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date(2000, 0, 1, hours, minutes);
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function walkLabel(meters) {
  if (!Number.isFinite(meters)) return '';
  const minutes = Math.max(1, Math.round(meters / 80));
  return `${formatDistance(meters)} from the venue · about ${minutes} min walk${minutes > 25 ? ' (consider a ride)' : ''}`;
}

function planCosts(plan) {
  const event = plan.event;
  const tickets = Math.max(1, Number(plan.tickets) || 1);
  const checked = allInState.result && allInState.event?.id === event.id
    ? (allInState.result.ai?.status === 'ok' ? allInState.result.ai.rows : null)
    : null;
  const bestAllIn = checked?.find((row) => row.status === 'ranked')?.allIn ?? plan.allInPerTicket ?? null;
  const perTicket = bestAllIn ?? event.averagePrice ?? event.startingPrice ?? null;
  const ticketTotal = perTicket == null ? null : perTicket * tickets;
  const stopsTotal = plan.stops.reduce((sum, stop) => sum + (Number(stop.cost) || 0), 0);
  return { tickets, perTicket, ticketTotal, stopsTotal, total: ticketTotal == null ? null : ticketTotal + stopsTotal, allIn: bestAllIn != null };
}

function planAsText(plan) {
  const event = plan.event;
  const { timed, untimed } = planTimeline(plan);
  const costs = planCosts(plan);
  const line = (item) => item.kind === 'show'
    ? `${formatClock(item.time)} — ${event.artist} at ${event.venue} (the show)`
    : `${formatClock(item.time)} — ${item.stop.name}${item.stop.address ? `, ${item.stop.address}` : ''}${item.stop.cost ? ` (~${money.format(item.stop.cost)})` : ''}`;
  return [
    `My night: ${event.artist} · ${formatDate(event.date)}`,
    ...timed.map(line),
    ...untimed.map(line),
    costs.total == null ? 'Estimated total: ticket price unavailable' : `Estimated total for ${costs.tickets}: ${money.format(costs.total)} (${money.format(costs.ticketTotal)} tickets + ${money.format(costs.stopsTotal)} stops)`,
    'Planned with Snappy (estimates only; confirm with each venue).',
  ].join('\n');
}

function renderPlanReview() {
  viewKicker.textContent = 'REVIEW YOUR NIGHT';
  viewTitle.textContent = 'Review & confirm plan';
  const plan = currentPlan();
  if (!plan) {
    content.innerHTML = '<div class="empty-state"><strong>No plan yet</strong><p>Pick a show and press <b>Plan this night</b> first.</p><button class="small-button" type="button" data-view="concerts">Find shows</button></div>';
    return;
  }
  const event = plan.event;
  const { timed, untimed } = planTimeline(plan);
  const costs = planCosts(plan);
  const warnings = [];
  if (!plan.stops.length) warnings.push('No stops yet. You can confirm just the show, or go back and add food, a hotel or an activity.');
  if (plan.stops.some((stop) => !stop.time)) warnings.push('Some stops have no time. Set a time so your night is in order.');
  if (plan.stops.some((stop) => Number(stop.distanceMeters) > 2000)) warnings.push('One stop is more than a 25-minute walk from the venue. Plan a ride.');
  const showTime = (event.time || '').slice(0, 5);
  if (showTime && plan.stops.some((stop) => stop.time && stop.time < showTime && stop.time > '' && (Number(showTime.slice(0, 2)) * 60 + Number(showTime.slice(3))) - (Number(stop.time.slice(0, 2)) * 60 + Number(stop.time.slice(3))) < 45)) {
    warnings.push('A stop is less than 45 minutes before the show starts. Leave time to get in.');
  }
  const item = (entry) => entry.kind === 'show'
    ? `<li class="timeline-item is-show"><time>${escapeHtml(formatClock(entry.time))}</time><div><span class="concert-tag">THE SHOW</span><b>${escapeHtml(event.artist)}</b><small>${escapeHtml(event.venue)} · ${escapeHtml(event.city || '')}</small><small>${costs.perTicket == null ? 'Ticket price unavailable' : `${money.format(costs.perTicket)} per ticket ${costs.allIn ? 'all-in (AI price check)' : 'starting price, before fees'} × ${costs.tickets}`}</small></div></li>`
    : (() => {
      const stop = entry.stop;
      const url = safeHttpsUrl(stop.url);
      return `<li class="timeline-item"><time>${escapeHtml(formatClock(entry.time))}</time><div><span class="concert-tag">${escapeHtml(stop.category || 'stop')}</span><b>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(stop.name)} ↗</a>` : escapeHtml(stop.name)}</b><small>${escapeHtml(stop.address || 'Address not listed')}</small>${stop.distanceMeters != null ? `<small>${escapeHtml(walkLabel(Number(stop.distanceMeters)))}</small>` : ''}<small>${Number(stop.cost) ? `Budget ${money.format(Number(stop.cost))}` : 'No budget set'}</small></div></li>`;
    })();
  const route = [...timed, ...untimed].filter((entry) => entry.kind === 'stop').map((entry) => `${entry.stop.latitude},${entry.stop.longitude}`);
  const venuePoint = event.latitude != null ? `${event.latitude},${event.longitude}` : encodeURIComponent(`${event.venue} ${event.city || ''}`);
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${venuePoint}${route.length ? `&waypoints=${encodeURIComponent(route.join('|'))}` : ''}&travelmode=walking`;
  content.innerHTML = `<section class="plan-review">
    <div class="review-status ${plan.confirmedAt ? 'is-confirmed' : ''}">
      <div><b>${plan.confirmedAt ? 'Confirmed ✓' : 'Draft: check everything, then confirm'}</b><small>${plan.confirmedAt ? `Confirmed ${escapeHtml(new Date(plan.confirmedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}. Editing a stop unconfirms it.` : 'Nothing is booked or bought. Confirming saves this plan on this device.'}</small></div>
      <span class="review-date">${escapeHtml(formatDate(event.date))}</span>
    </div>
    ${warnings.length ? `<ul class="review-warnings">${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>` : ''}
    <ol class="plan-timeline">${timed.map(item).join('')}${untimed.length ? `<li class="timeline-divider">No time set</li>${untimed.map(item).join('')}` : ''}</ol>
    <div class="trip-budget review-total">
      <span>Estimated total for ${costs.tickets} ${costs.tickets === 1 ? 'person' : 'people'}</span>
      <strong>${costs.total == null ? 'Ticket price unavailable' : money.format(costs.total)}</strong>
      <small>${costs.ticketTotal == null ? 'Tickets not included' : `${money.format(costs.ticketTotal)} tickets${costs.allIn ? ' (all-in)' : ' (before fees)'}`} + ${money.format(costs.stopsTotal)} stops · estimates only${costs.allIn ? '' : ' · run the AI price check for the all-in ticket price'}</small>
    </div>
    <div class="review-actions">
      ${plan.confirmedAt
        ? '<button class="outline-button" type="button" data-action="unconfirm-plan">Edit plan</button>'
        : '<button class="outline-button" type="button" data-view="planner">← Back to edit</button><button class="button" type="button" data-action="confirm-plan">Confirm plan <span>✓</span></button>'}
      <a class="outline-button" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Walking route in Maps ↗</a>
      <button class="outline-button" type="button" data-action="copy-plan">Copy plan</button>
      ${costs.allIn ? '' : `<button class="outline-button" type="button" data-action="allin" data-id="${escapeHtml(event.id)}">✦ Check all-in ticket price</button>`}
    </div>
    ${plan.confirmedAt ? (groups.length
      ? `<div class="plan-share-row"><label>Share with group<select id="plan-share-group">${groups.map((group) => `<option value="${escapeHtml(group.id)}" ${group.id === activeGroupId ? 'selected' : ''}>${escapeHtml(group.name)}</option>`).join('')}</select></label><button class="small-button" type="button" data-action="share-plan">Share this plan ↗</button></div>`
      : '<button class="outline-button" type="button" data-view="groups">Create a friend group to share this plan ↗</button>') : ''}
  </section>`;
}

function setView(view) {
  activeView = ['itinerary', 'planner', 'groups', 'allin', 'review'].includes(view) ? view : 'concerts';
  if (activeView !== 'groups') stopGroupPolling();
  // Search filters and price notes only apply to the concert list.
  const showingConcerts = activeView === 'concerts';
  filters.hidden = !showingConcerts;
  sourceStatus.hidden = !showingConcerts;
  document.querySelector('.workspace-main > .price-disclaimer')?.toggleAttribute('hidden', !showingConcerts);
  document.querySelectorAll('.workspace-tab').forEach((tab) => {
    const active = tab.dataset.view === activeView;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-current', active ? 'page' : 'false');
  });
  if (activeView === 'itinerary') renderItinerary();
  else if (activeView === 'planner') {
    renderPlanner();
    const plan = currentPlan();
    if (plan && plan.event.latitude != null && plan.event.longitude != null && !placesLoading) findPlaces(selectedPlaceType);
  }
  else if (activeView === 'allin') renderAllIn();
  else if (activeView === 'review') renderPlanReview();
  else if (activeView === 'groups') {
    renderGroups();
    loadGroups().catch(showConfigGuidance);
    startGroupPolling();
  } else {
    stopGroupPolling();
    renderConcerts();
  }
}

async function loadEvents(manualRefresh = false) {
  if (refreshing) return;
  refreshing = true;
  refreshButton.disabled = true;
  refreshButton.textContent = 'Refreshing…';
  content.innerHTML = '<div class="loading-state"><span class="loading-dot"></span> Loading upcoming Washington, DC concerts…</div>';
  try {
    const response = await fetch('/api/events', { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Event service returned HTTP ${response.status}`);
    concerts = Array.isArray(result.events) ? result.events : [];
    providers = Array.isArray(result.providers) ? result.providers : [];
    sampleMode = result.sample === true;
    verifiedList = result.verifiedList || null;
    const statusPill = document.querySelector('#account-status');
    if (statusPill) statusPill.innerHTML = verifiedList
      ? `<span></span> Real DC shows <small>Checked ${escapeHtml(formatDate(verifiedList.checkedOn))}</small>`
      : sampleMode
      ? '<span></span> Demo lineup <small>Example dates and prices</small>'
      : '<span></span> Live ticket feeds <small>Seller prices can change</small>';
    renderSourceStatus();
    if (activeView === 'concerts') renderConcerts();
    if (manualRefresh) showToast(`Updated ${concerts.length} Washington, DC ${concerts.length === 1 ? 'show' : 'shows'}.`);
    prefetchRealPrices();
  } catch (error) {
    providers = providers.length ? providers : [
      { name: 'Ticket data service', state: 'unavailable', message: error.message, eventCount: 0 },
    ];
    renderSourceStatus();
    if (activeView === 'concerts') {
      content.innerHTML = `<div class="empty-state"><strong>Could not load live events</strong><p>${escapeHtml(error.message)}. Please try again in a moment.</p><button class="small-button" type="button" data-action="refresh">Try again</button></div>`;
    }
    showToast(`Could not refresh events: ${error.message}`, true);
  } finally {
    refreshing = false;
    refreshButton.disabled = false;
    refreshButton.textContent = 'Refresh events';
  }
}

document.addEventListener('click', (event) => {
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) {
    if (viewButton.tagName === 'A') event.preventDefault();
    setView(viewButton.dataset.view);
    document.querySelector('#experience').scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.querySelector('#mobile-menu').hidden = true;
    document.querySelector('#mobile-menu-toggle').setAttribute('aria-expanded', 'false');
    return;
  }

  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'refresh') {
    loadEvents();
    return;
  }
  if (button.dataset.action === 'places') {
    findPlaces(button.dataset.type);
    return;
  }
  if (button.dataset.action === 'find-places') {
    findPlaces(button.dataset.type);
    return;
  }
  if (button.dataset.action === 'select-group') {
    activeGroupId = button.dataset.groupId;
    groupMessages = [];
    loadGroups({ preferredId: activeGroupId }).catch(showConfigGuidance);
    startGroupPolling();
    return;
  }
  if (button.dataset.action === 'copy-invite') {
    copyInvite(button.dataset.code);
    return;
  }
  if (button.dataset.action === 'share-plan') {
    activeGroupId = document.querySelector('#plan-share-group')?.value || activeGroupId;
    if (!activeGroup()) return showToast('Select or create a group before sharing.', true);
    const plan = currentPlan();
    if (!plan) return;
    const providerUrl = (plan.event.providers || []).map((provider) => safeHttpsUrl(provider.url)).find(Boolean) || '';
    sendGroupMessage({
      body: `Here's our plan for ${plan.event.artist}.`,
      sharedEvent: {
        artist: plan.event.artist,
        date: plan.event.date,
        venue: plan.event.venue,
        averagePrice: plan.event.averagePrice ?? null,
        startingPrice: plan.event.startingPrice ?? null,
        url: providerUrl,
        stops: plan.stops.map(({ name, address, time }) => ({ name, address, time })),
      },
    }).then(() => {
      showToast('Your itinerary was shared with the group.');
      setView('groups');
    }).catch(showConfigGuidance);
    return;
  }
  if (button.dataset.action === 'share-event') {
    const eventId = document.querySelector('#group-share-event')?.value;
    const shared = [...itinerary, ...concerts].find((item) => item.id === eventId);
    if (!shared) {
      showToast('Choose a concert to share first.', true);
      return;
    }
    const providerUrl = (shared.providers || []).map((provider) => safeHttpsUrl(provider.url)).find(Boolean) || '';
    sendGroupMessage({
      body: `What do you think about ${shared.artist}?`,
      sharedEvent: {
        artist: shared.artist,
        date: shared.date,
        venue: shared.venue,
        averagePrice: shared.averagePrice ?? null,
        startingPrice: shared.startingPrice ?? null,
        url: providerUrl,
      },
    }).then(() => showToast('Concert shared with the group.')).catch(showConfigGuidance);
    return;
  }
  if (button.dataset.action === 'add-stop') {
    const place = nearbyPlaces.find((item) => item.id === button.dataset.placeId);
    const plan = currentPlan();
    if (!place || !plan) return;
    plan.stops.push({ ...place, time: '', cost: 0 });
    plan.confirmedAt = null;
    if (savePlans()) {
      showToast(`${place.name} added to your plan.`);
      renderPlanner();
    }
    return;
  }
  if (button.dataset.action === 'remove-stop' || button.dataset.action === 'move-stop') {
    const plan = currentPlan();
    if (!plan) return;
    plan.confirmedAt = null;
    const index = plan.stops.findIndex((stop) => stop.id === button.dataset.stopId);
    if (index < 0) return;
    if (button.dataset.action === 'remove-stop') plan.stops.splice(index, 1);
    else {
      const newIndex = index + Number(button.dataset.direction);
      if (newIndex < 0 || newIndex >= plan.stops.length) return;
      [plan.stops[index], plan.stops[newIndex]] = [plan.stops[newIndex], plan.stops[index]];
    }
    if (savePlans()) renderPlanner();
    return;
  }
  const id = button.dataset.id;
  // Saved shows may no longer be in the latest feed, so fall back to the saved copy.
  const concert = concerts.find((item) => item.id === id) || itinerary.find((item) => item.id === id);
  if (button.dataset.action === 'plan' && concert) {
    ensurePlan(concert);
    setView('planner');
    return;
  }
  if (button.dataset.action === 'allin' && concert) {
    runAllInCheck(concert);
    return;
  }
  if (button.dataset.action === 'allin-tab') {
    allInState.tab = button.dataset.tab === 'rules' ? 'rules' : 'ai';
    renderAllIn();
    return;
  }
  if (button.dataset.action === 'report-price') {
    reportPrice(button.dataset.listingId);
    return;
  }
  if (button.dataset.action === 'review') {
    reviewReport(button.dataset.reportId, button.dataset.decision);
    return;
  }
  if (button.dataset.action === 'arrival-try') {
    const show = concerts.find((item) => item.artist === 'Hozier') || concerts[0];
    if (show) runAllInCheck(show);
    document.querySelector('.arrival-banner')?.remove();
    return;
  }
  if (button.dataset.action === 'hero-ai') {
    const show = concerts.find((item) => item.artist === 'Hozier') || concerts[0];
    if (show) runAllInCheck(show);
    else showToast('Concerts are still loading. Try again in a second.', true);
    return;
  }
  if (button.dataset.action === 'review-plan') {
    setView('review');
    document.querySelector('#experience').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (button.dataset.action === 'confirm-plan' || button.dataset.action === 'unconfirm-plan') {
    const plan = currentPlan();
    if (!plan) return;
    plan.confirmedAt = button.dataset.action === 'confirm-plan' ? new Date().toISOString() : null;
    if (savePlans()) {
      showToast(plan.confirmedAt ? 'Plan confirmed. Share it with your group or copy it.' : 'Plan unlocked for editing.');
      renderPlanReview();
    }
    return;
  }
  if (button.dataset.action === 'copy-plan') {
    const plan = currentPlan();
    if (!plan) return;
    const text = planAsText(plan);
    navigator.clipboard.writeText(text).then(() => showToast('Plan copied. Paste it anywhere.')).catch(() => window.prompt('Copy your plan:', text));
    return;
  }
  if (button.dataset.action === 'close-demo') {
    document.querySelector('.demo-caption')?.remove();
    return;
  }
  if (button.dataset.action === 'reset-demo') {
    resetDemo();
    return;
  }
  if (button.dataset.action === 'share' && concert) {
    selectedEventId = concert.id;
    setView('groups');
    return;
  }
  if (button.dataset.action === 'add' && concert && !itinerary.some((item) => item.id === concert.id)) {
    itinerary.push(concert);
    if (saveItinerary()) {
      showToast(`${concert.artist} saved to your shows.`);
      setView(activeView);
    }
  }
  if (button.dataset.action === 'remove') {
    itinerary = itinerary.filter((item) => item.id !== id);
    if (!itinerary.some((event) => event.id === selectedEventId)) selectedEventId = itinerary[0]?.id || null;
    if (saveItinerary()) setView('itinerary');
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.id === 'create-group-form') {
    event.preventDefault();
    createGroup(form).catch(showConfigGuidance);
  }
  if (form.id === 'join-group-form') {
    event.preventDefault();
    joinGroup(form).catch(showConfigGuidance);
  }
  if (form.id === 'group-message-form') {
    event.preventDefault();
    const input = form.elements.message;
    const message = input.value;
    input.value = '';
    sendGroupMessage({ body: message }).catch((error) => {
      input.value = message;
      showConfigGuidance(error);
    });
  }
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'allin-qty' && allInState.event) {
    runAllInCheck(allInState.event, Number(event.target.value));
    return;
  }
  if (event.target.id === 'plan-share-group') {
    activeGroupId = event.target.value;
    return;
  }
  if (event.target.id === 'trip-ticket-count') {
    const plan = currentPlan();
    if (!plan) return;
    plan.tickets = Math.max(1, Math.min(12, Number(event.target.value) || 1));
    plan.confirmedAt = null;
    savePlans();
    renderPlanner();
    return;
  }
  const stopField = event.target.closest('[data-stop-field]');
  if (stopField) {
    const plan = currentPlan();
    const stop = plan?.stops.find((item) => item.id === stopField.dataset.stopId);
    if (!stop) return;
    plan.confirmedAt = null;
    stop[stopField.dataset.stopField] = stopField.dataset.stopField === 'cost'
      ? Math.max(0, Number(stopField.value) || 0)
      : stopField.value;
    savePlans();
    renderPlanner();
  }
});

document.querySelector('#mobile-menu-toggle').addEventListener('click', (event) => {
  const menu = document.querySelector('#mobile-menu');
  const open = event.currentTarget.getAttribute('aria-expanded') !== 'true';
  menu.hidden = !open;
  event.currentTarget.setAttribute('aria-expanded', String(open));
});

filters.addEventListener('input', () => {
  if (activeView === 'concerts') renderConcerts();
});
filters.addEventListener('change', () => {
  if (activeView === 'concerts') renderConcerts();
});
refreshButton.addEventListener('click', () => loadEvents(true));

planCount.textContent = String(itinerary.length);
groupCount.textContent = '0';

// Self-running demo: open /?demo=1 to watch the whole workflow play out with captions.
async function runAutoDemo() {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const caption = document.createElement('div');
  caption.className = 'demo-caption';
  document.body.append(caption);
  const say = async (step, text, ms = 4500) => {
    caption.innerHTML = `<b>Demo · step ${step} of 7</b><span>${text}</span>`;
    await wait(ms);
  };
  const scrollTo = (selector, offset = 90) => {
    const element = document.querySelector(selector);
    if (element) window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
  };
  const until = async (check, timeout = 45000) => {
    const started = Date.now();
    while (!check() && Date.now() - started < timeout) await wait(300);
  };
  try {
    Object.keys(localStorage).filter((key) => key.startsWith('snappy-')).forEach((key) => localStorage.removeItem(key));
  } catch {
    // storage unavailable; demo still runs
  }
  itinerary = [];
  plans = {};
  planCount.textContent = '0';
  await until(() => concerts.length > 0);
  setView('concerts');
  scrollTo('#experience', 20);
  await say(1, 'Snappy lists DC concerts. The shows and dates are real, checked against the venue calendars. The seller listings and prices in the next step are simulated.', 6000);
  const show = concerts.find((item) => item.artist === 'Hozier') || concerts[0];
  await say(2, `Pressing <strong>Check all-in price</strong> on ${escapeHtml(show.artist)}. Claude reads each seller's fee text; plain code does the maths.`, 3500);
  runAllInCheck(show);
  await until(() => !allInState.loading);
  await wait(400);
  scrollTo('.allin-tabs');
  await say(2, 'AI result: the all-in price per ticket with every fee (simulated listings), cheapest verified option at the top, and the fee text each number came from.', 7000);
  scrollTo('.allin-check, .allin-excluded');
  await say(3, 'What the AI refuses to guess: fees "calculated at checkout" are marked <strong>Needs checking</strong>, and a parking pass is <strong>Left out</strong>.', 7000);
  allInState.tab = 'rules';
  renderAllIn();
  scrollTo('.allin-tabs');
  await say(4, 'The simple-rules baseline gets it wrong: it ranks the <strong>parking pass as the cheapest ticket</strong> and misreads the 18% fee. This is the harmful error the AI prevents.', 8000);
  const parking = (allInState.result.rules || []).find((row) => row.seller === 'Resale seller D');
  if (parking) {
    const reports = loadReports();
    reports.push({ id: crypto.randomUUID(), key: reportKey(show, parking.id), status: 'open', at: new Date().toISOString(), artist: show.artist, date: show.date, seller: parking.seller, text: parking.text, note: 'This is a parking pass, not a ticket' });
    saveReports(reports);
    renderAllIn();
  }
  scrollTo('.review-queue');
  await say(5, 'A fan reports the wrong price. It goes to the <strong>review queue</strong>, where a named person decides, not the AI.', 6000);
  const report = loadReports().find((item) => item.status === 'open');
  if (report) {
    localStorage.setItem(reviewerKey, 'Demo reviewer');
    Object.assign(report, { status: 'resolved', decision: 'not-ticket', reviewer: 'Demo reviewer', reviewedAt: new Date().toISOString() });
    saveReports(loadReports().map((item) => (item.id === report.id ? report : item)));
    renderAllIn();
  }
  scrollTo('.allin-tabs');
  await say(5, 'The reviewer marked it <strong>Not a ticket</strong>, so even the rules list now drops it. Snappy never buys tickets or says when to buy.', 6500);
  ensurePlan(show);
  setView('planner');
  scrollTo('#experience', 20);
  await say(6, `Next, <strong>Plan this night</strong>: Snappy looks up food, hotels and activities near ${escapeHtml(show.venue)} from OpenStreetMap.`, 2500);
  await findPlaces('food');
  if (nearbyPlaces[0]) {
    const plan = currentPlan();
    plan.stops.push({ ...nearbyPlaces[0], time: '18:00', cost: 40 });
    savePlans();
    renderPlanner();
  }
  scrollTo('.trip-budget');
  await say(6, 'A dinner stop is added at 6 PM with a $40 budget, and the trip total updates.', 6500);
  setView('groups');
  await wait(300);
  const nameInput = document.querySelector('#group-display-name');
  const form = document.querySelector('#create-group-form');
  if (nameInput && form) {
    nameInput.value = 'F.E.';
    form.elements.groupName.value = `${show.artist} night`;
    form.elements.eventId.value = show.id;
    await createGroup(form);
    await sendGroupMessage({ body: 'Who is in?' });
  }
  scrollTo('.group-chat-panel', 20);
  await say(7, 'Finally, share the show with friends: a group chat with the show card and a private invite link.', 7000);
  caption.innerHTML = '<b>Demo complete</b><span>Working: AI fee reading, rules baseline, human review, trip planning, sharing. Simulated: seller listings and their prices.</span><button class="small-button" type="button" data-action="close-demo">Close</button>';
  const url = new URL(location.href);
  url.searchParams.delete('demo');
  history.replaceState(null, '', url);
}

if (new URLSearchParams(location.search).get('demo') === '1') {
  setTimeout(() => runAutoDemo().catch((error) => showToast(`Demo stopped: ${error.message}`, true)), 600);
}

// Conversion artifact: visitors arriving from the (proposed) Instagram post land on a
// focused prompt to try the all-in price check. Nothing is tracked or sent anywhere.
(() => {
  const ref = new URLSearchParams(location.search).get('ref');
  if (ref !== 'ig') return;
  const banner = document.createElement('div');
  banner.className = 'arrival-banner';
  banner.innerHTML = '<div><b>Saw the $89 → $102 post?</b><span>Pick any DC show below and press <strong>Check all-in price</strong> to see what you would really pay, fees included. Free, no account.</span></div><button class="small-button" type="button" data-action="arrival-try">Try it on Hozier</button>';
  document.querySelector('.experience-heading')?.after(banner);
  setTimeout(() => document.querySelector('#experience')?.scrollIntoView({ block: 'start' }), 300);
})();
renderConcerts();
loadEvents();
(async () => {
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (!response.ok) throw new Error(`App configuration returned HTTP ${response.status}`);
    supabaseConfig = await response.json();
    if (supabaseReady()) await ensureAnonymousSession();
    await loadGroups();
    const invite = new URLSearchParams(location.search).get('join');
    if (invite) setView('groups');
  } catch (error) {
    groupMessageError = error.message;
    console.error('Could not initialize shared group chat:', error);
  }
})();

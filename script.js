const concerts = [
  { id: 'anthem', name: 'The Midnight Signals', venue: 'The Anthem', city: 'Washington, DC', date: '2026-11-14', time: '8:00 PM', genre: 'Indie rock', price: 68, opener: 'Paper Satellites', address: '901 Wharf St SW, Washington, DC', parking: 'Wharf Garage · reserve from $24', transit: 'Waterfront Metro · 8 min walk', hotel: 'The Line DC · 0.6 mi', food: 'District Doughnut and Union Stage bar', capacity: '2,400 fans' },
  { id: 'brooklyn', name: 'Neon Orchard', venue: 'Brooklyn Steel', city: 'Brooklyn, NY', date: '2026-11-21', time: '7:30 PM', genre: 'Electronic', price: 54, opener: 'DJ Marisol', address: '319 Frost St, Brooklyn, NY', parking: 'Street parking · limited after 6 PM', transit: 'L train to Graham Ave · 7 min walk', hotel: 'Wythe Hotel · 1.2 mi', food: 'Venue food hall · doors open at 6:30', capacity: '1,800 fans' },
  { id: 'chicago', name: 'Soft Focus', venue: 'Thalia Hall', city: 'Chicago, IL', date: '2026-12-03', time: '8:30 PM', genre: 'Alternative', price: 42, opener: 'Luna Park', address: '1807 S Allport St, Chicago, IL', parking: 'Pilsen lots from $12', transit: 'Pink Line to 18th · 6 min walk', hotel: 'The Hoxton Chicago · 1.8 mi', food: 'Dusek’s dining room · book ahead', capacity: '800 fans' },
  { id: 'austin', name: 'Velvet Comet', venue: 'ACL Live at Moody Theater', city: 'Austin, TX', date: '2026-12-12', time: '7:00 PM', genre: 'Pop', price: 76, opener: 'August Bloom', address: '310 W Willie Nelson Blvd, Austin, TX', parking: 'City Hall garage · prepay recommended', transit: 'CapMetro routes 2 and 4', hotel: 'The Line Austin · 0.2 mi', food: 'Fareground food hall across the street', capacity: '2,750 fans' }
];

const updatesSeed = [
  { id: 'update-1', title: 'Doors moved to 6:30 PM', body: 'The Anthem has moved doors 30 minutes earlier for tonight’s concert. Your itinerary has been updated.', time: '6 min ago', read: false },
  { id: 'update-2', title: 'Headliner set time confirmed', body: 'The Midnight Signals are expected on stage at 8:45 PM after opener Paper Satellites.', time: '18 min ago', read: false },
  { id: 'update-3', title: 'Clear skies at the venue', body: 'No rain is forecast during tonight’s arrival window. It will be around 54°F after the show.', time: '32 min ago', read: true }
];

const chatSeed = [
  { id: 'chat-1', name: 'Sam · attending solo', message: 'Anyone else coming from Waterfront Metro? Happy to walk over together.', mine: false },
  { id: 'chat-2', name: 'Jules · local fan', message: 'I’m meeting friends by Gate 2 around 6:15. The Wharf Garage usually has space if you prebook.', mine: false },
  { id: 'chat-3', name: 'Ari · fan', message: 'Heads-up: doors moved to 6:30. Just saw the venue update.', mine: false }
];

const eventChatSeeds = {
  brooklyn: [
    { id: 'chat-b1', name: 'Mina · attending solo', message: 'Anyone taking the L train from Manhattan? Could meet at Graham Ave.', mine: false },
    { id: 'chat-b2', name: 'Leo · local fan', message: 'The venue food hall is open from 6:30. Merch is just inside the main entrance.', mine: false }
  ],
  chicago: [
    { id: 'chat-c1', name: 'Rae · first time here', message: 'Which entrance is closest to the Pink Line?', mine: false },
    { id: 'chat-c2', name: 'Dev · local fan', message: 'Use the main entrance on Allport. The 18th Street stop is an easy walk.', mine: false }
  ],
  austin: [
    { id: 'chat-a1', name: 'Casey · going solo', message: 'Anyone want to meet at Fareground before doors?', mine: false },
    { id: 'chat-a2', name: 'Jamie · fan', message: 'Great food options nearby. Rideshare pickup is easiest on 3rd Street after the concert.', mine: false }
  ]
};

const storageKey = 'snappy-demo-v1';
const stateDefaults = () => ({ plans: [], updates: structuredClone(updatesSeed), messagesByConcert: { anthem: structuredClone(chatSeed), ...structuredClone(eventChatSeeds) }, reports: [], readUpdateIds: ['update-3'], locale: 'en', communityConcert: 'anthem' });
let storageAvailable = true;

function readState() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return stateDefaults();
    const parsed = JSON.parse(saved);
    const fallback = stateDefaults();
    return {
      plans: Array.isArray(parsed.plans) ? parsed.plans : fallback.plans,
      updates: Array.isArray(parsed.updates) ? parsed.updates : fallback.updates,
      messagesByConcert: parsed.messagesByConcert && typeof parsed.messagesByConcert === 'object' ? parsed.messagesByConcert : (Array.isArray(parsed.messages) ? { ...fallback.messagesByConcert, anthem: parsed.messages } : fallback.messagesByConcert),
      reports: Array.isArray(parsed.reports) ? parsed.reports : fallback.reports,
      readUpdateIds: Array.isArray(parsed.readUpdateIds) ? parsed.readUpdateIds : fallback.readUpdateIds,
      locale: typeof parsed.locale === 'string' ? parsed.locale : fallback.locale,
      communityConcert: typeof parsed.communityConcert === 'string' ? parsed.communityConcert : fallback.communityConcert
    };
  } catch {
    storageAvailable = false;
    return stateDefaults();
  }
}

let state = readState();
const content = document.querySelector('#view-content');
const viewTitle = document.querySelector('#view-title');
const viewKicker = document.querySelector('#view-kicker');
const cityFilter = document.querySelector('#city-filter');
const planCount = document.querySelector('#plan-count');
const unreadCount = document.querySelector('#unread-count');
let activeView = 'discover';
let searchTerm = '';
let currentCity = 'All';
let toastTimer;

function saveState() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    storageAvailable = false;
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00`));
}

function syncCounters() {
  planCount.textContent = state.plans.length;
  const unread = state.updates.filter((update) => !state.readUpdateIds.includes(update.id)).length;
  unreadCount.textContent = unread;
  unreadCount.hidden = unread === 0;
}

function showToast(message, isError = false) {
  let toast = document.querySelector('#snappy-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'snappy-toast';
    toast.className = 'snappy-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 3200);
}

function setView(view, focusContent = false) {
  activeView = view;
  document.querySelectorAll('.workspace-tab').forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-current', active ? 'page' : 'false');
  });
  const labels = {
    discover: ['FIND YOUR NEXT NIGHT OUT', 'Concerts near you'],
    itinerary: ['YOUR SAVED PLANS', 'My itinerary'],
    community: ['FANS GOING TO THE SAME EVENT', 'Fan community'],
    updates: ['EVENT, VENUE & TRAVEL ALERTS', 'Live updates'],
    reports: ['HELP THE NEXT FAN', 'Concert reports']
  };
  [viewKicker.textContent, viewTitle.textContent] = labels[view] || labels.discover;
  renderView();
  syncCounters();
  if (focusContent) viewTitle.focus?.();
}

function concertCard(concert) {
  const booked = state.plans.includes(concert.id);
  const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(concert.price);
  return `<article class="concert-card">
    <div class="concert-card-top"><span class="concert-date">${escapeHtml(formatDate(concert.date))}<b>${escapeHtml(new Date(`${concert.date}T12:00:00`).getDate())}</b></span><span class="concert-tag">${escapeHtml(concert.genre)}</span></div>
    <h4>${escapeHtml(concert.name)}</h4><p class="concert-venue">${escapeHtml(concert.venue)} · ${escapeHtml(concert.city)}</p>
    <div class="concert-meta"><span>◷ ${escapeHtml(concert.time)}</span><span>🎟 From ${price}</span><span>♫ Opener: ${escapeHtml(concert.opener)}</span></div>
    <div class="concert-card-actions"><button class="small-button" type="button" data-action="book" data-id="${escapeHtml(concert.id)}" ${booked ? 'disabled' : ''}>${booked ? '✓ Added to plan' : 'Add to itinerary'}</button><button class="outline-button" type="button" data-action="details" data-id="${escapeHtml(concert.id)}">Event details</button></div>
  </article>`;
}

function renderDiscover() {
  const cities = ['All', ...new Set(concerts.map((concert) => concert.city))];
  if (cityFilter.options.length !== cities.length) {
    cityFilter.innerHTML = cities.map((city) => `<option value="${escapeHtml(city)}">${city === 'All' ? 'All cities' : escapeHtml(city)}</option>`).join('');
  }
  cityFilter.value = currentCity;
  const filtered = concerts.filter((concert) => {
    const matchesCity = currentCity === 'All' || concert.city === currentCity;
    const query = searchTerm.trim().toLowerCase();
    const matchesQuery = !query || `${concert.name} ${concert.venue} ${concert.city} ${concert.genre}`.toLowerCase().includes(query);
    return matchesCity && matchesQuery;
  });
  content.innerHTML = `<div class="filter-row"><label class="search-box"><span aria-hidden="true">⌕</span><span class="sr-only">Search concerts, venues, or cities</span><input id="concert-search" type="search" value="${escapeHtml(searchTerm)}" placeholder="Search concerts, venues, cities…" /></label><span class="result-count">${filtered.length} ${filtered.length === 1 ? 'concert' : 'concerts'}</span></div><p id="action-feedback" class="inline-success" aria-live="polite"></p>${filtered.length ? `<div class="concert-grid">${filtered.map(concertCard).join('')}</div>` : `<div class="empty-state"><strong>No concerts match that search</strong><p>Try another artist, venue, or city.</p><button class="quiet-button" type="button" data-action="clear-search">Clear filters</button></div>`}`;
}

function initializeCityFilter() {
  const cities = ['All', ...new Set(concerts.map((concert) => concert.city))];
  cityFilter.innerHTML = cities.map((city) => `<option value="${escapeHtml(city)}">${city === 'All' ? 'All cities' : escapeHtml(city)}</option>`).join('');
  cityFilter.value = currentCity;
}

function renderItinerary() {
  const plans = state.plans.map((id) => concerts.find((concert) => concert.id === id)).filter(Boolean);
  if (!plans.length) {
    content.innerHTML = `<div class="empty-state"><strong>Your next concert plan starts here</strong><p>Browse upcoming events and add one to bring tickets, directions, venue tips, and fan chat into one place.</p><button class="small-button" type="button" data-action="go-discover">Explore concerts</button></div>`;
    return;
  }
  content.innerHTML = `<p id="action-feedback" class="inline-success" aria-live="polite"></p><div class="plan-list">${plans.map((concert) => `<article class="plan-item"><div><span class="concert-tag">${escapeHtml(formatDate(concert.date))} · ${escapeHtml(concert.time)}</span><h4>${escapeHtml(concert.name)}</h4><p>${escapeHtml(concert.venue)} · ${escapeHtml(concert.city)}</p></div><div class="plan-actions"><button class="outline-button" type="button" data-action="details" data-id="${escapeHtml(concert.id)}">Details</button><button class="danger-button" type="button" data-action="remove" data-id="${escapeHtml(concert.id)}">Remove</button></div><div class="itinerary-details"><span><b>Getting there</b>${escapeHtml(concert.transit)}</span><span><b>Stay nearby</b>${escapeHtml(concert.hotel)}</span><span><b>Food & parking</b>${escapeHtml(concert.food)} · ${escapeHtml(concert.parking)}</span></div></article>`).join('')}</div>`;
}

function renderCommunity() {
  const selectedId = state.communityConcert || state.plans[0] || concerts[0].id;
  const selected = concerts.find((concert) => concert.id === selectedId) || concerts[0];
  const messages = state.messagesByConcert[selected.id] || (selected.id === 'anthem' ? chatSeed : eventChatSeeds[selected.id] || chatSeed);
  state.messagesByConcert[selected.id] = messages;
  const inPlan = state.plans.includes(selected.id);
  content.innerHTML = `<div class="workspace-top-actions community-select"><label class="sr-only" for="community-concert">Choose a concert conversation</label><select id="community-concert" aria-label="Choose a concert conversation">${concerts.map((concert) => `<option value="${escapeHtml(concert.id)}" ${concert.id === selected.id ? 'selected' : ''}>${escapeHtml(concert.name)} · ${escapeHtml(concert.city)}</option>`).join('')}</select>${inPlan ? '' : '<button class="small-button" type="button" data-action="book" data-id="' + escapeHtml(selected.id) + '">Add to itinerary</button>'}</div><p id="action-feedback" class="inline-success" aria-live="polite"></p><div class="community-layout"><section class="chat-panel" aria-label="Concert group chat"><div class="chat-header"><b>${escapeHtml(selected.name)} · attendee chat</b><p>${escapeHtml(selected.capacity)} going · Coordinate, ask questions, and share event tips.</p></div><div class="chat-messages" id="chat-messages" aria-live="polite">${messages.map((message) => `<article class="chat-message ${message.mine ? 'is-mine' : ''}"><b>${escapeHtml(message.name)}</b><p>${escapeHtml(message.message)}</p></article>`).join('')}</div><form class="chat-form" id="chat-form"><label class="sr-only" for="chat-input">Write a message to concert attendees</label><input id="chat-input" name="message" maxlength="240" placeholder="Ask a question or say hello…" required /><button class="small-button" type="submit">Send</button></form></section><aside class="attendee-panel"><h4>Attending this concert</h4><div class="attendee-list"><div class="attendee"><span class="attendee-avatar">S</span><span><b>Sam</b><small>Going solo · Metro</small></span></div><div class="attendee"><span class="attendee-avatar">J</span><span><b>Jules</b><small>Local fan · Gate 2</small></span></div><div class="attendee"><span class="attendee-avatar">A</span><span><b>Ari</b><small>Fan · Section 104</small></span></div></div><p class="panel-hint">Be kind. This community demo is shared on this device only.</p></aside></div>`;
  const chatMessagesElement = content.querySelector('#chat-messages');
  chatMessagesElement.scrollTop = chatMessagesElement.scrollHeight;
}

function renderUpdates() {
  content.innerHTML = `<div class="subsection-head"><h4>Concert notices</h4><button class="quiet-button" type="button" data-action="read-all" ${state.updates.every((update) => state.readUpdateIds.includes(update.id)) ? 'disabled' : ''}>Mark all as read</button></div><p id="action-feedback" class="inline-success" aria-live="polite"></p><div class="updates-list">${state.updates.map((update) => {
    const read = state.readUpdateIds.includes(update.id);
    return `<article class="update-item ${read ? 'is-read' : ''}"><i aria-hidden="true"></i><div><b>${escapeHtml(update.title)}</b><p>${escapeHtml(update.body)}</p></div><div><time>${escapeHtml(update.time)}</time>${read ? '' : `<button class="quiet-button" type="button" data-action="read-update" data-id="${escapeHtml(update.id)}">Mark read</button>`}</div></article>`;
  }).join('')}</div>`;
}

function renderReports() {
  content.innerHTML = `<div class="report-layout"><section class="report-form-panel"><h4>Help the next concertgoer</h4><p>Share what you learned. Reports are saved locally in this demo.</p><form class="report-form" id="report-form" novalidate><div class="field"><label for="report-concert">Concert</label><select id="report-concert" name="concert" required>${concerts.map((concert) => `<option value="${escapeHtml(concert.id)}">${escapeHtml(concert.name)} · ${escapeHtml(concert.venue)}</option>`).join('')}</select></div><div class="field"><label for="report-topic">What’s your tip about?</label><select id="report-topic" name="topic"><option>Venue sound</option><option>Sightlines</option><option>Entry queues</option><option>Merch lines</option><option>Getting home</option><option>Food & drinks</option></select></div><div class="field"><label for="report-note">Your tip <span class="field-count">(20–300 characters)</span></label><textarea id="report-note" name="note" minlength="20" maxlength="300" placeholder="What should another attendee know?" required></textarea></div><p class="inline-error" id="report-error" role="alert" hidden></p><button class="small-button" type="submit">Share concert tip</button></form></section><section><div class="subsection-head"><h4>Community tips</h4></div><div class="report-list">${renderReportCards()}</div></section></div>`;
}

function renderReportCards() {
  const demoReports = [
    { name: 'Taylor R.', concert: 'The Midnight Signals', topic: 'Getting home', note: 'The rideshare pickup is on Maine Ave, not directly outside the main doors. Walk two blocks before calling a car.', time: 'Sample tip' },
    { name: 'Morgan K.', concert: 'Neon Orchard', topic: 'Merch lines', note: 'Merch is easiest to reach before the headliner. The line gets much shorter again about 15 minutes after the encore.', time: 'Sample tip' },
    ...state.reports.map((report) => ({ ...report, time: 'Your tip' }))
  ];
  return demoReports.map((report) => `<article class="report-card"><div class="report-card-top"><span>${escapeHtml(report.concert)}</span><span>${escapeHtml(report.time)}</span></div><b>${escapeHtml(report.topic)} · ${escapeHtml(report.name)}</b><p>${escapeHtml(report.note)}</p></article>`).join('');
}

function renderView() {
  content.setAttribute('aria-busy', 'true');
  content.innerHTML = '<div class="loading-state"><span class="loading-dot"></span> Loading your concert guide…</div>';
  window.setTimeout(() => {
    if (activeView === 'discover') renderDiscover();
    if (activeView === 'itinerary') renderItinerary();
    if (activeView === 'community') renderCommunity();
    if (activeView === 'updates') renderUpdates();
    if (activeView === 'reports') renderReports();
    content.setAttribute('aria-busy', 'false');
  }, 180);
}

function setFeedback(message, isError = false) {
  const feedback = document.querySelector('#action-feedback');
  if (!feedback) return;
  feedback.textContent = message;
  feedback.classList.toggle('inline-error', isError);
  feedback.classList.toggle('inline-success', !isError);
}

function bookConcert(id) {
  const concert = concerts.find((item) => item.id === id);
  if (!concert || state.plans.includes(id)) return;
  state.plans.push(id);
  const persisted = saveState();
  syncCounters();
  renderView();
  showToast(persisted ? `${concert.name} added to your itinerary.` : `${concert.name} added for this session. Browser storage is unavailable.`, !persisted);
}

function showConcertDetails(id) {
  const concert = concerts.find((item) => item.id === id);
  if (!concert) return;
  const modal = document.querySelector('#concert-dialog');
  const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(concert.price);
  modal.querySelector('.dialog-content').innerHTML = `<p class="workspace-kicker">${escapeHtml(formatDate(concert.date))} · ${escapeHtml(concert.time)} · ${escapeHtml(concert.genre)}</p><h2>${escapeHtml(concert.name)}</h2><p class="dialog-subtitle">${escapeHtml(concert.venue)} · ${escapeHtml(concert.city)}</p><div class="dialog-details"><p><b>Address</b>${escapeHtml(concert.address)}</p><p><b>Opener</b>${escapeHtml(concert.opener)}</p><p><b>Getting there</b>${escapeHtml(concert.transit)}</p><p><b>Parking</b>${escapeHtml(concert.parking)}</p><p><b>Nearby hotel</b>${escapeHtml(concert.hotel)}</p><p><b>Food & drinks</b>${escapeHtml(concert.food)}</p></div><div class="dialog-footer"><span>Tickets from ${price} · demo booking only</span><button class="small-button" type="button" data-action="book" data-id="${escapeHtml(concert.id)}" ${state.plans.includes(id) ? 'disabled' : ''}>${state.plans.includes(id) ? '✓ In your itinerary' : 'Add to itinerary'}</button></div>`;
  modal.showModal();
}

document.querySelectorAll('.workspace-tab').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));

content.addEventListener('input', (event) => {
  if (event.target.id === 'concert-search') {
    searchTerm = event.target.value;
    const position = event.target.selectionStart;
    renderDiscover();
    const input = content.querySelector('#concert-search');
    input.focus();
    input.setSelectionRange(position, position);
  }
});

content.addEventListener('change', (event) => {
  if (event.target.id === 'community-concert') {
    state.communityConcert = event.target.value;
    saveState();
    renderCommunity();
  }
});

cityFilter.addEventListener('change', () => {
  currentCity = cityFilter.value;
  searchTerm = '';
  setView('discover');
});

content.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === 'book') bookConcert(id);
  if (action === 'details') showConcertDetails(id);
  if (action === 'go-discover') setView('discover');
  if (action === 'clear-search') { searchTerm = ''; currentCity = 'All'; cityFilter.value = 'All'; renderDiscover(); }
  if (action === 'remove') {
    const concert = concerts.find((item) => item.id === id);
    state.plans = state.plans.filter((planId) => planId !== id);
    saveState();
    syncCounters();
    renderItinerary();
    showToast(`${concert?.name || 'Concert'} removed from your itinerary.`);
  }
  if (action === 'read-update') {
    if (!state.readUpdateIds.includes(id)) state.readUpdateIds.push(id);
    saveState(); syncCounters(); renderUpdates();
  }
  if (action === 'read-all') {
    state.readUpdateIds = state.updates.map((update) => update.id);
    saveState(); syncCounters(); renderUpdates(); showToast('All concert updates marked as read.');
  }
});

content.addEventListener('submit', (event) => {
  if (event.target.id === 'chat-form') {
    event.preventDefault();
    const input = event.target.elements.message;
    const message = input.value.trim();
    if (message.length < 2) { showToast('Write at least 2 characters before sending.', true); input.focus(); return; }
    const concertId = state.communityConcert || state.plans[0] || concerts[0].id;
    state.messagesByConcert[concertId] ||= [];
    state.messagesByConcert[concertId].push({ id: `chat-${Date.now()}`, name: 'You · attendee', message: message.slice(0, 240), mine: true });
    const persisted = saveState();
    renderCommunity();
    content.querySelector('#chat-input')?.focus();
    if (!persisted) showToast('Message added for this session. Browser storage is unavailable.', true);
  }
  if (event.target.id === 'report-form') {
    event.preventDefault();
    const form = event.target;
    const note = form.elements.note.value.trim();
    const error = form.querySelector('#report-error');
    if (note.length < 20 || note.length > 300) {
      error.textContent = 'Please write a tip between 20 and 300 characters.';
      error.hidden = false;
      form.elements.note.focus();
      return;
    }
    const concert = concerts.find((item) => item.id === form.elements.concert.value);
    state.reports.unshift({ id: `report-${Date.now()}`, name: 'You', concert: concert?.name || 'Concert', topic: form.elements.topic.value, note, time: new Date().toLocaleDateString() });
    const persisted = saveState();
    renderReports();
    showToast(persisted ? 'Thanks. Your concert tip was added.' : 'Your tip is added for this session, but storage is unavailable.', !persisted);
  }
});

const mobileMenuToggle = document.querySelector('#mobile-menu-toggle');
const mobileMenu = document.querySelector('#mobile-menu');
mobileMenuToggle.addEventListener('click', () => {
  const expanded = mobileMenuToggle.getAttribute('aria-expanded') === 'true';
  mobileMenuToggle.setAttribute('aria-expanded', String(!expanded));
  mobileMenuToggle.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');
  mobileMenu.hidden = expanded;
});
mobileMenu.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    mobileMenu.hidden = true;
    mobileMenuToggle.setAttribute('aria-expanded', 'false');
    mobileMenuToggle.setAttribute('aria-label', 'Open navigation');
  }
});
document.addEventListener('click', (event) => {
  if (!mobileMenu.hidden && !event.target.closest('#mobile-menu, #mobile-menu-toggle')) {
    mobileMenu.hidden = true;
    mobileMenuToggle.setAttribute('aria-expanded', 'false');
    mobileMenuToggle.setAttribute('aria-label', 'Open navigation');
  }
});

const signupForm = document.querySelector('#signup-form');
const thanks = document.querySelector('#thanks');
const signupError = document.querySelector('#email-error');
const signupButton = signupForm.querySelector('button[type="submit"]');
signupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const email = signupForm.elements.email.value.trim();
  signupError.hidden = true;
  signupError.textContent = '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    signupError.textContent = 'Enter a valid email address to continue.';
    signupError.hidden = false;
    signupForm.elements.email.setAttribute('aria-invalid', 'true');
    signupForm.elements.email.focus();
    return;
  }
  signupForm.elements.email.removeAttribute('aria-invalid');
  signupButton.disabled = true;
  signupButton.textContent = 'Joining…';
  window.setTimeout(() => {
    signupForm.hidden = true;
    thanks.hidden = false;
    thanks.focus();
  }, 450);
});
signupForm.elements.email.addEventListener('input', () => {
  signupForm.elements.email.removeAttribute('aria-invalid');
  signupError.hidden = true;
});
document.querySelector('#signup-again').addEventListener('click', () => {
  thanks.hidden = true;
  signupForm.hidden = false;
  signupButton.disabled = false;
  signupButton.innerHTML = 'Get Started <span>→</span>';
  signupForm.elements.email.value = '';
  signupForm.elements.email.focus();
});

const dialog = document.querySelector('#concert-dialog');
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
  const bookButton = event.target.closest('[data-action="book"]');
  if (bookButton) {
    bookConcert(bookButton.dataset.id);
    dialog.close();
  }
});
dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());

syncCounters();
initializeCityFilter();
renderView();
if (!storageAvailable) window.setTimeout(() => showToast('Browser storage is unavailable. Your demo changes will last only for this session.', true), 600);
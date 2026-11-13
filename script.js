// Small, self-contained concert list and browser-saved itinerary.
const concerts = [
  { id: 'midnight-signals', artist: 'The Midnight Signals', venue: 'The Anthem', city: 'Washington, DC', date: '2026-11-21', time: '8:00 PM', price: 68, genre: 'Indie rock', image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=960&q=80' },
  { id: 'neon-orchard', artist: 'Neon Orchard', venue: 'Brooklyn Steel', city: 'Brooklyn, NY', date: '2026-11-28', time: '7:30 PM', price: 54, genre: 'Electronic', image: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=960&q=80' },
  { id: 'soft-focus', artist: 'Soft Focus', venue: 'Thalia Hall', city: 'Chicago, IL', date: '2026-12-03', time: '8:30 PM', price: 42, genre: 'Alternative', image: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=960&q=80' },
  { id: 'velvet-comet', artist: 'Velvet Comet', venue: 'ACL Live at Moody Theater', city: 'Austin, TX', date: '2026-12-12', time: '7:00 PM', price: 76, genre: 'Pop', image: 'https://images.unsplash.com/photo-1501612780327-45045538702b?auto=format&fit=crop&w=960&q=80' },
  { id: 'paper-satellites', artist: 'Paper Satellites', venue: 'Union Transfer', city: 'Philadelphia, PA', date: '2026-12-18', time: '8:00 PM', price: 38, genre: 'Indie rock', image: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=960&q=80' },
  { id: 'golden-hour', artist: 'Golden Hour', venue: 'The Wiltern', city: 'Los Angeles, CA', date: '2027-01-09', time: '8:00 PM', price: 82, genre: 'Pop', image: 'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?auto=format&fit=crop&w=960&q=80' },
  { id: 'atlas-echoes', artist: 'Atlas Echoes', venue: 'The Showbox', city: 'Seattle, WA', date: '2027-01-16', time: '7:30 PM', price: 49, genre: 'Alternative', image: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=960&q=80' },
  { id: 'juniper-road', artist: 'Juniper Road', venue: 'Mission Ballroom', city: 'Denver, CO', date: '2027-02-05', time: '8:00 PM', price: 57, genre: 'Country', image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=960&q=80' }
];

const storageKey = 'snappy-itinerary';
const content = document.querySelector('#view-content');
const viewTitle = document.querySelector('#view-title');
const viewKicker = document.querySelector('#view-kicker');
const planCount = document.querySelector('#plan-count');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

let itinerary = loadItinerary();
let activeView = 'concerts';

function loadItinerary() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(saved) ? saved.filter((item) => concerts.some((concert) => concert.id === item.id)) : [];
  } catch {
    return [];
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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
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
  window.setTimeout(() => toast.classList.remove('is-visible'), 3000);
}

function renderConcerts() {
  viewKicker.textContent = 'FIND YOUR NEXT NIGHT OUT';
  viewTitle.textContent = 'Upcoming concerts';
  content.innerHTML = `<div class="concert-grid">${concerts.map((concert) => {
    const saved = itinerary.some((item) => item.id === concert.id);
    return `<article class="concert-card">
      <img class="event-image" src="${escapeHtml(concert.image)}" alt="" loading="lazy" />
      <div class="concert-card-body">
        <div class="concert-card-top"><span class="concert-date">${escapeHtml(new Date(`${concert.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</span><span class="concert-tag">${escapeHtml(concert.genre)}</span></div>
        <h4>${escapeHtml(concert.artist)}</h4><p class="concert-venue">${escapeHtml(concert.venue)} · ${escapeHtml(concert.city)}</p>
        <div class="concert-meta"><span>◷ ${escapeHtml(concert.time)}</span><span>🎟 ${money.format(concert.price)}</span></div>
        <div class="concert-card-actions"><button class="small-button" type="button" data-action="add" data-id="${escapeHtml(concert.id)}" ${saved ? 'disabled' : ''}>${saved ? '✓ Added to itinerary' : 'Add to itinerary'}</button></div>
      </div>
    </article>`;
  }).join('')}</div>`;
}

function renderItinerary() {
  viewKicker.textContent = 'YOUR SAVED CONCERTS';
  viewTitle.textContent = 'My itinerary';
  content.innerHTML = itinerary.length
    ? `<div class="plan-list">${itinerary.map((concert) => `<article class="plan-item">
        <div><span class="concert-tag">${escapeHtml(concert.genre)} · ${escapeHtml(concert.date)}</span><h4>${escapeHtml(concert.artist)}</h4><p>${escapeHtml(concert.venue)} · ${escapeHtml(concert.city)} · ${escapeHtml(concert.time)}</p></div>
        <button class="danger-button" type="button" data-action="remove" data-id="${escapeHtml(concert.id)}">Remove</button>
      </article>`).join('')}</div>`
    : '<div class="empty-state"><strong>No concerts saved yet</strong><p>Add a concert and it will appear here.</p><button class="small-button" type="button" data-view="concerts">Browse concerts</button></div>';
}

function setView(view) {
  activeView = view === 'itinerary' ? 'itinerary' : 'concerts';
  document.querySelectorAll('.workspace-tab').forEach((tab) => {
    const active = tab.dataset.view === activeView;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-current', active ? 'page' : 'false');
  });
  if (activeView === 'itinerary') renderItinerary();
  else renderConcerts();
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
  const concert = concerts.find((item) => item.id === button.dataset.id);
  if (button.dataset.action === 'add' && concert && !itinerary.some((item) => item.id === concert.id)) {
    itinerary.push(concert);
    if (saveItinerary()) {
      showToast(`${concert.artist} added to your itinerary.`);
      setView(activeView);
    }
  }
  if (button.dataset.action === 'remove') {
    itinerary = itinerary.filter((item) => item.id !== button.dataset.id);
    if (saveItinerary()) setView('itinerary');
  }
});

document.querySelector('#mobile-menu-toggle').addEventListener('click', (event) => {
  const menu = document.querySelector('#mobile-menu');
  const open = event.currentTarget.getAttribute('aria-expanded') !== 'true';
  menu.hidden = !open;
  event.currentTarget.setAttribute('aria-expanded', String(open));
});

planCount.textContent = String(itinerary.length);
renderConcerts();

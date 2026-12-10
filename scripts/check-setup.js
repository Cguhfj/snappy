// Checks Snappy's .env configuration against the live services.
// Run with: npm run check
// Prints which keys are missing and whether each service actually works.
// Never prints key values.

const { getDCEvents } = require('../lib/ticket-sources');

const ok = (message) => console.log(`  ✓ ${message}`);
const bad = (message) => console.log(`  ✗ ${message}`);
let problems = 0;

async function checkTickets() {
  console.log('\nTicket providers');
  const result = await getDCEvents({ ...process.env, SNAPPY_DISABLE_SAMPLE_DATA: '1' });
  for (const provider of result.providers) {
    if (provider.state === 'connected') ok(`${provider.name}: connected, ${provider.eventCount} DC-area events`);
    else if (provider.state === 'not-configured') bad(`${provider.name}: no key in .env`);
    else bad(`${provider.name}: key rejected or service down (${provider.message})`);
  }
  if (!result.providers.some((provider) => provider.state === 'connected')) {
    problems += 1;
    console.log('    Add TICKETMASTER_API_KEY and/or SEATGEEK_CLIENT_ID to .env to show real concerts.');
  }
}

async function checkSupabase() {
  console.log('\nSupabase (Friends & chat)');
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) {
    problems += 1;
    bad(`missing ${[!url && 'SUPABASE_URL', !key && 'SUPABASE_ANON_KEY'].filter(Boolean).join(' and ')} in .env`);
    return;
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
    bad('SUPABASE_URL should look like https://abcdefgh.supabase.co');
  }
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString());
    if (payload.role === 'service_role') {
      problems += 1;
      bad('SUPABASE_ANON_KEY is a service_role key. Use the anon/public key instead; the service key must never reach the browser.');
      return;
    }
  } catch { /* newer publishable keys are not JWTs */ }

  const signup = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: { app: 'snappy-setup-check' } }),
  });
  const session = await signup.json().catch(() => ({}));
  if (!signup.ok || !session.access_token) {
    problems += 1;
    bad(`anonymous sign-in failed (${session.msg || session.message || `HTTP ${signup.status}`}). Turn on "Allow anonymous sign-ins" in Authentication → Sign In / Providers.`);
    return;
  }
  ok('anonymous sign-ins are enabled');

  const tables = await fetch(`${url}/rest/v1/group_members?select=group_id&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${session.access_token}` },
  });
  if (!tables.ok) {
    problems += 1;
    bad(`database tables not found (HTTP ${tables.status}). Run supabase/migrations/202611260001_trip_groups.sql in the Supabase SQL Editor.`);
    return;
  }
  ok('group chat tables and security rules are installed');
}

(async () => {
  console.log('Snappy setup check');
  await checkTickets().catch((error) => { problems += 1; bad(`ticket check failed: ${error.message}`); });
  await checkSupabase().catch((error) => { problems += 1; bad(`Supabase check failed: ${error.message}`); });
  console.log(problems ? `\n${problems} item(s) still need attention.` : '\nEverything is connected. Restart Snappy (npm start) to use it.');
  process.exitCode = problems ? 1 : 0;
})();

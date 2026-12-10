const { getDCEvents } = require('../lib/ticket-sources');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    res.status(200).json(await getDCEvents());
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not load DC events.' });
  }
};

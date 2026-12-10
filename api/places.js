const { findNearbyPlaces } = require('../lib/nearby-places');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=300');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const result = await findNearbyPlaces({
      latitude: req.query.lat,
      longitude: req.query.lon,
      type: req.query.type,
    });
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not load nearby places.' });
  }
};

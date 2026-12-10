const { checkAllInPrices } = require('../lib/allin');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    res.status(200).json(await checkAllInPrices(body.event, { qty: body.qty }));
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not check prices.' });
  }
};

const { Balance } = require('~/models');

async function balanceController(req, res) {
  let balanceData = await Balance.findOne(
    { user: req.user.id },
    '-_id tokenCredits autoRefillEnabled refillIntervalValue refillIntervalUnit lastRefill refillAmount',
  ).lean();

  if (!balanceData) {
    // Create a default balance record for the user
    try {
      const newBalance = await Balance.create({
        user: req.user.id,
        tokenCredits: 0,
        autoRefillEnabled: false,
      });
      
      balanceData = {
        tokenCredits: newBalance.tokenCredits,
        autoRefillEnabled: newBalance.autoRefillEnabled,
      };
    } catch (error) {
      return res.status(500).json({ error: 'Failed to create balance record' });
    }
  }

  // If auto-refill is not enabled, remove auto-refill related fields from the response
  if (!balanceData.autoRefillEnabled) {
    delete balanceData.refillIntervalValue;
    delete balanceData.refillIntervalUnit;
    delete balanceData.lastRefill;
    delete balanceData.refillAmount;
  }

  res.status(200).json(balanceData);
}

module.exports = balanceController;

const { generate2FATempToken } = require('~/server/services/twoFactorService');
const { setAuthTokens } = require('~/server/services/AuthService');
const { CompanyAudit } = require('~/models/company');
const { logger } = require('~/config');

const loginController = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    if (req.user.twoFactorEnabled) {
      const tempToken = generate2FATempToken(req.user._id);
      return res.status(200).json({ twoFAPending: true, tempToken });
    }

    const { password: _p, totpSecret: _t, __v, ...user } = req.user;
    user.id = user._id.toString();

    const token = await setAuthTokens(req.user._id, res);

    // COMPLIANCE: Log successful login event
    try {
      await CompanyAudit.logEvent({
        action: 'login_success',
        resource: 'Authentication',
        result: 'success',
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: req.user.role,
        businessUnit: req.user.businessUnit,
        ipAddress: req.ip || req.connection?.remoteAddress,
        userAgent: req.get('user-agent'),
        sessionId: req.session?.id,
        details: `User logged in successfully`,
        riskLevel: 'low',
        complianceFlags: ['authentication']
      });
    } catch (auditError) {
      // Don't block login if compliance logging fails
      logger.error('[loginController] Compliance logging failed:', auditError);
    }

    return res.status(200).send({ token, user });
  } catch (err) {
    logger.error('[loginController]', err);
    return res.status(500).json({ message: 'Something went wrong' });
  }
};

module.exports = {
  loginController,
};

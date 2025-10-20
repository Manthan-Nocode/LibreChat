const express = require('express');
const EditController = require('~/server/controllers/EditController');
const { initializeClient } = require('~/server/services/Endpoints/custom');
const { addTitle } = require('~/server/services/Endpoints/openAI');
const {
  handleAbort,
  setHeaders,
  validateModel,
  validateEndpoint,
  buildEndpointOption,
} = require('~/server/middleware');
// REMOVED: const { trackCompanyUsage } = require('~/middleware/universityTracking');
// Tracking is now handled globally in server/index.js - no need for route-specific tracking
const ragMiddleware = require('~/server/middleware/ragMiddleware');

const router = express.Router();

router.post(
  '/',
  validateEndpoint,
  validateModel,
  buildEndpointOption,
  ragMiddleware,
  // REMOVED: trackCompanyUsage, - Global middleware handles this now
  setHeaders,
  async (req, res, next) => {
    await EditController(req, res, next, initializeClient, addTitle);
  },
);

module.exports = router;

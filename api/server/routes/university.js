const express = require('express');
const router = express.Router();

// Import the actual university routes from the routes directory
const universityRoutes = require('../../routes/university');

console.log('Server university routes: Loading from routes/university -', new Date().toISOString());

// Mount all university routes
router.use('/', universityRoutes);

// Error handler for university routes
router.use((error, req, res, next) => {
  console.error('University routes error:', error);
  res.status(error.status || 500).json({
    success: false,
    message: error.message || 'Internal server error',
    path: req.path
  });
});

console.log('Server university routes: Loaded successfully');

module.exports = router;
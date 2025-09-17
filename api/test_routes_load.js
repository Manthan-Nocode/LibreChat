try {
  const universityRoutes = require('./routes/university');
  console.log('University routes loaded successfully');
  console.log('Type:', typeof universityRoutes);
  console.log('Is it a router?', universityRoutes && typeof universityRoutes.get === 'function');
} catch (error) {
  console.error('Error loading university routes:', error.message);
  console.error('Stack:', error.stack);
}
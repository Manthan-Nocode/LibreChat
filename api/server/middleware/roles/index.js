const checkAdmin = require('./admin');
const university = require('./university');

module.exports = {
  checkAdmin,
  ...university,
};

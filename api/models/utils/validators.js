const mongoose = require('mongoose');

/**
 * Database Validation Utilities
 * Provides reusable validation functions for mongoose schemas
 */

// Email validation
const validateEmail = function(email) {
  if (!email) return true; // Allow null/undefined emails
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Budget amount validation (USD)
const validateBudgetAmount = function(amount) {
  if (amount === null || amount === undefined) return true;
  // Must be a positive number with max 2 decimal places
  return typeof amount === 'number' && 
         amount >= 0 && 
         /^\d+(\.\d{1,2})?$/.test(amount.toString());
};

// Token count validation
const validateTokenCount = function(count) {
  if (count === null || count === undefined) return true;
  // Must be a non-negative integer
  return typeof count === 'number' && 
         count >= 0 && 
         Number.isInteger(count);
};

// Department name validation
const validateDepartmentName = function(name) {
  if (!name) return false;
  // Only letters, spaces, ampersands, hyphens, and apostrophes
  return /^[a-zA-Z\s&'-]+$/.test(name) && 
         name.trim().length >= 2 && 
         name.length <= 100;
};

// User role validation
const validateUserRole = function(role) {
  const validRoles = ['student', 'faculty', 'admin', 'department_head', 'researcher'];
  return validRoles.includes(role);
};

// API endpoint validation
const validateApiEndpoint = function(endpoint) {
  if (!endpoint) return false;
  // Must start with / and contain only valid URL path characters
  return /^\/[a-zA-Z0-9\-_\/]*$/.test(endpoint) && 
         endpoint.length >= 2 && 
         endpoint.length <= 200;
};

// Date range validation
const validateDateRange = function(startDate, endDate) {
  if (!startDate || !endDate) return false;
  return new Date(startDate) < new Date(endDate);
};

// Password strength validation
const validatePasswordStrength = function(password) {
  if (!password || password.length < 8) return false;
  
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
  
  return hasUpperCase && hasLowerCase && hasNumbers && hasSpecialChar;
};

// Phone number validation
const validatePhoneNumber = function(phone) {
  if (!phone) return true; // Allow null/undefined phones
  // Basic phone number format validation
  const phoneRegex = /^\+?[\d\s\-\(\)]{10,20}$/;
  return phoneRegex.test(phone);
};

// URL validation
const validateUrl = function(url) {
  if (!url) return true; // Allow null/undefined URLs
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
};

// JSON validation
const validateJson = function(jsonString) {
  if (!jsonString) return true; // Allow null/undefined
  try {
    JSON.parse(jsonString);
    return true;
  } catch {
    return false;
  }
};

// Custom validators for mongoose
const emailValidator = {
  validator: validateEmail,
  message: 'Please provide a valid email address'
};

const budgetAmountValidator = {
  validator: validateBudgetAmount,
  message: 'Budget amount must be a positive number with maximum 2 decimal places'
};

const tokenCountValidator = {
  validator: validateTokenCount,
  message: 'Token count must be a non-negative integer'
};

const departmentNameValidator = {
  validator: validateDepartmentName,
  message: 'Department name must be 2-100 characters long and contain only letters, spaces, ampersands, hyphens, and apostrophes'
};

const userRoleValidator = {
  validator: validateUserRole,
  message: 'Invalid user role'
};

const apiEndpointValidator = {
  validator: validateApiEndpoint,
  message: 'API endpoint must start with / and contain only valid URL path characters'
};

const passwordStrengthValidator = {
  validator: validatePasswordStrength,
  message: 'Password must be at least 8 characters long and contain uppercase, lowercase, numbers, and special characters'
};

const phoneNumberValidator = {
  validator: validatePhoneNumber,
  message: 'Please provide a valid phone number'
};

const urlValidator = {
  validator: validateUrl,
  message: 'Please provide a valid URL'
};

const jsonValidator = {
  validator: validateJson,
  message: 'Please provide valid JSON'
};

// Async validators
const uniqueEmailValidator = async function(email) {
  if (!email) return true;
  
  const User = mongoose.model('User');
  const existingUser = await User.findOne({ 
    email: email.toLowerCase(),
    _id: { $ne: this._id } // Exclude current document during updates
  });
  
  return !existingUser;
};

const uniqueDepartmentValidator = async function(name) {
  if (!name) return true;
  
  const Department = mongoose.model('Department');
  const existingDepartment = await Department.findOne({ 
    name: { $regex: new RegExp(`^${name}$`, 'i') },
    _id: { $ne: this._id }
  });
  
  return !existingDepartment;
};

const uniqueDepartmentCodeValidator = async function(code) {
  if (!code) return true;
  
  const Department = mongoose.model('Department');
  const existingDepartment = await Department.findOne({ 
    code: code.toUpperCase(),
    _id: { $ne: this._id }
  });
  
  return !existingDepartment;
};

module.exports = {
  // Basic validation functions
  validateEmail,
  validateBudgetAmount,
  validateTokenCount,
  validateDepartmentName,
  validateUserRole,
  validateApiEndpoint,
  validateDateRange,
  validatePasswordStrength,
  validatePhoneNumber,
  validateUrl,
  validateJson,
  
  // Mongoose validators
  emailValidator,
  budgetAmountValidator,
  tokenCountValidator,
  departmentNameValidator,
  userRoleValidator,
  apiEndpointValidator,
  passwordStrengthValidator,
  phoneNumberValidator,
  urlValidator,
  jsonValidator,
  
  // Async validators
  uniqueEmailValidator,
  uniqueDepartmentValidator,
  uniqueDepartmentCodeValidator
};
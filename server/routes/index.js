const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, requireAdmin } = require('../middleware/auth');
const authController = require('../controllers/authController');
const walletController = require('../controllers/walletController');
const transactionController = require('../controllers/transactionController');
const adminController = require('../controllers/adminController');
const { pool } = require('../config/db');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again shortly.',
    },
  },
});

const txLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many transaction requests. Please wait a moment.',
    },
  },
});

// Health check
router.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({
      success: true,
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected',
      message: err.message,
    });
  }
});

// Authentication routes
router.post('/auth/register', authLimiter, authController.register);
router.post('/auth/login', authLimiter, authController.login);
router.get('/auth/me', authenticate, authController.getMe);

// Wallet & transaction mutation routes
router.get('/wallet/summary', authenticate, walletController.getWalletSummary);
router.get('/wallet/lookup', authenticate, walletController.lookupRecipient);
router.post('/wallet/deposit', authenticate, txLimiter, walletController.simulateDeposit);
router.post('/wallet/transfer', authenticate, txLimiter, walletController.transferFunds);

// Transaction history & receipt details
router.get('/transactions', authenticate, transactionController.listMyTransactions);
router.get('/transactions/:reference', authenticate, transactionController.getTransactionDetails);

// Admin management & platform monitoring routes
router.get('/admin/overview', authenticate, requireAdmin, adminController.getOverview);
router.get('/admin/users', authenticate, requireAdmin, adminController.listUsers);
router.patch('/admin/users/:id/status', authenticate, requireAdmin, adminController.updateUserStatus);
router.get('/admin/transactions', authenticate, requireAdmin, adminController.listAllTransactions);

module.exports = router;

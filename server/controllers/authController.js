const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { signToken } = require('../middleware/auth');
const { registerSchema, loginSchema } = require('../validators/schemas');
const { generateAccountNumber } = require('../utils/money');

const register = asyncHandler(async (req, res) => {
  const { fullName, email, password } = registerSchema.parse(req.body);

  const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (existing.length > 0) {
    throw new AppError('An account with this email address already exists.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [userResult] = await conn.execute(
      `INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'user', 'active')`,
      [fullName, email, passwordHash]
    );
    const userId = userResult.insertId;

    // Generate collision-free 10-digit wallet account number
    let accountNumber = generateAccountNumber();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const [taken] = await conn.execute(
        'SELECT id FROM wallets WHERE account_number = ? LIMIT 1',
        [accountNumber]
      );
      if (taken.length === 0) break;
      accountNumber = generateAccountNumber();
    }

    await conn.execute(
      `INSERT INTO wallets (user_id, account_number, currency, balance) VALUES (?, ?, 'NGN', 0.00)`,
      [userId, accountNumber]
    );

    await conn.commit();

    const user = {
      id: userId,
      fullName,
      email,
      role: 'user',
      status: 'active',
    };
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        token,
        user,
        wallet: {
          accountNumber,
          currency: 'NGN',
          balance: 0,
        },
      },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.status, u.created_at,
            w.account_number, w.currency, w.balance
     FROM users u
     LEFT JOIN wallets w ON w.user_id = u.id
     WHERE u.email = ?
     LIMIT 1`,
    [email]
  );

  const record = rows[0];
  if (!record) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const passwordValid = await bcrypt.compare(password, record.password_hash);
  if (!passwordValid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (record.status !== 'active') {
    throw new AppError(
      'Your account has been frozen by an administrator. Please contact support.',
      403,
      'ACCOUNT_FROZEN'
    );
  }

  const user = {
    id: record.id,
    fullName: record.full_name,
    email: record.email,
    role: record.role,
    status: record.status,
    createdAt: record.created_at,
  };
  const token = signToken(user);

  return res.json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      token,
      user,
      wallet: {
        accountNumber: record.account_number,
        currency: record.currency || 'NGN',
        balance: Number(record.balance || 0),
      },
    },
  });
});

const getMe = asyncHandler(async (req, res) => {
  const [wallets] = await pool.execute(
    'SELECT account_number, currency, balance FROM wallets WHERE user_id = ? LIMIT 1',
    [req.user.id]
  );
  const wallet = wallets[0];

  return res.json({
    success: true,
    data: {
      user: req.user,
      wallet: wallet
        ? {
            accountNumber: wallet.account_number,
            currency: wallet.currency,
            balance: Number(wallet.balance),
          }
        : null,
    },
  });
});

module.exports = {
  register,
  login,
  getMe,
};

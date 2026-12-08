const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { depositSchema, transferSchema } = require('../validators/schemas');
const { toKobo, fromKobo, generateTxReference } = require('../utils/money');

function formatUserTransaction(row, viewerUserId) {
  const isDeposit = row.type === 'deposit';
  const isCredit = isDeposit || row.recipient_user_id === viewerUserId;

  return {
    id: row.id,
    reference: row.reference,
    type: row.type,
    direction: isCredit ? 'credit' : 'debit',
    status: row.status,
    amount: Number(row.amount),
    currency: row.currency,
    channel: row.channel,
    narration:
      row.narration ||
      (isDeposit
        ? `Wallet deposit via ${row.channel.replace('_', ' ')}`
        : isCredit
          ? `Transfer from ${row.sender_name || 'User'}`
          : `Transfer to ${row.recipient_name || 'User'}`),
    counterparty: isDeposit
      ? { name: 'Simulated Funding Gateway', email: null, accountNumber: null }
      : isCredit
        ? {
            name: row.sender_name,
            email: row.sender_email,
            accountNumber: row.sender_account,
          }
        : {
            name: row.recipient_name,
            email: row.recipient_email,
            accountNumber: row.recipient_account,
          },
    balanceBefore: isCredit
      ? Number(row.recipient_balance_before)
      : Number(row.sender_balance_before),
    balanceAfter: isCredit
      ? Number(row.recipient_balance_after)
      : Number(row.sender_balance_after),
    createdAt: row.created_at,
  };
}

const getWalletSummary = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  const [walletRows] = await pool.execute(
    'SELECT id, account_number, currency, balance, updated_at FROM wallets WHERE user_id = ? LIMIT 1',
    [userId]
  );

  const wallet = walletRows[0];
  if (!wallet) {
    throw new AppError('Wallet not found for this user.', 404, 'WALLET_NOT_FOUND');
  }

  const [statsRows] = await pool.execute(
    `SELECT
       COALESCE(SUM(CASE WHEN recipient_user_id = ? AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_inflow,
       COALESCE(SUM(CASE WHEN type = 'deposit' AND recipient_user_id = ? AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_deposits,
       COALESCE(SUM(CASE WHEN type = 'transfer' AND sender_user_id = ? AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_outflow,
       COUNT(*) AS transaction_count
     FROM transactions
     WHERE sender_user_id = ? OR recipient_user_id = ?`,
    [userId, userId, userId, userId, userId]
  );

  const [recentRows] = await pool.execute(
    `SELECT t.*,
            su.full_name AS sender_name, su.email AS sender_email, sw.account_number AS sender_account,
            ru.full_name AS recipient_name, ru.email AS recipient_email, rw.account_number AS recipient_account
     FROM transactions t
     LEFT JOIN users su ON su.id = t.sender_user_id
     LEFT JOIN wallets sw ON sw.user_id = t.sender_user_id
     INNER JOIN users ru ON ru.id = t.recipient_user_id
     LEFT JOIN wallets rw ON rw.user_id = t.recipient_user_id
     WHERE t.sender_user_id = ? OR t.recipient_user_id = ?
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT 6`,
    [userId, userId]
  );

  const stats = statsRows[0];

  return res.json({
    success: true,
    data: {
      wallet: {
        accountNumber: wallet.account_number,
        currency: wallet.currency,
        balance: Number(wallet.balance),
        updatedAt: wallet.updated_at,
      },
      summary: {
        totalInflow: Number(stats.total_inflow || 0),
        totalDeposits: Number(stats.total_deposits || 0),
        totalOutflow: Number(stats.total_outflow || 0),
        transactionCount: Number(stats.transaction_count || 0),
      },
      recentTransactions: recentRows.map((row) => formatUserTransaction(row, userId)),
    },
  });
});

const lookupRecipient = asyncHandler(async (req, res) => {
  const identifier = String(req.query.identifier || '').trim().toLowerCase();
  if (!identifier || identifier.length < 3) {
    throw new AppError('Provide a valid email or 10-digit account number.', 400, 'INVALID_QUERY');
  }

  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, u.email, u.status, w.account_number
     FROM users u
     INNER JOIN wallets w ON w.user_id = u.id
     WHERE LOWER(u.email) = ? OR w.account_number = ?
     LIMIT 1`,
    [identifier, identifier]
  );

  const match = rows[0];
  if (!match) {
    throw new AppError('No active wallet found matching that email or account number.', 404, 'RECIPIENT_NOT_FOUND');
  }

  if (match.id === req.user.id) {
    throw new AppError('You cannot transfer funds to your own wallet.', 400, 'SELF_TRANSFER_NOT_ALLOWED');
  }

  if (match.status !== 'active') {
    throw new AppError('Recipient wallet is currently restricted and cannot receive transfers.', 400, 'RECIPIENT_RESTRICTED');
  }

  return res.json({
    success: true,
    data: {
      recipient: {
        id: match.id,
        fullName: match.full_name,
        email: match.email,
        accountNumber: match.account_number,
      },
    },
  });
});

const simulateDeposit = asyncHandler(async (req, res) => {
  const headerKey = req.headers['x-idempotency-key'];
  const parsed = depositSchema.parse({
    ...req.body,
    idempotencyKey: req.body.idempotencyKey || (typeof headerKey === 'string' ? headerKey : undefined),
  });

  const userId = req.user.id;
  const amountKobo = toKobo(parsed.amount);
  const cleanAmount = fromKobo(amountKobo);
  const idempotencyKey = parsed.idempotencyKey || null;
  const narration =
    parsed.narration || `Simulated deposit via ${parsed.channel.replace('_', ' ')}`;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Idempotency guard: prevent duplicate funding on network retries / double clicks
    if (idempotencyKey) {
      const [existingTx] = await conn.execute(
        'SELECT * FROM transactions WHERE idempotency_key = ? AND recipient_user_id = ? LIMIT 1',
        [idempotencyKey, userId]
      );
      if (existingTx.length > 0) {
        await conn.commit();
        return res.status(200).json({
          success: true,
          idempotentReplay: true,
          message: 'Deposit already processed.',
          data: {
            reference: existingTx[0].reference,
            amount: Number(existingTx[0].amount),
            balanceAfter: Number(existingTx[0].recipient_balance_after),
          },
        });
      }
    }

    // Exclusive row lock on target wallet
    const [walletRows] = await conn.execute(
      'SELECT id, account_number, balance, currency FROM wallets WHERE user_id = ? FOR UPDATE',
      [userId]
    );

    const wallet = walletRows[0];
    if (!wallet) {
      throw new AppError('Wallet not found.', 404, 'WALLET_NOT_FOUND');
    }

    const beforeKobo = toKobo(wallet.balance);
    const afterKobo = beforeKobo + amountKobo;
    const balanceBefore = fromKobo(beforeKobo);
    const balanceAfter = fromKobo(afterKobo);
    const reference = generateTxReference();

    await conn.execute('UPDATE wallets SET balance = ? WHERE id = ?', [balanceAfter, wallet.id]);

    await conn.execute(
      `INSERT INTO transactions
        (reference, idempotency_key, type, status, amount, currency, channel,
         sender_user_id, recipient_user_id, sender_balance_before, sender_balance_after,
         recipient_balance_before, recipient_balance_after, narration)
       VALUES (?, ?, 'deposit', 'completed', ?, ?, ?, NULL, ?, NULL, NULL, ?, ?, ?)`,
      [
        reference,
        idempotencyKey,
        cleanAmount,
        wallet.currency,
        parsed.channel,
        userId,
        balanceBefore,
        balanceAfter,
        narration,
      ]
    );

    await conn.commit();

    return res.status(201).json({
      success: true,
      message: 'Deposit completed successfully.',
      data: {
        reference,
        type: 'deposit',
        amount: cleanAmount,
        currency: wallet.currency,
        channel: parsed.channel,
        balanceBefore,
        balanceAfter,
        narration,
      },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

const transferFunds = asyncHandler(async (req, res) => {
  const headerKey = req.headers['x-idempotency-key'];
  const parsed = transferSchema.parse({
    ...req.body,
    idempotencyKey: req.body.idempotencyKey || (typeof headerKey === 'string' ? headerKey : undefined),
  });

  const senderUserId = req.user.id;
  const amountKobo = toKobo(parsed.amount);
  const cleanAmount = fromKobo(amountKobo);
  const identifier = parsed.recipientIdentifier.trim().toLowerCase();
  const idempotencyKey = parsed.idempotencyKey || null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Idempotency guard against duplicate P2P transfer submissions
    if (idempotencyKey) {
      const [existingTx] = await conn.execute(
        'SELECT * FROM transactions WHERE idempotency_key = ? AND sender_user_id = ? LIMIT 1',
        [idempotencyKey, senderUserId]
      );
      if (existingTx.length > 0) {
        await conn.commit();
        return res.status(200).json({
          success: true,
          idempotentReplay: true,
          message: 'Transfer already processed.',
          data: {
            reference: existingTx[0].reference,
            amount: Number(existingTx[0].amount),
            balanceAfter: Number(existingTx[0].sender_balance_after),
          },
        });
      }
    }

    // Resolve recipient user & wallet ID
    const [recipientLookup] = await conn.execute(
      `SELECT u.id AS user_id, u.full_name, u.email, u.status, w.id AS wallet_id, w.account_number
       FROM users u
       INNER JOIN wallets w ON w.user_id = u.id
       WHERE LOWER(u.email) = ? OR w.account_number = ?
       LIMIT 1`,
      [identifier, identifier]
    );

    const recipientInfo = recipientLookup[0];
    if (!recipientInfo) {
      throw new AppError('Recipient wallet not found. Check the email or 10-digit account number.', 404, 'RECIPIENT_NOT_FOUND');
    }

    if (recipientInfo.user_id === senderUserId) {
      throw new AppError('Cannot transfer funds to your own wallet.', 400, 'SELF_TRANSFER_NOT_ALLOWED');
    }

    if (recipientInfo.status !== 'active') {
      throw new AppError('Recipient account is currently frozen and cannot receive transfers.', 400, 'RECIPIENT_RESTRICTED');
    }

    const [senderLookup] = await conn.execute(
      'SELECT id AS wallet_id FROM wallets WHERE user_id = ? LIMIT 1',
      [senderUserId]
    );
    if (!senderLookup[0]) {
      throw new AppError('Sender wallet not found.', 404, 'WALLET_NOT_FOUND');
    }

    const senderWalletId = senderLookup[0].wallet_id;
    const recipientWalletId = recipientInfo.wallet_id;

    // Deadlock-free locking: always lock wallet rows in ascending primary-key order
    const [lockedWallets] = await conn.execute(
      `SELECT id, user_id, account_number, currency, balance
       FROM wallets
       WHERE id IN (?, ?)
       ORDER BY id ASC
       FOR UPDATE`,
      [senderWalletId, recipientWalletId]
    );

    const senderWallet = lockedWallets.find((w) => w.id === senderWalletId);
    const recipientWallet = lockedWallets.find((w) => w.id === recipientWalletId);

    if (!senderWallet || !recipientWallet) {
      throw new AppError('Unable to acquire wallet locks for transfer.', 500, 'WALLET_LOCK_ERROR');
    }

    const senderBeforeKobo = toKobo(senderWallet.balance);
    if (senderBeforeKobo < amountKobo) {
      throw new AppError(
        `Insufficient wallet balance. Available: NGN ${fromKobo(senderBeforeKobo).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`,
        400,
        'INSUFFICIENT_FUNDS'
      );
    }

    const recipientBeforeKobo = toKobo(recipientWallet.balance);
    const senderAfterKobo = senderBeforeKobo - amountKobo;
    const recipientAfterKobo = recipientBeforeKobo + amountKobo;

    const senderBalanceBefore = fromKobo(senderBeforeKobo);
    const senderBalanceAfter = fromKobo(senderAfterKobo);
    const recipientBalanceBefore = fromKobo(recipientBeforeKobo);
    const recipientBalanceAfter = fromKobo(recipientAfterKobo);

    await conn.execute('UPDATE wallets SET balance = ? WHERE id = ?', [
      senderBalanceAfter,
      senderWallet.id,
    ]);
    await conn.execute('UPDATE wallets SET balance = ? WHERE id = ?', [
      recipientBalanceAfter,
      recipientWallet.id,
    ]);

    const reference = generateTxReference();
    const narration =
      parsed.narration || `P2P transfer to ${recipientInfo.full_name}`;

    await conn.execute(
      `INSERT INTO transactions
        (reference, idempotency_key, type, status, amount, currency, channel,
         sender_user_id, recipient_user_id,
         sender_balance_before, sender_balance_after,
         recipient_balance_before, recipient_balance_after, narration)
       VALUES (?, ?, 'transfer', 'completed', ?, ?, 'internal', ?, ?, ?, ?, ?, ?, ?)`,
      [
        reference,
        idempotencyKey,
        cleanAmount,
        senderWallet.currency,
        senderUserId,
        recipientInfo.user_id,
        senderBalanceBefore,
        senderBalanceAfter,
        recipientBalanceBefore,
        recipientBalanceAfter,
        narration,
      ]
    );

    await conn.commit();

    return res.status(201).json({
      success: true,
      message: `Transferred NGN ${cleanAmount.toLocaleString('en-NG', { minimumFractionDigits: 2 })} to ${recipientInfo.full_name}.`,
      data: {
        reference,
        type: 'transfer',
        amount: cleanAmount,
        currency: senderWallet.currency,
        recipient: {
          fullName: recipientInfo.full_name,
          email: recipientInfo.email,
          accountNumber: recipientInfo.account_number,
        },
        balanceBefore: senderBalanceBefore,
        balanceAfter: senderBalanceAfter,
        narration,
      },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = {
  formatUserTransaction,
  getWalletSummary,
  lookupRecipient,
  simulateDeposit,
  transferFunds,
};

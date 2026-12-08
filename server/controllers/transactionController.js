const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { formatUserTransaction } = require('./walletController');

const listMyTransactions = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  const offset = (page - 1) * limit;
  const filterType = String(req.query.type || 'all').toLowerCase();
  const search = String(req.query.search || '').trim();

  const conditions = [];
  const params = [];

  if (filterType === 'deposit') {
    conditions.push(`(t.type = 'deposit' AND t.recipient_user_id = ?)`);
    params.push(userId);
  } else if (filterType === 'transfer_in') {
    conditions.push(`(t.type = 'transfer' AND t.recipient_user_id = ?)`);
    params.push(userId);
  } else if (filterType === 'transfer_out') {
    conditions.push(`(t.type = 'transfer' AND t.sender_user_id = ?)`);
    params.push(userId);
  } else {
    conditions.push(`(t.sender_user_id = ? OR t.recipient_user_id = ?)`);
    params.push(userId, userId);
  }

  if (search) {
    const like = `%${search}%`;
    conditions.push(
      `(t.reference LIKE ? OR t.narration LIKE ? OR su.full_name LIKE ? OR ru.full_name LIKE ? OR su.email LIKE ? OR ru.email LIKE ?)`
    );
    params.push(like, like, like, like, like, like);
  }

  const whereSql = `WHERE ${conditions.join(' AND ')}`;

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM transactions t
     LEFT JOIN users su ON su.id = t.sender_user_id
     INNER JOIN users ru ON ru.id = t.recipient_user_id
     ${whereSql}`,
    params
  );

  const [rows] = await pool.execute(
    `SELECT t.*,
            su.full_name AS sender_name, su.email AS sender_email, sw.account_number AS sender_account,
            ru.full_name AS recipient_name, ru.email AS recipient_email, rw.account_number AS recipient_account
     FROM transactions t
     LEFT JOIN users su ON su.id = t.sender_user_id
     LEFT JOIN wallets sw ON sw.user_id = t.sender_user_id
     INNER JOIN users ru ON ru.id = t.recipient_user_id
     LEFT JOIN wallets rw ON rw.user_id = t.recipient_user_id
     ${whereSql}
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params
  );

  const total = Number(countRows[0]?.total || 0);

  return res.json({
    success: true,
    data: {
      transactions: rows.map((row) => formatUserTransaction(row, userId)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

const getTransactionDetails = asyncHandler(async (req, res) => {
  const reference = String(req.params.reference || '').trim();

  const [rows] = await pool.execute(
    `SELECT t.*,
            su.full_name AS sender_name, su.email AS sender_email, sw.account_number AS sender_account,
            ru.full_name AS recipient_name, ru.email AS recipient_email, rw.account_number AS recipient_account
     FROM transactions t
     LEFT JOIN users su ON su.id = t.sender_user_id
     LEFT JOIN wallets sw ON sw.user_id = t.sender_user_id
     INNER JOIN users ru ON ru.id = t.recipient_user_id
     LEFT JOIN wallets rw ON rw.user_id = t.recipient_user_id
     WHERE t.reference = ?
     LIMIT 1`,
    [reference]
  );

  const tx = rows[0];
  if (!tx) {
    throw new AppError('Transaction record not found.', 404, 'TRANSACTION_NOT_FOUND');
  }

  const isParticipant =
    tx.sender_user_id === req.user.id || tx.recipient_user_id === req.user.id;

  if (!isParticipant && req.user.role !== 'admin') {
    throw new AppError('You do not have permission to view this transaction.', 403, 'FORBIDDEN');
  }

  const viewerPerspective = isParticipant
    ? formatUserTransaction(tx, req.user.id)
    : null;

  return res.json({
    success: true,
    data: {
      transaction: {
        id: tx.id,
        reference: tx.reference,
        idempotencyKey: tx.idempotency_key,
        type: tx.type,
        status: tx.status,
        amount: Number(tx.amount),
        currency: tx.currency,
        channel: tx.channel,
        narration: tx.narration,
        createdAt: tx.created_at,
        direction: viewerPerspective?.direction || (tx.type === 'deposit' ? 'credit' : 'transfer'),
        sender: tx.sender_user_id
          ? {
              userId: tx.sender_user_id,
              fullName: tx.sender_name,
              email: tx.sender_email,
              accountNumber: tx.sender_account,
              balanceBefore:
                req.user.role === 'admin' || tx.sender_user_id === req.user.id
                  ? Number(tx.sender_balance_before)
                  : undefined,
              balanceAfter:
                req.user.role === 'admin' || tx.sender_user_id === req.user.id
                  ? Number(tx.sender_balance_after)
                  : undefined,
            }
          : null,
        recipient: {
          userId: tx.recipient_user_id,
          fullName: tx.recipient_name,
          email: tx.recipient_email,
          accountNumber: tx.recipient_account,
          balanceBefore:
            req.user.role === 'admin' || tx.recipient_user_id === req.user.id
              ? Number(tx.recipient_balance_before)
              : undefined,
          balanceAfter:
            req.user.role === 'admin' || tx.recipient_user_id === req.user.id
              ? Number(tx.recipient_balance_after)
              : undefined,
        },
      },
    },
  });
});

module.exports = {
  listMyTransactions,
  getTransactionDetails,
};

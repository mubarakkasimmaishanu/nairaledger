const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { updateUserStatusSchema } = require('../validators/schemas');

const getOverview = asyncHandler(async (_req, res) => {
  const [[userMetrics]] = await pool.execute(
    `SELECT
       COUNT(*) AS total_users,
       COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS active_users,
       COALESCE(SUM(CASE WHEN status = 'frozen' THEN 1 ELSE 0 END), 0) AS frozen_users
     FROM users`
  );

  const [[walletMetrics]] = await pool.execute(
    `SELECT COALESCE(SUM(balance), 0) AS total_liquidity FROM wallets`
  );

  const [[txMetrics]] = await pool.execute(
    `SELECT
       COUNT(*) AS total_transactions,
       COALESCE(SUM(CASE WHEN type = 'deposit' AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_deposit_volume,
       COALESCE(SUM(CASE WHEN type = 'transfer' AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_transfer_volume,
       COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) AS total_gross_volume
     FROM transactions`
  );

  const [auditRows] = await pool.execute(
    `SELECT a.id, a.action, a.reason, a.created_at,
            au.full_name AS admin_name, tu.full_name AS target_name, tu.email AS target_email
     FROM admin_audit_logs a
     INNER JOIN users au ON au.id = a.admin_user_id
     INNER JOIN users tu ON tu.id = a.target_user_id
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT 8`
  );

  return res.json({
    success: true,
    data: {
      metrics: {
        totalUsers: Number(userMetrics.total_users || 0),
        activeUsers: Number(userMetrics.active_users || 0),
        frozenUsers: Number(userMetrics.frozen_users || 0),
        totalLiquidity: Number(walletMetrics.total_liquidity || 0),
        totalTransactions: Number(txMetrics.total_transactions || 0),
        totalDepositVolume: Number(txMetrics.total_deposit_volume || 0),
        totalTransferVolume: Number(txMetrics.total_transfer_volume || 0),
        totalGrossVolume: Number(txMetrics.total_gross_volume || 0),
      },
      recentAuditLogs: auditRows.map((log) => ({
        id: log.id,
        action: log.action,
        reason: log.reason,
        adminName: log.admin_name,
        targetName: log.target_name,
        targetEmail: log.target_email,
        createdAt: log.created_at,
      })),
    },
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim();
  const statusFilter = String(req.query.status || 'all').toLowerCase();

  const conditions = [];
  const params = [];

  if (statusFilter === 'active' || statusFilter === 'frozen') {
    conditions.push('u.status = ?');
    params.push(statusFilter);
  }

  if (search) {
    const like = `%${search}%`;
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR w.account_number LIKE ?)');
    params.push(like, like, like);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM users u
     LEFT JOIN wallets w ON w.user_id = u.id
     ${whereSql}`,
    params
  );

  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, u.email, u.role, u.status, u.created_at,
            w.account_number, w.currency, w.balance,
            (SELECT COUNT(*) FROM transactions t WHERE t.sender_user_id = u.id OR t.recipient_user_id = u.id) AS transaction_count
     FROM users u
     LEFT JOIN wallets w ON w.user_id = u.id
     ${whereSql}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params
  );

  const total = Number(countRows[0]?.total || 0);

  return res.json({
    success: true,
    data: {
      users: rows.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        role: row.role,
        status: row.status,
        accountNumber: row.account_number,
        currency: row.currency || 'NGN',
        balance: Number(row.balance || 0),
        transactionCount: Number(row.transaction_count || 0),
        createdAt: row.created_at,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const targetUserId = Number(req.params.id);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    throw new AppError('Invalid user ID.', 400, 'INVALID_USER_ID');
  }

  if (targetUserId === req.user.id) {
    throw new AppError('You cannot modify your own administrator account status.', 400, 'SELF_ACTION_BLOCKED');
  }

  const { status, reason } = updateUserStatusSchema.parse(req.body);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [targetRows] = await conn.execute(
      'SELECT id, full_name, email, role, status FROM users WHERE id = ? FOR UPDATE',
      [targetUserId]
    );
    const target = targetRows[0];
    if (!target) {
      throw new AppError('Target user not found.', 404, 'USER_NOT_FOUND');
    }

    await conn.execute('UPDATE users SET status = ? WHERE id = ?', [status, targetUserId]);
    await conn.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, target_user_id, action, reason)
       VALUES (?, ?, ?, ?)`,
      [
        req.user.id,
        targetUserId,
        status === 'frozen' ? 'FREEZE_USER' : 'ACTIVATE_USER',
        reason || `Account set to ${status} by administrator`,
      ]
    );

    await conn.commit();

    return res.json({
      success: true,
      message: `${target.full_name}'s account is now ${status}.`,
      data: {
        id: target.id,
        fullName: target.full_name,
        email: target.email,
        status,
      },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

const listAllTransactions = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const offset = (page - 1) * limit;
  const filterType = String(req.query.type || 'all').toLowerCase();
  const search = String(req.query.search || '').trim();

  const conditions = [];
  const params = [];

  if (filterType === 'deposit' || filterType === 'transfer') {
    conditions.push('t.type = ?');
    params.push(filterType);
  }

  if (search) {
    const like = `%${search}%`;
    conditions.push(
      `(t.reference LIKE ? OR t.narration LIKE ? OR su.full_name LIKE ? OR ru.full_name LIKE ? OR su.email LIKE ? OR ru.email LIKE ?)`
    );
    params.push(like, like, like, like, like, like);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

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
      transactions: rows.map((tx) => ({
        id: tx.id,
        reference: tx.reference,
        type: tx.type,
        status: tx.status,
        amount: Number(tx.amount),
        currency: tx.currency,
        channel: tx.channel,
        narration: tx.narration,
        sender: tx.sender_user_id
          ? {
              id: tx.sender_user_id,
              fullName: tx.sender_name,
              email: tx.sender_email,
              accountNumber: tx.sender_account,
            }
          : null,
        recipient: {
          id: tx.recipient_user_id,
          fullName: tx.recipient_name,
          email: tx.recipient_email,
          accountNumber: tx.recipient_account,
        },
        createdAt: tx.created_at,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

module.exports = {
  getOverview,
  listUsers,
  updateUserStatus,
  listAllTransactions,
};

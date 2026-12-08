import React, { useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest, formatCurrency, formatDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { IconSearch, IconStarMark } from './Icons';
import TransactionDetailModal from './TransactionDetailModal';

export default function AdminDashboard({ activeTab, onToast }) {
  const { user: currentAdmin } = useAuth();
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  const [metrics, setMetrics] = useState(null);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');

  const [transactions, setTransactions] = useState([]);
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);
  const [selectedRef, setSelectedRef] = useState(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const userParams = new URLSearchParams({ status: userStatusFilter, limit: '40' });
      if (userSearch.trim()) userParams.set('search', userSearch.trim());

      const txParams = new URLSearchParams({ type: txTypeFilter, limit: '40' });
      if (txSearch.trim()) txParams.set('search', txSearch.trim());

      const [overviewRes, usersRes, txRes] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest(`/admin/users?${userParams.toString()}`),
        apiRequest(`/admin/transactions?${txParams.toString()}`),
      ]);

      setMetrics(overviewRes.data.metrics);
      setUsers(usersRes.data.users || []);
      setTransactions(txRes.data.transactions || []);
    } catch (err) {
      onToastRef.current?.(err.message || 'Unable to load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [userStatusFilter, userSearch, txTypeFilter, txSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAdminData();
    }, 240);
    return () => clearTimeout(timer);
  }, [loadAdminData]);

  const toggleUserStatus = async (targetUser) => {
    const nextStatus = targetUser.status === 'active' ? 'frozen' : 'active';
    setTogglingId(targetUser.id);
    try {
      const res = await apiRequest(`/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      onToastRef.current?.(res.message, 'success');
      loadAdminData();
    } catch (err) {
      onToastRef.current?.(err.message || 'Could not update user status.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="stack-lg">
      {/* Single Unified Admin Overview Card */}
      <section className="wallet-hero-card" aria-label="Platform summary">
        <IconStarMark />

        <div className="wallet-card-top">
          <span className="currency-badge">
            <span className="ng-dot" aria-hidden="true" />
            Platform Overview
          </span>
          <div className="acct-meta">
            <div className="acct-meta-label">Registered Users</div>
            <div className="num" style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--forest)' }}>
              {metrics?.totalUsers ?? 0} ({metrics?.activeUsers ?? 0} active)
            </div>
          </div>
        </div>

        <div className="wallet-balance-section">
          <div className="wallet-caption-row">
            <span className="stat-caption">Total Wallet Balances</span>
            <span className="white-count-pill num">
              {metrics?.totalTransactions ?? 0} transactions
            </span>
          </div>
          <div className="wallet-balance-row">
            <div className="wallet-balance num">
              {formatCurrency(metrics?.totalLiquidity || 0)}
            </div>
          </div>
        </div>

        <div className="lime-inner-grid">
          <div className="lime-glass-box">
            <div className="lime-glass-label">Total Deposits</div>
            <div className="lime-glass-val num">
              {formatCurrency(metrics?.totalDepositVolume || 0)}
            </div>
          </div>
          <div className="lime-glass-box">
            <div className="lime-glass-label">Total Transfers</div>
            <div className="lime-glass-val num">
              {formatCurrency(metrics?.totalTransferVolume || 0)}
            </div>
          </div>
        </div>
      </section>

      {activeTab === 'users' ? (
        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title">Manage Users</h2>
              <p className="section-sub">View user balances and activate or freeze accounts.</p>
            </div>
          </div>

          <div className="list-toolbar">
            <div className="filter-pills">
              {['all', 'active', 'frozen'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`filter-pill ${userStatusFilter === st ? 'active' : ''}`}
                  style={{ textTransform: 'capitalize' }}
                  onClick={() => setUserStatusFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="search-box">
              <IconSearch />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search user, email, account #..."
              />
            </div>
          </div>

          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Account #</th>
                  <th style={{ textAlign: 'right' }}>Balance</th>
                  <th className="hide-mobile" style={{ textAlign: 'right' }}>
                    Transactions
                  </th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && !loading && (
                  <tr>
                    <td
                      colSpan={6}
                      style={{ padding: '2.25rem', textAlign: 'center', color: 'var(--muted)' }}
                    >
                      No users found.
                    </td>
                  </tr>
                )}

                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                      <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{u.email}</div>
                    </td>
                    <td className="mono" style={{ fontSize: '12.5px' }}>
                      {u.accountNumber || '—'}
                    </td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatCurrency(u.balance, u.currency)}
                    </td>
                    <td
                      className="hide-mobile num"
                      style={{ textAlign: 'right', color: 'var(--muted)' }}
                    >
                      {u.transactionCount}
                    </td>
                    <td>
                      <span
                        className={`badge-pill ${
                          u.status === 'active' ? 'badge-active' : 'badge-frozen'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {u.id === currentAdmin?.id ? (
                        <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Admin</span>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingId === u.id}
                          onClick={() => toggleUserStatus(u)}
                          className="card-chip-btn"
                          style={
                            u.status === 'active'
                              ? { color: 'var(--debit)' }
                              : { background: 'var(--lime)', borderColor: 'transparent' }
                          }
                        >
                          {togglingId === u.id
                            ? 'Updating...'
                            : u.status === 'active'
                              ? 'Freeze'
                              : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title">Monitor Transactions</h2>
              <p className="section-sub">Select any transaction to inspect full details.</p>
            </div>
          </div>

          <div className="list-toolbar">
            <div className="filter-pills">
              {[
                { id: 'all', label: 'All' },
                { id: 'deposit', label: 'Deposits' },
                { id: 'transfer', label: 'Transfers' },
              ].map((tp) => (
                <button
                  key={tp.id}
                  type="button"
                  className={`filter-pill ${txTypeFilter === tp.id ? 'active' : ''}`}
                  onClick={() => setTxTypeFilter(tp.id)}
                >
                  {tp.label}
                </button>
              ))}
            </div>

            <div className="search-box">
              <IconSearch />
              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search reference, sender, recipient..."
              />
            </div>
          </div>

          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Type</th>
                  <th>Sender &rarr; Recipient</th>
                  <th className="hide-mobile">Date</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 && !loading && (
                  <tr>
                    <td
                      colSpan={5}
                      style={{ padding: '2.25rem', textAlign: 'center', color: 'var(--muted)' }}
                    >
                      No transactions found.
                    </td>
                  </tr>
                )}

                {transactions.map((tx) => (
                  <tr
                    key={tx.reference}
                    className="row-hover"
                    onClick={() => setSelectedRef(tx.reference)}
                  >
                    <td className="mono" style={{ fontSize: '12px', fontWeight: 600 }}>
                      {tx.reference}
                    </td>
                    <td>
                      <span
                        className="badge-pill"
                        style={
                          tx.type === 'deposit'
                            ? { background: 'var(--lime-soft)', color: 'var(--forest)' }
                            : { background: 'var(--soft)', color: 'var(--ink)' }
                        }
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {tx.sender ? tx.sender.fullName : 'Deposit Simulation'} &rarr;{' '}
                        {tx.recipient.fullName}
                      </div>
                      {tx.narration && (
                        <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                          {tx.narration}
                        </div>
                      )}
                    </td>
                    <td
                      className="hide-mobile"
                      style={{ fontSize: '12.5px', color: 'var(--muted)' }}
                    >
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatCurrency(tx.amount, tx.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selectedRef && (
        <TransactionDetailModal
          reference={selectedRef}
          onClose={() => setSelectedRef(null)}
        />
      )}
    </div>
  );
}

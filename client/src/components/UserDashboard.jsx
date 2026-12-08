import React, { useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest, formatCurrency, formatDateTime } from '../lib/api';
import {
  IconEye,
  IconCopy,
  IconTransfer,
  IconDeposit,
  IconSearch,
  IconStarMark,
} from './Icons';
import DepositModal from './DepositModal';
import TransferModal from './TransferModal';
import TransactionDetailModal from './TransactionDetailModal';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'deposit', label: 'Deposits' },
  { id: 'transfer_in', label: 'Received' },
  { id: 'transfer_out', label: 'Sent' },
];

export default function UserDashboard({ onToast }) {
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  const [walletData, setWalletData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filterType, setFilterType] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [hideBalance, setHideBalance] = useState(false);
  const [copiedAcct, setCopiedAcct] = useState(false);

  const [showDeposit, setShowDeposit] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [selectedRef, setSelectedRef] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(timer);
  }, [search]);

  const loadData = useCallback(
    async (pageToLoad = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(pageToLoad),
          limit: '10',
          type: filterType,
        });
        if (debouncedSearch) params.set('search', debouncedSearch);

        const [summaryRes, txRes] = await Promise.all([
          apiRequest('/wallet/summary'),
          apiRequest(`/transactions?${params.toString()}`),
        ]);

        setWalletData(summaryRes.data.wallet);
        setSummary(summaryRes.data.summary);
        setTransactions(txRes.data.transactions || []);
        setPagination(txRes.data.pagination);
      } catch (err) {
        onToastRef.current?.(err.message || 'Unable to load wallet.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [filterType, debouncedSearch]
  );

  useEffect(() => {
    loadData(page);
  }, [loadData, page]);

  const copyAccountNumber = () => {
    if (!walletData?.accountNumber) return;
    navigator.clipboard.writeText(walletData.accountNumber);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 1500);
  };

  const maskValue = (val) => (hideBalance ? '₦ ••••••' : val);

  return (
    <div className="stack-lg">
      {/* Single Unified Wallet Stat Card (Lime Design + Balance + Summaries + Actions) */}
      <section className="wallet-hero-card" aria-label="Wallet balance and summary">
        <IconStarMark />

        <div className="wallet-card-top">
          <span className="currency-badge">
            <span className="ng-dot" aria-hidden="true" />
            NGN Wallet
          </span>

          {walletData?.accountNumber && (
            <div className="acct-meta">
              <div className="acct-meta-label">Account Number</div>
              <button
                type="button"
                className="acct-copy-btn num"
                onClick={copyAccountNumber}
                title="Copy account number"
              >
                <span>{walletData.accountNumber}</span>
                <IconCopy />
                {copiedAcct && <span style={{ fontSize: '11px' }}>Copied</span>}
              </button>
            </div>
          )}
        </div>

        <div className="wallet-balance-section">
          <div className="wallet-caption-row">
            <span className="stat-caption">Active Balance</span>
            <span className="white-count-pill num">
              {summary?.transactionCount ?? 0} transactions
            </span>
          </div>
          <div className="wallet-balance-row">
            <div className="wallet-balance num">
              {maskValue(
                walletData
                  ? formatCurrency(walletData.balance, walletData.currency)
                  : '₦0.00'
              )}
            </div>
            <button
              type="button"
              className="eye-btn"
              onClick={() => setHideBalance((v) => !v)}
              aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
            >
              <IconEye off={hideBalance} />
            </button>
          </div>
        </div>

        <div className="lime-inner-grid">
          <div className="lime-glass-box">
            <div className="lime-glass-label">Total Inflow</div>
            <div className="lime-glass-val num">
              {maskValue(formatCurrency(summary?.totalInflow || 0))}
            </div>
          </div>
          <div className="lime-glass-box">
            <div className="lime-glass-label">Transferred Out</div>
            <div className="lime-glass-val num">
              {maskValue(formatCurrency(summary?.totalOutflow || 0))}
            </div>
          </div>
        </div>

        <div className="wallet-actions">
          <button
            type="button"
            className="btn-forest"
            onClick={() => setShowTransfer(true)}
          >
            <IconTransfer />
            Transfer Balance
          </button>
          <button
            type="button"
            className="btn-white-pill"
            onClick={() => setShowDeposit(true)}
          >
            <IconDeposit />
            Deposit
          </button>
        </div>
      </section>

      {/* Recent Transactions & Transaction History */}
      <section className="card" aria-label="Recent transactions">
        <div className="section-head">
          <div>
            <h2 className="section-title">Recent Transactions</h2>
            <p className="section-sub">Select any transaction to view full details.</p>
          </div>
        </div>

        <div className="list-toolbar">
          <div className="filter-pills" role="tablist">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`filter-pill ${filterType === f.id ? 'active' : ''}`}
                onClick={() => {
                  setFilterType(f.id);
                  setPage(1);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="search-box">
            <IconSearch />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference or name..."
            />
          </div>
        </div>

        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Description</th>
                <th className="hide-mobile">Reference</th>
                <th className="hide-mobile">Date</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
                <th className="hide-mobile" style={{ textAlign: 'right' }}>
                  Balance
                </th>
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

              {transactions.map((tx) => {
                const isCredit = tx.direction === 'credit';
                return (
                  <tr
                    key={tx.reference}
                    className="row-hover"
                    onClick={() => setSelectedRef(tx.reference)}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{tx.narration}</div>
                      <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                        {tx.counterparty?.name}
                        {tx.counterparty?.accountNumber
                          ? ` • ${tx.counterparty.accountNumber}`
                          : ''}
                      </div>
                    </td>
                    <td
                      className="hide-mobile mono"
                      style={{ fontSize: '12px', color: 'var(--muted)' }}
                    >
                      {tx.reference}
                    </td>
                    <td
                      className="hide-mobile"
                      style={{ fontSize: '12.5px', color: 'var(--muted)' }}
                    >
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td
                      className={`num tx-amt ${isCredit ? 'credit' : 'debit'}`}
                      style={{ textAlign: 'right' }}
                    >
                      {isCredit ? '+' : '-'}
                      {formatCurrency(tx.amount, tx.currency)}
                    </td>
                    <td
                      className="hide-mobile num"
                      style={{ textAlign: 'right', color: 'var(--muted)' }}
                    >
                      {formatCurrency(tx.balanceAfter, tx.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="pagination-row">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                className="card-chip-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="card-chip-btn"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {showDeposit && (
        <DepositModal
          onClose={() => setShowDeposit(false)}
          onSuccess={(msg) => {
            setShowDeposit(false);
            onToast?.(msg, 'success');
            setPage(1);
            loadData(1);
          }}
        />
      )}

      {showTransfer && (
        <TransferModal
          availableBalance={walletData?.balance || 0}
          onClose={() => setShowTransfer(false)}
          onSuccess={(msg) => {
            setShowTransfer(false);
            onToast?.(msg, 'success');
            setPage(1);
            loadData(1);
          }}
        />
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

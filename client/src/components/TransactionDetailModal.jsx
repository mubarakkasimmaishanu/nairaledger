import React, { useEffect, useState } from 'react';
import { apiRequest, formatCurrency, formatDateTime } from '../lib/api';

export default function TransactionDetailModal({ reference, onClose }) {
  const [tx, setTx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest(`/transactions/${encodeURIComponent(reference)}`);
        if (active) setTx(res.data.transaction);
      } catch (err) {
        if (active) setError(err.message || 'Could not load transaction details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [reference]);

  const copyRef = () => {
    if (!tx?.reference) return;
    navigator.clipboard.writeText(tx.reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 className="modal-title">Transaction Details</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        {loading && (
          <p style={{ padding: '1.5rem 0', color: 'var(--muted)', textAlign: 'center' }}>
            Loading transaction...
          </p>
        )}

        {error && <div className="error-box">{error}</div>}

        {tx && !loading && (
          <>
            <div className="receipt-banner">
              <div style={{ fontSize: '12px', fontWeight: 600, opacity: 0.8, textTransform: 'capitalize' }}>
                {tx.type} • {tx.status}
              </div>
              <div
                className="num"
                style={{
                  fontSize: '1.9rem',
                  fontWeight: 700,
                  letterSpacing: '-0.03em',
                  marginTop: '0.2rem',
                }}
              >
                {formatCurrency(tx.amount, tx.currency)}
              </div>
              <div style={{ fontSize: '12px', opacity: 0.82, marginTop: '0.25rem' }}>
                {formatDateTime(tx.createdAt)}
              </div>
            </div>

            <div className="detail-rows">
              <div className="detail-row">
                <span className="detail-label">Reference</span>
                <button
                  type="button"
                  onClick={copyRef}
                  className="card-chip-btn mono"
                  style={{ padding: '0.2rem 0.65rem' }}
                >
                  {tx.reference} {copied ? '✓' : 'Copy'}
                </button>
              </div>

              <div className="detail-row">
                <span className="detail-label">Channel</span>
                <span className="detail-value" style={{ textTransform: 'capitalize' }}>
                  {tx.channel.replace('_', ' ')}
                </span>
              </div>

              <div className="detail-row">
                <span className="detail-label">Sender</span>
                <div className="detail-value">
                  {tx.sender ? (
                    <>
                      <div>{tx.sender.fullName}</div>
                      <div className="mono" style={{ fontSize: '11.5px', color: 'var(--muted)', fontWeight: 500 }}>
                        {tx.sender.accountNumber}
                      </div>
                      {tx.sender.balanceAfter !== undefined && (
                        <div className="num" style={{ fontSize: '11.5px', color: 'var(--muted)', fontWeight: 500 }}>
                          {formatCurrency(tx.sender.balanceBefore)} &rarr; {formatCurrency(tx.sender.balanceAfter)}
                        </div>
                      )}
                    </>
                  ) : (
                    <span>Deposit Simulation</span>
                  )}
                </div>
              </div>

              <div className="detail-row">
                <span className="detail-label">Recipient</span>
                <div className="detail-value">
                  <div>{tx.recipient.fullName}</div>
                  <div className="mono" style={{ fontSize: '11.5px', color: 'var(--muted)', fontWeight: 500 }}>
                    {tx.recipient.accountNumber}
                  </div>
                  {tx.recipient.balanceAfter !== undefined && (
                    <div className="num" style={{ fontSize: '11.5px', color: 'var(--credit)', fontWeight: 600 }}>
                      {formatCurrency(tx.recipient.balanceBefore)} &rarr; {formatCurrency(tx.recipient.balanceAfter)}
                    </div>
                  )}
                </div>
              </div>

              <div className="detail-row">
                <span className="detail-label">Description</span>
                <span className="detail-value">{tx.narration || '—'}</span>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-forest"
                style={{ width: '100%' }}
                onClick={onClose}
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

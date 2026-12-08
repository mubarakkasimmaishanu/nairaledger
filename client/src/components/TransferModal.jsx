import React, { useState, useEffect } from 'react';
import { apiRequest, createIdempotencyKey, formatCurrency } from '../lib/api';

export default function TransferModal({ availableBalance, onClose, onSuccess }) {
  const [recipientIdentifier, setRecipientIdentifier] = useState('');
  const [verifiedRecipient, setVerifiedRecipient] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookingUp, setLookingUp] = useState(false);

  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [idempotencyKey] = useState(() => createIdempotencyKey('trf'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const trimmed = recipientIdentifier.trim();
    setVerifiedRecipient(null);
    setLookupError('');

    const isAccountOrEmail =
      /^\d{10}$/.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    if (!isAccountOrEmail) return undefined;

    const timer = setTimeout(async () => {
      setLookingUp(true);
      try {
        const res = await apiRequest(
          `/wallet/lookup?identifier=${encodeURIComponent(trimmed)}`
        );
        setVerifiedRecipient(res.data.recipient);
      } catch (err) {
        setLookupError(err.message || 'Recipient not found.');
      } finally {
        setLookingUp(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [recipientIdentifier]);

  const parsedAmount = Number(amount || 0);
  const exceedsBalance = parsedAmount > availableBalance;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/wallet/transfer', {
        method: 'POST',
        idempotencyKey,
        body: {
          recipientIdentifier: recipientIdentifier.trim(),
          amount: parsedAmount,
          narration: narration.trim() || undefined,
        },
      });
      onSuccess(res.message || 'Transfer sent.');
    } catch (err) {
      setError(err.message || 'Transfer failed.');
    } finally {
      setSubmitting(false);
    }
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
          <h2 className="modal-title">Transfer Balance</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        {error && (
          <div className="error-box" style={{ marginTop: 0, marginBottom: '0.85rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-fields" style={{ marginTop: 0 }}>
            <div className="field-group">
              <label htmlFor="transfer-recipient">
                <span>Recipient Account # or Email</span>
              </label>
              <input
                id="transfer-recipient"
                type="text"
                required
                className="field-input"
                value={recipientIdentifier}
                onChange={(e) => setRecipientIdentifier(e.target.value)}
                placeholder="e.g. 2093847561 or email"
              />
              {lookingUp && (
                <div style={{ marginTop: '0.35rem', fontSize: '12px', color: 'var(--muted)' }}>
                  Checking account...
                </div>
              )}
              {verifiedRecipient && (
                <div className="verified-pill-box">
                  <strong>{verifiedRecipient.fullName}</strong>
                  <span className="mono">{verifiedRecipient.accountNumber}</span>
                </div>
              )}
              {lookupError && !lookingUp && (
                <div style={{ marginTop: '0.35rem', fontSize: '12px', color: 'var(--debit)' }}>
                  {lookupError}
                </div>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="transfer-amount">
                <span>Amount (NGN)</span>
                <span className="num" style={{ color: 'var(--muted)', fontWeight: 500 }}>
                  Balance: {formatCurrency(availableBalance)}
                </span>
              </label>
              <input
                id="transfer-amount"
                type="number"
                step="0.01"
                min="100"
                max="10000000"
                required
                className="field-input big-num num"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
              />
              {parsedAmount > 0 && (
                <div
                  className="num"
                  style={{
                    marginTop: '0.35rem',
                    fontSize: '12px',
                    color: exceedsBalance ? 'var(--debit)' : 'var(--muted)',
                  }}
                >
                  {exceedsBalance
                    ? 'Amount exceeds available balance.'
                    : `Remaining after transfer: ${formatCurrency(availableBalance - parsedAmount)}`}
                </div>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="transfer-note">Description (Optional)</label>
              <input
                id="transfer-note"
                type="text"
                maxLength={200}
                className="field-input"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="What is this transfer for?"
              />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-outline-pill" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || exceedsBalance || Boolean(lookupError)}
              className="btn-forest"
            >
              {submitting
                ? 'Sending...'
                : `Send ${parsedAmount > 0 ? formatCurrency(parsedAmount) : 'Transfer'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

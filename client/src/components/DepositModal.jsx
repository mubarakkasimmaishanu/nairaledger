import React, { useState, useEffect } from 'react';
import { apiRequest, createIdempotencyKey, formatCurrency } from '../lib/api';

const PRESETS = [5000, 25000, 50000, 100000];

export default function DepositModal({ onClose, onSuccess }) {
  const [amount, setAmount] = useState('25000');
  const [channel, setChannel] = useState('bank_transfer');
  const [narration, setNarration] = useState('');
  const [idempotencyKey] = useState(() => createIdempotencyKey('dep'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/wallet/deposit', {
        method: 'POST',
        idempotencyKey,
        body: {
          amount: Number(amount),
          channel,
          narration: narration.trim() || undefined,
        },
      });
      onSuccess(res.message || 'Deposit added to wallet.');
    } catch (err) {
      setError(err.message || 'Deposit failed.');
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
          <h2 className="modal-title">Deposit Simulation</h2>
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
              <label htmlFor="deposit-amount">Amount (NGN)</label>
              <input
                id="deposit-amount"
                type="number"
                step="0.01"
                min="100"
                max="10000000"
                required
                className="field-input big-num num"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <div className="preset-pills">
                {PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`preset-pill num ${Number(amount) === val ? 'active' : ''}`}
                    onClick={() => setAmount(String(val))}
                  >
                    {formatCurrency(val)}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="deposit-channel">Payment Method</label>
              <select
                id="deposit-channel"
                className="field-input"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Debit Card</option>
                <option value="ussd">USSD</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="deposit-note">Note (Optional)</label>
              <input
                id="deposit-note"
                type="text"
                maxLength={200}
                className="field-input"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="e.g. Wallet funding"
              />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-outline-pill" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-forest">
              {submitting
                ? 'Processing...'
                : `Deposit ${Number(amount) > 0 ? formatCurrency(amount) : ''}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

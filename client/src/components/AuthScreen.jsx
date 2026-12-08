import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(fullName, email, password);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickSignIn = async (demoEmail, demoPassword) => {
    setError('');
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
    setSubmitting(true);
    try {
      await login(demoEmail, demoPassword);
    } catch (err) {
      setError(err.message || 'Sign in failed. Ensure MySQL is running and seeded.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-panel">
        <div className="auth-brand-pill">Pantera Wallet</div>

        <h1 className="auth-heading">
          {mode === 'login' ? 'Welcome back' : 'Create your account'}
        </h1>
        <p className="auth-desc">
          {mode === 'login'
            ? 'Sign in to manage your wallet, transfers, and transactions.'
            : 'Register to open a personal NGN wallet account.'}
        </p>

        <div className="mode-switch" role="tablist">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-fields">
          {mode === 'register' && (
            <div className="field-group">
              <label htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                className="field-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mubarak Kasim"
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              className="field-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>

          <div className="field-group">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="field-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Min 8 characters (letter + number)' : '••••••••'}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-forest"
            style={{ width: '100%', marginTop: '0.35rem', paddingBlock: '0.78rem' }}
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="demo-strip">
          <span style={{ fontSize: '11.5px', color: 'var(--muted)', marginRight: '0.2rem' }}>
            Demo:
          </span>
          <button
            type="button"
            disabled={submitting}
            className="demo-chip"
            onClick={() => quickSignIn('mubarak@pantera.demo', 'User@1234')}
          >
            User 1
          </button>
          <button
            type="button"
            disabled={submitting}
            className="demo-chip"
            onClick={() => quickSignIn('amina@pantera.demo', 'User@1234')}
          >
            User 2
          </button>
          <button
            type="button"
            disabled={submitting}
            className="demo-chip"
            onClick={() => quickSignIn('admin@pantera.demo', 'Admin@1234')}
          >
            Admin
          </button>
        </div>
      </div>
    </div>
  );
}

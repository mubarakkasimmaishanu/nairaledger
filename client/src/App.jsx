import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import AuthScreen from './components/AuthScreen';
import UserDashboard from './components/UserDashboard';
import AdminDashboard from './components/AdminDashboard';

function getFirstName(fullName = '') {
  return fullName.trim().split(/\s+/)[0] || 'User';
}

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function Shell() {
  const { user, loading, logout } = useAuth();
  const [adminTab, setAdminTab] = useState('users');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    setAdminTab('users');
  }, [user?.id, user?.role]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3400);
  }, []);

  if (loading) {
    return (
      <div className="auth-screen" style={{ color: 'var(--muted)' }}>
        Loading...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const isAdmin = user.role === 'admin';

  return (
    <div className="app-shell">
      <div className="app-frame">
        <header className="topbar">
          <div className="greeting-group">
            <span className="avatar-circle">{getInitials(user.fullName)}</span>
            <div>
              <h1 className="greeting-text">Hello, {getFirstName(user.fullName)}</h1>
              <div className="greeting-sub">
                {isAdmin ? 'Admin Dashboard' : user.email}
              </div>
            </div>
          </div>

          {isAdmin && (
            <nav className="nav-pills" aria-label="Admin navigation">
              <button
                type="button"
                className={`nav-pill ${adminTab === 'users' ? 'active' : ''}`}
                onClick={() => setAdminTab('users')}
              >
                Manage Users
              </button>
              <button
                type="button"
                className={`nav-pill ${adminTab === 'transactions' ? 'active' : ''}`}
                onClick={() => setAdminTab('transactions')}
              >
                Transactions
              </button>
            </nav>
          )}

          <button type="button" className="btn-outline-pill" onClick={logout}>
            Sign Out
          </button>
        </header>

        <main>
          {isAdmin ? (
            <AdminDashboard activeTab={adminTab} onToast={showToast} />
          ) : (
            <UserDashboard onToast={showToast} />
          )}
        </main>
      </div>

      {toast && (
        <div
          className={`toast-pill ${toast.type === 'error' ? 'error' : ''}`}
          role="status"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}

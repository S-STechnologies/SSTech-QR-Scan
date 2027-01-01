import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, QrCode } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/items';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Please enter both username and password.');
      return;
    }
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-pink-400 to-pink-600 text-white shadow-[0_8px_24px_rgba(236,72,153,0.32)]">
          <QrCode className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">SSTECHNOLOGIES</h1>
        <p className="mt-1 text-sm text-gray-500">Inventory &amp; QR Code Management</p>
      </div>

      <div className="sst-card p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-gray-800">
          <Lock className="h-4 w-4 text-pink-500" />
          <span>Admin Sign In</span>
        </div>

        {error && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="sst-label">Username</label>
            <input
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="sst-input"
              placeholder="Enter username"
            />
          </div>

          <div>
            <label className="sst-label">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="sst-input pr-10"
                placeholder="Enter password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 rounded-lg p-0.5 text-gray-400 transition hover:text-pink-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="sst-btn-primary w-full py-2.5">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p className="mt-5 text-center text-[11px] text-gray-500">
          Login: <span className="font-mono font-semibold text-pink-600">SSTech</span> /{' '}
          <span className="font-mono font-semibold text-pink-600">SSTECH</span>
        </p>
      </div>
    </div>
  );
}

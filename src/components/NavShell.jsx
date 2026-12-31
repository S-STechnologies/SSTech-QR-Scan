import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, QrCode } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function NavShell() {
  const { isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navClass = ({ isActive }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition whitespace-nowrap ${
      isActive
        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-[#f5f5f7] text-slate-900 dark:bg-[#0b0d11] dark:text-slate-100">
      <header className="no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-[#0b0d11]/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900">
              <QrCode className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight">S.S. Technologies</span>
          </div>

          <nav className="flex flex-wrap items-center gap-1">
            {!isAdmin && (
              <NavLink to="/login" className={navClass}>
                Login
              </NavLink>
            )}
            {isAdmin && (
              <>
                <NavLink to="/items" className={navClass}>
                  Item Management
                </NavLink>
                <NavLink to="/print-qr" className={navClass}>
                  Print QR
                </NavLink>
              </>
            )}
            <NavLink to="/scan" className={navClass}>
              Scan Product
            </NavLink>
            {isAdmin && (
              <button
                onClick={handleLogout}
                className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}


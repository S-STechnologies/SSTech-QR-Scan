import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, PlusCircle, Printer, QrCode, ScanLine } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function NavShell() {
  const { isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-medium transition duration-200 whitespace-nowrap ${
      isActive
        ? 'bg-pink-500 text-white shadow-[0_4px_12px_rgba(236,72,153,0.28)]'
        : 'text-gray-700 hover:bg-pink-100/70 hover:text-pink-700'
    }`;

  return (
    <div className="min-h-screen text-gray-900">
      <header className="no-print sticky top-0 z-40 border-b border-white/80 bg-white/60 shadow-[0_4px_24px_rgba(219,39,119,0.05)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-400 to-pink-600 text-white shadow-[0_4px_12px_rgba(236,72,153,0.3)]">
              <QrCode className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-gray-900">
                SSTECHnologies
              </span>
              <span className="block text-[10px] font-medium text-pink-600/90">
                Inventory &amp; QR System
              </span>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {!isAdmin && (
              <NavLink to="/login" className={navClass}>
                Login
              </NavLink>
            )}
            {isAdmin && (
              <>
                <NavLink to="/items" className={navClass}>
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Add Item</span>
                </NavLink>
                <NavLink to="/print-qr" className={navClass}>
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print QR</span>
                </NavLink>
              </>
            )}
            <NavLink to="/scan" className={navClass}>
              <ScanLine className="h-3.5 w-3.5" />
              <span>Scan QR</span>
            </NavLink>
            {isAdmin && (
              <button
                onClick={handleLogout}
                className="ml-1 inline-flex items-center gap-1.5 rounded-2xl border border-pink-200/80 bg-white/75 px-3.5 py-2 text-sm font-medium text-gray-700 transition duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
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

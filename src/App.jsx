import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import NavShell from './components/NavShell';
import LoginPage from './pages/LoginPage';
import ItemManagementPage from './pages/ItemManagementPage';
import PrintQrPage from './pages/PrintQrPage';
import ScanProductPage from './pages/ScanProductPage';

function Protected({ children }) {
  const { isAdmin, loading } = useAuth();
  if (loading) {
    return <p className="py-16 text-center text-sm text-slate-500">Checking session...</p>;
  }
  if (!isAdmin) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<NavShell />}>
            {/* Page 1: Admin Login */}
            <Route path="/login" element={<LoginPage />} />

            {/* Page 2: Item Management */}
            <Route
              path="/items"
              element={
                <Protected>
                  <ItemManagementPage />
                </Protected>
              }
            />

            {/* Page 3: QR Code Print Management */}
            <Route
              path="/print-qr"
              element={
                <Protected>
                  <PrintQrPage />
                </Protected>
              }
            />

            {/* Page 4: Scan Product (supports both public & admin views) */}
            <Route path="/scan" element={<ScanProductPage />} />
            <Route path="/scan/:token" element={<ScanProductPage />} />

            <Route path="/" element={<Navigate to="/items" replace />} />
            <Route path="*" element={<Navigate to="/items" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}


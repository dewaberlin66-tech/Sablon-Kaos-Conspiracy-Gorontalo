/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { registerSW } from 'virtual:pwa-register';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import {
  ErrorBoundary,
  OfflineIndicator,
  ToastList,
  type ToastMessage,
} from './components/CommonUI.tsx';
import { CustomerStorefront } from './components/CustomerStorefront.tsx';
import { PortalAndAuth } from './components/PortalAndAuth.tsx';
import { BRAND_ASSETS, STORE_IDENTITY } from './lib/constants.ts';
import { auth, db, logOut } from './lib/firebase.ts';

type RouteMode = 'portal' | 'admin-login' | 'customer-login' | 'admin-dashboard' | 'customer-store';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminName, setAdminName] = useState('Dewa Berlin');
  const [routeMode, setRouteMode] = useState<RouteMode>('portal');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    try {
      registerSW({
        immediate: true,
        onOfflineReady() {
          addToast('info', 'Mode offline siap digunakan pada perangkat ini.');
        },
      });
    } catch {
      // Abaikan jika browser/preview iframe membatasi registrasi Service Worker
    }
  }, [addToast]);

  const evaluateAdminStatus = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setIsAdmin(false);
      setAdminName('Dewa Berlin');
      return false;
    }

    const isOwnerEmail =
      Boolean(currentUser.emailVerified) &&
      currentUser.email?.toLowerCase() === STORE_IDENTITY.ownerEmail.toLowerCase();

    try {
      const adminRef = doc(db, 'admins', currentUser.uid);
      const adminSnap = await getDoc(adminRef);

      if (adminSnap.exists()) {
        const data = adminSnap.data();
        if (data?.active !== false) {
          setIsAdmin(true);
          setAdminName(String(data?.displayName || currentUser.displayName || 'Dewa Berlin'));
          return true;
        }
      } else if (isOwnerEmail) {
        await setDoc(adminRef, {
          uid: currentUser.uid,
          username: 'dewa.berlin',
          displayName: 'Dewa Berlin',
          email: currentUser.email || STORE_IDENTITY.ownerEmail,
          phone: STORE_IDENTITY.phoneDisplay,
          role: 'admin',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        setIsAdmin(true);
        setAdminName('Dewa Berlin');
        return true;
      }
    } catch (err) {
      console.warn('Pemeriksaan hak akses Admin tertunda:', err);
      if (isOwnerEmail) {
        setIsAdmin(true);
        setAdminName('Dewa Berlin');
        return true;
      }
    }

    setIsAdmin(false);
    return false;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      const adminVerified = await evaluateAdminStatus(nextUser);
      setRouteMode((prev) => {
        if (!nextUser && prev === 'admin-dashboard') return 'portal';
        if (nextUser && !adminVerified && prev === 'admin-dashboard') return 'admin-login';
        return prev;
      });
      setAuthReady(true);
    });
    return () => unsub();
  }, [evaluateAdminStatus]);

  const handleOpenAdminFromPortal = async () => {
    if (user && isAdmin) {
      setRouteMode('admin-dashboard');
      return;
    }
    setRouteMode('admin-login');
  };

  const handleAdminAuthenticated = async () => {
    const current = auth.currentUser;
    const ok = await evaluateAdminStatus(current);
    if (ok) {
      setRouteMode('admin-dashboard');
    } else {
      addToast('error', 'Akun ini tidak memiliki akses ke Dashboard Admin.');
      setRouteMode('admin-login');
    }
  };

  const handleLogout = async () => {
    try {
      await logOut();
      setIsAdmin(false);
      setRouteMode('portal');
      addToast('info', 'Anda telah keluar dari sesi akun.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Gagal logout.');
    }
  };

  return (
    <ErrorBoundary>
      <ToastList toasts={toasts} onDismiss={dismissToast} />
      <OfflineIndicator />

      {!authReady ? (
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6 gap-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border border-zinc-800 bg-black flex items-center justify-center shadow-2xl">
            <img
              src={BRAND_ASSETS.adminLogo}
              alt="SABLON KAOS CONSPIRACY"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="text-center space-y-1">
            <h1 className="font-display text-lg font-extrabold tracking-wide text-white">
              SABLON KAOS CONSPIRACY
            </h1>
            <p className="text-xs text-zinc-400">Menyiapkan koneksi database & toko...</p>
          </div>
        </div>
      ) : routeMode === 'admin-dashboard' && isAdmin ? (
        <AdminDashboard
          adminName={adminName}
          onLogout={handleLogout}
          onSwitchToStore={() => setRouteMode('customer-store')}
          onToast={addToast}
        />
      ) : routeMode === 'customer-store' ? (
        <CustomerStorefront
          customerUid={user?.uid || null}
          onOpenAuth={() => setRouteMode('customer-login')}
          onBackToPortal={() => setRouteMode('portal')}
          onToast={addToast}
        />
      ) : (
        <PortalAndAuth
          mode={routeMode === 'admin-dashboard' ? 'admin-login' : routeMode}
          onChangeMode={(next) => {
            if (next === 'admin-login') {
              void handleOpenAdminFromPortal();
            } else {
              setRouteMode(next);
            }
          }}
          onEnterCustomerStore={() => setRouteMode('customer-store')}
          onAdminAuthenticated={() => {
            void handleAdminAuthenticated();
          }}
          onCustomerAuthenticated={() => setRouteMode('customer-store')}
          onToast={addToast}
        />
      )}
    </ErrorBoundary>
  );
}

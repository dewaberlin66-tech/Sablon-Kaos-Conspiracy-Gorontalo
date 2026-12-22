import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from 'lucide-react';
import { auth, db, signInWithGoogle } from '../lib/firebase.ts';
import { BRAND_ASSETS, STORE_IDENTITY, buildWaUrl } from '../lib/constants.ts';
import { submitPasswordResetTicket, upsertCustomerFromProfile } from '../lib/storeService.ts';
import { PWAInstallButton, SafeImage } from './CommonUI.tsx';
import type { UserProfile } from '../types.ts';

interface PortalAndAuthProps {
  mode: 'portal' | 'admin-login' | 'customer-login';
  onChangeMode: (mode: 'portal' | 'admin-login' | 'customer-login') => void;
  onEnterCustomerStore: () => void;
  onAdminAuthenticated: () => void;
  onCustomerAuthenticated: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const ADMIN_ACCOUNT_MAP: Record<string, { email: string; displayName: string }> = {
  'dewa berlin': { email: 'dewa.berlin@admin.conspiracy.id', displayName: 'Dewa Berlin' },
  'dewa.berlin': { email: 'dewa.berlin@admin.conspiracy.id', displayName: 'Dewa Berlin' },
  'ayu ari': { email: 'ayu.ari@admin.conspiracy.id', displayName: 'Ayu Ari' },
  'ayu.ari': { email: 'ayu.ari@admin.conspiracy.id', displayName: 'Ayu Ari' },
};

export const PortalAndAuth: React.FC<PortalAndAuthProps> = ({
  mode,
  onChangeMode,
  onEnterCustomerStore,
  onAdminAuthenticated,
  onCustomerAuthenticated,
  onToast,
}) => {
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  // Admin form
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Customer auth tabs
  const [customerTab, setCustomerTab] = useState<'login' | 'register'>('login');
  const [custLoginAccount, setCustLoginAccount] = useState('');
  const [custLoginPassword, setCustLoginPassword] = useState('');

  // Customer register fields
  const [regUsername, setRegUsername] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Forgot password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotType, setForgotType] = useState<'admin' | 'customer'>('customer');
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  const handleAdminGoogleLogin = async () => {
    setLoading(true);
    setAuthNotice('');
    try {
      const cred = await signInWithGoogle();
      const user = cred.user;
      const isOwnerEmail =
        user.emailVerified && user.email?.toLowerCase() === STORE_IDENTITY.ownerEmail.toLowerCase();
      const adminDoc = await getDoc(doc(db, 'admins', user.uid));

      if (!isOwnerEmail && !adminDoc.exists()) {
        await auth.signOut();
        onToast(
          'error',
          'Akses ditolak. Akun Google ini belum terdaftar sebagai Admin (Dewa Berlin / Ayu Ari).'
        );
        return;
      }

      if (isOwnerEmail && !adminDoc.exists()) {
        await setDoc(doc(db, 'admins', user.uid), {
          uid: user.uid,
          username: 'dewa.berlin',
          displayName: 'Dewa Berlin',
          email: user.email || STORE_IDENTITY.ownerEmail,
          phone: STORE_IDENTITY.phoneDisplay,
          role: 'admin',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      onToast('success', `Selamat datang, ${adminDoc.data()?.displayName || 'Dewa Berlin'}`);
      onAdminAuthenticated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleAdminPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = adminUsername.trim().toLowerCase();
    const mapped = ADMIN_ACCOUNT_MAP[key];
    if (!mapped) {
      onToast('error', 'Hanya akun Dewa Berlin atau Ayu Ari yang diperbolehkan masuk sebagai Admin.');
      return;
    }
    if (!adminPassword) {
      onToast('error', 'Masukkan password akun Admin.');
      return;
    }

    setLoading(true);
    setAuthNotice('');
    try {
      const cred = await signInWithEmailAndPassword(auth, mapped.email, adminPassword);
      const adminDoc = await getDoc(doc(db, 'admins', cred.user.uid));
      if (!adminDoc.exists() || adminDoc.data()?.active === false) {
        await auth.signOut();
        setAuthNotice(
          `Akun ${mapped.displayName} berhasil diverifikasi, namun hak akses Admin pada database belum diaktifkan oleh Pemilik (Dewa Berlin via Google ${STORE_IDENTITY.ownerEmail}).`
        );
        onToast('error', 'Akun belum diaktivasi di daftar Admin.');
        return;
      }
      onToast('success', `Login Admin berhasil: ${mapped.displayName}`);
      onAdminAuthenticated();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthNotice(
          'Login Nama Akun & Password memerlukan pengaktifan metode Email/Password di Firebase Console (Authentication → Sign-in method). Gunakan tombol "Masuk Admin dengan Google" di atas untuk akses langsung sebagai Dewa Berlin.'
        );
      } else if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        onToast(
          'error',
          'Password salah atau akun Admin Email/Password belum didaftarkan oleh Pemilik di menu Pengaturan Admin.'
        );
      } else {
        onToast('error', err instanceof Error ? err.message : 'Gagal login Admin.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerGoogleLogin = async () => {
    setLoading(true);
    try {
      const cred = await signInWithGoogle();
      const user = cred.user;
      const profileRef = doc(db, 'profiles', user.uid);
      const snap = await getDoc(profileRef);
      if (!snap.exists()) {
        const username =
          (user.email?.split('@')[0] || user.displayName || `cust_${user.uid.slice(0, 6)}`)
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, '');
        const newProfile: UserProfile = {
          uid: user.uid,
          username,
          fullName: user.displayName || 'Pelanggan Conspiracy',
          phone: '0800000000',
          email: user.email || '',
          address: '',
          role: 'customer',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await setDoc(profileRef, newProfile);
        await upsertCustomerFromProfile(newProfile);
      }
      onToast('success', `Selamat datang di Toko Online CONSPIRACY!`);
      onCustomerAuthenticated();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal login dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const account = custLoginAccount.trim().toLowerCase();
    if (!account || !custLoginPassword) {
      onToast('error', 'Masukkan Nama Akun/Email dan Password.');
      return;
    }

    setLoading(true);
    setAuthNotice('');
    try {
      const emailToUse = account.includes('@')
        ? account
        : `${account.replace(/[^a-z0-9._-]/g, '')}@customer.conspiracy.id`;
      await signInWithEmailAndPassword(auth, emailToUse, custLoginPassword);
      onToast('success', 'Login Customer berhasil.');
      onCustomerAuthenticated();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthNotice(
          'Login Nama Akun & Password memerlukan metode Email/Password diaktifkan di Firebase Console. Anda dapat langsung menggunakan tombol "Masuk dengan Google" untuk berbelanja.'
        );
      } else {
        onToast('error', 'Nama Akun atau Password tidak cocok.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = regUsername.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (cleanUser.length < 3) {
      onToast('error', 'Nama akun minimal 3 karakter huruf/angka.');
      return;
    }
    if (!regFullName.trim() || !regPhone.trim() || !regAddress.trim()) {
      onToast('error', 'Nama lengkap, Nomor HP/WhatsApp, dan Alamat wajib diisi saat mendaftar.');
      return;
    }
    if (regPassword.length < 6) {
      onToast('error', 'Password minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      onToast('error', 'Konfirmasi password tidak cocok.');
      return;
    }

    setLoading(true);
    setAuthNotice('');
    try {
      // Check duplicate phone or username if possible
      const dupPhone = await getDocs(
        query(collection(db, 'customers'), where('phone', '==', regPhone.trim()), limit(1))
      ).catch(() => null);
      if (dupPhone && !dupPhone.empty) {
        onToast('error', 'Nomor HP/WhatsApp sudah terdaftar.');
        setLoading(false);
        return;
      }

      const authEmail =
        regEmail.trim() && regEmail.includes('@')
          ? regEmail.trim().toLowerCase()
          : `${cleanUser}@customer.conspiracy.id`;

      const cred = await createUserWithEmailAndPassword(auth, authEmail, regPassword);
      const now = new Date().toISOString();
      const newProfile: UserProfile = {
        uid: cred.user.uid,
        username: cleanUser,
        fullName: regFullName.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim(),
        address: regAddress.trim(),
        role: 'customer',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'profiles', cred.user.uid), newProfile);
      await upsertCustomerFromProfile(newProfile);

      onToast('success', 'Pendaftaran berhasil! Akun Anda telah tersinkron dengan toko.');
      onCustomerAuthenticated();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthNotice(
          'Pendaftaran dengan Nama Akun & Password memerlukan metode Email/Password diaktifkan di Firebase Console. Anda dapat menggunakan "Masuk / Daftar dengan Google" untuk akses instan.'
        );
      } else if (code === 'auth/email-already-in-use') {
        onToast('error', 'Nama Akun atau Email sudah digunakan.');
      } else {
        onToast('error', err instanceof Error ? err.message : 'Gagal mendaftar.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotUsername.trim() || !forgotPhone.trim()) {
      onToast('error', 'Isi Nama Akun dan Nomor WhatsApp Anda.');
      return;
    }
    setLoading(true);
    try {
      await submitPasswordResetTicket({
        accountType: forgotType,
        username: forgotUsername.trim(),
        phone: forgotPhone.trim(),
        note: forgotNote.trim(),
      });

      if (forgotUsername.includes('@')) {
        await sendPasswordResetEmail(auth, forgotUsername.trim()).catch(() => {});
      }

      const waMsg = `Halo Admin SABLON KAOS CONSPIRACY, saya mengajukan reset password untuk akun ${forgotType.toUpperCase()}:\nNama Akun: ${forgotUsername}\nNomor WA: ${forgotPhone}\nCatatan: ${forgotNote || '-'}`;
      const waLink = buildWaUrl(STORE_IDENTITY.phoneWa, waMsg);
      onToast('success', 'Permintaan reset password tercatat. Silakan konfirmasi via WhatsApp Admin.');
      setForgotOpen(false);
      window.open(waLink, '_blank', 'noopener,noreferrer');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengirim permintaan reset.');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'portal') {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
        <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <SafeImage
                src={BRAND_ASSETS.adminLogo}
                alt="Logo SABLON KAOS CONSPIRACY"
                className="w-10 h-10 rounded-xl object-cover border border-zinc-800 shrink-0"
              />
              <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-white truncate">
                SABLON KAOS CONSPIRACY
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <PWAInstallButton />
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-6 py-10">
          <div className="max-w-6xl w-full space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between bg-zinc-900/70 border border-zinc-800 rounded-3xl p-7 sm:p-9">
                <div className="space-y-5">
                  <div className="flex items-center gap-3 text-xs font-medium text-rose-400">
                    <span>Sablon Manual</span>
                    <span aria-hidden="true">·</span>
                    <span>DTF Premium</span>
                    <span aria-hidden="true">·</span>
                    <span>Konveksi Streetwear</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight text-balance">
                    Sistem Administrasi &amp; Toko Online Terintegrasi
                  </h1>
                  <p className="text-zinc-400 text-sm sm:text-base leading-relaxed">
                    Kelola produksi sablon manual Plastisol, DTF Premium, stok bahan, keuangan kas, cetak nota thermal/invoice A4, serta toko online pelanggan dalam satu database terpusat.
                  </p>
                </div>

                <div className="mt-8 pt-6 border-t border-zinc-800 space-y-2 text-xs text-zinc-400">
                  <p className="text-zinc-200 font-semibold">{STORE_IDENTITY.name} — {STORE_IDENTITY.owner}</p>
                  <p>{STORE_IDENTITY.address}, Kode Pos {STORE_IDENTITY.postalCode}</p>
                  <p className="font-mono text-zinc-300">WhatsApp Resmi: {STORE_IDENTITY.phoneDisplay}</p>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-5 items-stretch">
                {/* DASHBOARD ADMIN CARD */}
                <div className="flex flex-col justify-between bg-zinc-900 border border-zinc-800 hover:border-rose-500/60 transition-colors rounded-3xl p-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="icon-3d w-14 h-14 rounded-2xl overflow-hidden border border-zinc-700 bg-black">
                        <SafeImage
                          src={BRAND_ASSETS.adminLogo}
                          alt="Logo Admin Conspiracy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-xs font-mono text-rose-400">ADMIN ONLY</span>
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-white">DASHBOARD ADMIN</h2>
                      <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                        Manajemen pesanan sablon, stok &amp; supplier, kas &amp; laba rugi, cetak nota/invoice, dan laporan toko.
                      </p>
                    </div>
                    <div className="text-xs text-zinc-500 space-y-1">
                      <p>Hak Akses: Dewa Berlin &amp; Ayu Ari</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangeMode('admin-login')}
                    className="btn-3d mt-6 w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Masuk Dashboard Admin</span>
                  </button>
                </div>

                {/* DASHBOARD CUSTOMER CARD */}
                <div className="flex flex-col justify-between bg-zinc-900 border border-zinc-800 hover:border-emerald-500/60 transition-colors rounded-3xl p-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="icon-3d w-14 h-14 rounded-2xl overflow-hidden border border-zinc-700 bg-black">
                        <SafeImage
                          src={BRAND_ASSETS.customerLogo}
                          alt="Logo Customer Conspiracy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-xs font-mono text-emerald-400">TOKO ONLINE</span>
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-white">DASHBOARD CUSTOMER</h2>
                      <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                        Katalog kaos polos, sablon custom, hoodie, pilihan ukuran &amp; lengan dinamis, keranjang, dan lacak pesanan.
                      </p>
                    </div>
                    <div className="text-xs text-zinc-500 space-y-1">
                      <p>Belanja &amp; Pantau Produksi Real-Time</p>
                    </div>
                  </div>
                  <div className="mt-6 space-y-2.5">
                    <button
                      type="button"
                      onClick={onEnterCustomerStore}
                      className="btn-3d w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Buka Toko Online</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeMode('customer-login')}
                      className="w-full py-2.5 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium text-xs flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Login / Daftar Akun Pelanggan</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onChangeMode('portal')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <PWAInstallButton compact />
        </div>

        <div className="flex items-center gap-4">
          <SafeImage
            src={mode === 'admin-login' ? BRAND_ASSETS.adminLogo : BRAND_ASSETS.customerLogo}
            alt="Logo CONSPIRACY"
            className="w-14 h-14 rounded-2xl object-cover border border-zinc-700 bg-black shrink-0"
          />
          <div>
            <h1 className="text-xl font-extrabold text-white">
              {mode === 'admin-login' ? 'Login Dashboard Admin' : 'Akun Customer CONSPIRACY'}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              {mode === 'admin-login'
                ? 'Khusus Dewa Berlin & Ayu Ari (Verifikasi Database)'
                : 'Masuk atau daftar untuk memesan & melacak sablon'}
            </p>
          </div>
        </div>

        {authNotice && (
          <div className="rounded-xl bg-amber-950/60 border border-amber-700/70 p-3.5 text-xs text-amber-200 leading-relaxed">
            {authNotice}
          </div>
        )}

        {mode === 'admin-login' ? (
          <div className="space-y-5">
            <button
              type="button"
              disabled={loading}
              onClick={handleAdminGoogleLogin}
              className="btn-3d w-full py-3 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2.5 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 text-rose-600" />
              <span>{loading ? 'Memverifikasi...' : 'Masuk Admin dengan Google'}</span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-zinc-800" />
              <span className="px-3 text-xs text-zinc-500">atau Nama Akun Admin</span>
              <div className="flex-grow border-t border-zinc-800" />
            </div>

            <form onSubmit={handleAdminPasswordLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nama Akun Admin
                </label>
                <input
                  type="text"
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="Dewa Berlin atau Ayu Ari"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-rose-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Password admin"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-rose-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-3d w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                <span>Masuk Admin</span>
              </button>
            </form>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setForgotType('admin');
                  setForgotOpen(true);
                }}
                className="text-rose-400 hover:underline inline-flex items-center gap-1"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Lupa Password Admin?</span>
              </button>
              <span className="text-zinc-500">Password awal: @admin123*</span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-950 rounded-xl border border-zinc-800">
              <button
                type="button"
                onClick={() => setCustomerTab('login')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                  customerTab === 'login' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Login Akun
              </button>
              <button
                type="button"
                onClick={() => setCustomerTab('register')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                  customerTab === 'register' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleCustomerGoogleLogin}
              className="btn-3d w-full py-2.5 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LogIn className="w-4 h-4 text-emerald-600" />
              <span>Masuk / Daftar Cepat dengan Google</span>
            </button>

            {customerTab === 'login' ? (
              <form onSubmit={handleCustomerPasswordLogin} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Nama Akun atau Email
                  </label>
                  <input
                    type="text"
                    value={custLoginAccount}
                    onChange={(e) => setCustLoginAccount(e.target.value)}
                    placeholder="Contoh: budi_santoso"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Password</label>
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={custLoginPassword}
                    onChange={(e) => setCustLoginPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-3d w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm disabled:opacity-60"
                >
                  Login Pelanggan
                </button>
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotType('customer');
                      setForgotOpen(true);
                    }}
                    className="text-emerald-400 hover:underline"
                  >
                    Lupa Password?
                  </button>
                  <button
                    type="button"
                    onClick={onEnterCustomerStore}
                    className="text-zinc-400 hover:text-white"
                  >
                    Lihat Katalog sebagai Tamu →
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCustomerRegister} className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Nama Akun *</label>
                    <input
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="username_unik"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="Nama lengkap Anda"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Nomor HP/WhatsApp *</label>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Email (Opsional)</label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="email@anda.com"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Alamat Lengkap *</label>
                  <textarea
                    rows={2}
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    placeholder="Desa/Kelurahan, Kecamatan, Kabupaten/Kota"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Password *</label>
                    <input
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min. 6 karakter"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Konfirmasi Password *</label>
                    <input
                      type="password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Ulangi password"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                      required
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-3d w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Daftar &amp; Masuk</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleForgotSubmit}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-white">
              Verifikasi Lupa Password ({forgotType === 'admin' ? 'Admin' : 'Customer'})
            </h3>
            <p className="text-xs text-zinc-400">
              Permintaan akan dicatat ke sistem Admin dan diteruskan melalui WhatsApp resmi toko ({STORE_IDENTITY.phoneDisplay}) untuk verifikasi identitas.
            </p>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Nama Akun / Email</label>
              <input
                type="text"
                value={forgotUsername}
                onChange={(e) => setForgotUsername(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Nomor HP/WhatsApp Terdaftar</label>
              <input
                type="tel"
                value={forgotPhone}
                onChange={(e) => setForgotPhone(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Catatan Tambahan</label>
              <input
                type="text"
                value={forgotNote}
                onChange={(e) => setForgotNote(e.target.value)}
                placeholder="Mis. Verifikasi reset akun"
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-3d flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Kirim &amp; Buka WhatsApp</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

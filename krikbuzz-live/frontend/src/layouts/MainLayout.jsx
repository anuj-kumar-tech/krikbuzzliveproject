import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Activity, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function MainLayout() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-pitch-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-pitch-800 bg-pitch-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group" aria-label="Krikbuzz Live home">
            <div className="h-9 w-9 rounded-xl bg-turf-500/15 border border-turf-500/30 flex items-center justify-center text-turf-400 group-hover:bg-turf-500/20 transition-colors">
              <Activity className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="font-bold text-lg tracking-tight text-white">
                Krikbuzz <span className="text-turf-400">Live</span>
              </span>
              <span className="hidden sm:block text-[11px] uppercase tracking-wider text-slate-400">
                Real-Time Match Centre
              </span>
            </div>
          </Link>

          <nav className="hidden sm:flex items-center gap-3" aria-label="Primary navigation">
            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="text-sm font-medium text-slate-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-pitch-800 transition-colors"
                >
                  Dashboard
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-300 hover:text-amber-200 px-3 py-1.5 rounded-lg hover:bg-amber-500/10 transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Admin
                  </Link>
                )}
                <span className="text-xs font-medium text-slate-400 bg-pitch-900 border border-pitch-700 px-2.5 py-1 rounded-full">
                  {user?.name} &middot; <span className="uppercase text-turf-400">{user?.role}</span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-rose-300 px-3 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-medium text-slate-300 hover:text-white px-3.5 py-2 rounded-xl hover:bg-pitch-800 transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="text-sm font-semibold bg-turf-500 hover:bg-turf-600 text-pitch-950 px-4 py-2 rounded-xl transition-colors"
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="sm:hidden p-2 rounded-lg text-slate-300 hover:bg-pitch-800"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <nav
            className="sm:hidden border-t border-pitch-800 bg-pitch-900 px-4 py-3 space-y-2"
            aria-label="Mobile navigation"
          >
            {isAuthenticated ? (
              <>
                <div className="px-3 py-2 text-xs text-slate-400">
                  Signed in as <span className="text-white font-medium">{user?.name}</span> ({user?.role})
                </div>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-200 hover:bg-pitch-800"
                >
                  Dashboard
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="block px-3 py-2 rounded-lg text-sm font-medium text-amber-300 hover:bg-pitch-800"
                  >
                    Admin Controls
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-rose-300 hover:bg-rose-500/10"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-200 hover:bg-pitch-800"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-semibold text-pitch-950 bg-turf-500 text-center"
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-pitch-800 py-6 text-center text-xs text-slate-500">
        Krikbuzz Live &mdash; Real-Time Cricket Match Centre with AI
      </footer>
    </div>
  );
}

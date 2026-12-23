import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function AuthLoadingScreen() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-16 space-y-4" aria-busy="true" aria-label="Checking session">
      <div className="h-8 w-56 bg-pitch-800 rounded-lg animate-pulse" />
      <div className="h-40 bg-pitch-900 border border-pitch-800 rounded-2xl animate-pulse" />
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AuthLoadingScreen />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AuthLoadingScreen />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="card-surface p-8 text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-400 mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">Admin Access Required</h1>
          <p className="text-sm text-slate-400">
            Your account does not have administrator privileges. Server-side role verification blocks
            access to match control endpoints.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-xl bg-turf-500 hover:bg-turf-600 text-pitch-950 font-semibold text-sm px-5 py-2.5 transition-colors"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children;
}

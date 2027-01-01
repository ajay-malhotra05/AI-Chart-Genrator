import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AnalyticsWorkspace from './AnalyticsWorkspace';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { AccountSettingsPage } from './pages/AccountSettingsPage';
import { AuthPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { loading, user, error } = useAuth();
  const location = useLocation();

  if (loading) return <div className="auth-loading"><span className="loading-spinner" />Restoring your secure session…</div>;
  if (error && !user) return <div className="auth-loading auth-load-error">The local API is unavailable: {error}<a href="/login">Return to login</a></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return children;
}

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/signup" element={<AuthPage mode="signup" />} />
    <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
    <Route path="/workspace" element={<ProtectedRoute><AnalyticsWorkspace /></ProtectedRoute>} />
    <Route path="/settings" element={<ProtectedRoute><AccountSettingsPage /></ProtectedRoute>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export default function App() {
  return <BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter>;
}

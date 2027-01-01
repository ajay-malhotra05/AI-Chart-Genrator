import { ArrowLeft, CheckCircle2, KeyRound, LogOut, Save, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand';
import { useAuth } from '../auth/AuthProvider';

export function AccountSettingsPage() {
  const { logout, updatePassword, updateProfile, user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await updateProfile(name.trim());
      setMessage('Profile details saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Profile details could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,}$/.test(password)) {
      setError('Use at least 12 characters with uppercase, lowercase, and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await updatePassword(currentPassword, password);
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
      setMessage('Password updated.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Password could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : 'Could not sign out. Please try again.');
    }
  }

  return <div className="saas-app-page">
    <header className="saas-header"><Link to="/" className="marketing-brand"><Brand /></Link><nav><Link to="/dashboard">Dashboard</Link><Link to="/workspace">Analytics workspace</Link></nav><Link className="secondary-button" to="/dashboard"><ArrowLeft size={14} />Back to dashboard</Link></header>
    <main className="settings-content">
      <div className="auth-eyebrow">YOUR ACCOUNT</div><h1>Account settings</h1><p className="settings-intro">Manage the details and security for your personal workspace.</p>
      {(error || message) && <div className={`auth-alert ${error ? 'auth-alert-error' : 'auth-alert-success'}`} role={error ? 'alert' : 'status'}>{message && !error && <CheckCircle2 size={15} />}{error || message}</div>}
      <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><UserRound size={18} /></span><div><h2>Profile</h2><p>Your name and sign-in email.</p></div></div>
        <form className="settings-form" onSubmit={(event) => void saveProfile(event)}><label>Full name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required autoComplete="name" disabled={busy} /></label><label>Email address<input value={user?.email ?? ''} readOnly aria-readonly="true" /><small>Email address is used to sign in and cannot be changed here.</small></label><button className="primary-button" type="submit" disabled={busy}><Save size={14} />Save profile</button></form>
      </section>
      <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><KeyRound size={18} /></span><div><h2>Change password</h2><p>Use at least 12 characters, including uppercase, lowercase, and a number.</p></div></div>
        <form className="settings-form settings-password-form" onSubmit={(event) => void savePassword(event)}><label>Current password<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" disabled={busy} /></label><label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} required autoComplete="new-password" disabled={busy} /></label><label>Confirm password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} required autoComplete="new-password" disabled={busy} /></label><button className="secondary-button" type="submit" disabled={busy}>Update password</button></form>
      </section>
      <section className="settings-logout"><div><strong>Sign out of Clarity</strong><p>You’ll need to log in again to access your private datasets.</p></div><button className="secondary-button" onClick={() => void signOut()}><LogOut size={15} />Log out</button></section>
    </main>
    <footer className="saas-footer"><Brand /><span>Accounts and datasets stay on this device</span></footer>
  </div>;
}

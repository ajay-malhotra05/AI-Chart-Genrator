import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand';
import { useAuth } from '../auth/AuthProvider';

type AuthMode = 'login' | 'signup';

export function AuthPage({ mode }: { mode: AuthMode }) {
  const { login, register, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isSignup = mode === 'signup';
  const requestedDestination = (location.state as { from?: string } | null)?.from;
  const destination = requestedDestination?.startsWith('/')
    && !requestedDestination.startsWith('//')
    && !requestedDestination.includes('\\')
    ? requestedDestination
    : '/dashboard';

  useEffect(() => {
    if (user) navigate(destination, { replace: true });
  }, [destination, navigate, user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (isSignup && name.trim().length < 2) {
      setError('Enter your name to create an account.');
      return;
    }
    if (isSignup && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,}$/.test(password)) {
      setError('Use at least 12 characters with uppercase, lowercase, and a number.');
      return;
    }

    setBusy(true);
    try {
      if (isSignup) await register(name.trim(), email.trim(), password);
      else await login(email.trim(), password);
      navigate(destination, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Authentication could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  return <AuthLayout>
    <div className="auth-form-heading"><div className="auth-eyebrow">{isSignup ? 'YOUR DATA WORKSPACE' : 'WELCOME BACK'}</div><h1>{isSignup ? 'Create your account' : 'Sign in to Clarity'}</h1><p>{isSignup ? 'Set up your private workspace in a few steps.' : 'Pick up where you left off.'}</p></div>
    <form className="auth-form" onSubmit={(event) => void submit(event)}>
      {isSignup && <label>Full name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} placeholder="Your name" disabled={busy || loading} /></label>}
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="you@company.com" disabled={busy || loading} /></label>
      <label>Password<div className="password-input"><input type={visible ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={isSignup ? 12 : 1} placeholder={isSignup ? '12+ characters, mixed case and a number' : 'Enter your password'} disabled={busy || loading} /><button type="button" className="password-toggle" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible((value) => !value)}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      <button className="primary-button auth-submit" type="submit" disabled={busy || loading}>{busy ? <span className="button-spinner" /> : null}{busy ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}{!busy && <ArrowRight size={15} />}</button>
    </form>
    <p className="auth-switch">{isSignup ? 'Already have an account?' : 'New to Clarity?'} <Link to={isSignup ? '/login' : '/signup'}>{isSignup ? 'Log in' : 'Create an account'}</Link></p>
    <div className="auth-security-note"><ShieldCheck size={15} /><span>Passwords are hashed with bcrypt. Your datasets stay in your local user folder.</span></div>
  </AuthLayout>;
}

function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="auth-page">
    <aside className="auth-aside"><Link to="/" className="auth-brand-link"><Brand light /></Link><div className="auth-aside-copy"><div className="auth-eyebrow">A CLEARER VIEW OF YOUR DATA</div><h2>Good questions deserve a place to start.</h2><p>Bring your datasets into a private workspace built for thoughtful analysis.</p><div className="auth-aside-detail"><ShieldCheck size={17} />Your data belongs to you.</div></div><span className="auth-aside-footer">Clarity workspace · Private by default</span></aside>
    <section className="auth-content"><div className="auth-card">{children}</div><div className="auth-content-foot"><Link to="/">← Back to Clarity</Link><span>Secure local account access</span></div></section>
  </main>;
}

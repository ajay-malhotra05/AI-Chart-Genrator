import { ArrowRight, BarChart3, Database, FileSpreadsheet, LogOut, Plus, Settings2, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AuthUser } from '../auth/AuthProvider';
import Brand from '../components/Brand';
import { useAuth } from '../auth/AuthProvider';
import { deleteDataset, listDatasets, type DatasetRecord } from '../services/datasets';
import { formatBytes, formatNumber } from '../utils/data';

function getName(user: AuthUser | null) {
  if (!user) return 'there';
  return user.name.trim() || user.email.split('@')[0] || 'there';
}

export function DashboardPage() {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState('');

  const refreshDatasets = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      setDatasets(await listDatasets());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Your dataset history could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refreshDatasets(); }, [refreshDatasets]);

  async function handleDelete(record: DatasetRecord) {
    if (!window.confirm(`Permanently delete “${record.file_name}” and its stored file?`)) return;
    setDeletingId(record.id);
    setError('');
    try {
      await deleteDataset(record.id);
      setDatasets((current) => current.filter((item) => item.id !== record.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The dataset could not be deleted.');
    } finally {
      setDeletingId('');
    }
  }

  async function handleLogout() {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : 'Could not sign out. Please try again.');
    }
  }

  const totalRows = datasets.reduce((total, item) => total + item.row_count, 0);
  return <div className="saas-app-page">
    <header className="saas-header">
      <Link to="/" className="marketing-brand"><Brand /></Link>
      <nav><Link className="saas-nav-current" to="/dashboard">Dashboard</Link><Link to="/workspace">Analytics workspace</Link></nav>
      <div className="saas-header-actions"><Link className="account-chip" to="/settings"><span className="account-initials">{getName(user).slice(0, 1).toUpperCase()}</span><span>{getName(user)}</span><Settings2 size={15} /></Link><button className="saas-icon-button" onClick={() => void handleLogout()} aria-label="Log out" title="Log out"><LogOut size={17} /></button></div>
    </header>
    <main className="saas-dashboard-content">
      <div className="dashboard-welcome">
        <div><div className="auth-eyebrow">PERSONAL WORKSPACE</div><h1>Welcome back, {getName(user)}.</h1><p>Your datasets and recent analysis, together in one place.</p></div>
        <button className="primary-button" onClick={() => navigate('/workspace?upload=1')}><Upload size={16} />Upload dataset</button>
      </div>
      {error && <div className="saas-alert" role="alert">{error}<button onClick={() => void refreshDatasets()}>Try again</button></div>}
      <section className="dashboard-stats">
        <article><span>Saved datasets</span><strong>{loading ? '—' : datasets.length}</strong><small>Private to your account</small></article>
        <article><span>Rows in history</span><strong>{loading ? '—' : formatNumber(totalRows)}</strong><small>Across uploaded datasets</small></article>
        <article><span>Account email</span><strong className="dashboard-email">{user?.email ?? 'Email not available'}</strong><small>Signed-in account identity</small></article>
      </section>
      <section className="dataset-history-section">
        <div className="history-section-heading"><div><h2>Dataset history</h2><p>Reopen, manage, or remove your uploaded files.</p></div><Link className="secondary-button" to="/workspace"><BarChart3 size={15} />Open analytics</Link></div>
        {loading ? <div className="dashboard-empty"><span className="loading-spinner" />Loading your private dataset history…</div> : datasets.length ? <div className="history-dataset-list">
          {datasets.map((record) => <article className="history-dataset-row" key={record.id}>
            <span className="history-file-icon"><FileSpreadsheet size={18} /></span>
            <div className="history-file-copy"><strong>{record.file_name}</strong><small>{record.row_count.toLocaleString()} rows <i /> {record.column_count} columns <i /> {formatBytes(record.byte_size)} <i /> {new Date(record.created_at).toLocaleDateString()}</small></div>
            <button className="history-open-button" onClick={() => navigate(`/workspace?dataset=${encodeURIComponent(record.id)}`)}>Open dataset <ArrowRight size={14} /></button>
            <button className="delete-dataset-button" aria-label={`Delete ${record.file_name}`} title="Delete dataset" disabled={deletingId === record.id} onClick={() => void handleDelete(record)}>{deletingId === record.id ? <span className="button-spinner" /> : <Trash2 size={16} />}</button>
          </article>)}
        </div> : <div className="dashboard-empty"><span className="dashboard-empty-icon"><Database size={22} /></span><h3>Your dataset history starts here</h3><p>Upload a CSV or Excel file. It will be stored privately and ready to reopen the next time you sign in.</p><button className="primary-button" onClick={() => navigate('/workspace?upload=1')}><Plus size={15} />Upload your first dataset</button><button className="sample-workspace-link" onClick={() => navigate('/workspace')}>Explore the sample workspace <ArrowRight size={13} /></button></div>}
      </section>
      <section className="privacy-banner"><span><ShieldCheckIcon /></span><div><strong>Your data stays yours.</strong><p>Each account can only view and manage its own datasets. Files are stored in a separate local folder for your account.</p></div><Link to="/settings">Account settings <ArrowRight size={13} /></Link></section>
    </main>
    <footer className="saas-footer"><Brand /><span>Private-by-default analytics</span><span>{user?.email}</span></footer>
  </div>;
}

function ShieldCheckIcon() {
  return <ShieldCheck size={18} />;
}

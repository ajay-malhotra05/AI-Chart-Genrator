import {
  ArrowDown, ArrowRight, BarChart3, Database, FileSpreadsheet, ShieldCheck, Sparkles, Workflow,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Brand from '../components/Brand';
import { useAuth } from '../auth/AuthProvider';

const features = [
  { icon: FileSpreadsheet, title: 'Bring your own data', copy: 'Import CSV and Excel files, then inspect types, records, and missing values in a clear preview.' },
  { icon: BarChart3, title: 'Build meaningful charts', copy: 'Create bar, line, area, pie, donut, and scatter charts from the rows in your dataset.' },
  { icon: Workflow, title: 'Prepare data with care', copy: 'Remove duplicates, handle missing values, sort, filter, and select columns with a visible history.' },
  { icon: Sparkles, title: 'Explore with questions', copy: 'Get chart suggestions from a local query helper. Model-powered AI can be connected when configured.' },
];

export function LandingPage() {
  const { user, loading } = useAuth();
  const mainAction = user ? '/dashboard' : '/signup';
  return <div className="marketing-page">
    <header className="marketing-nav">
      <Link to="/" className="marketing-brand"><Brand /></Link>
      <nav aria-label="Main navigation">
        <a href="#features">Features</a><a href="#how-it-works">How it works</a>
      </nav>
      <div className="marketing-actions">
        {user ? <Link className="secondary-button" to="/dashboard">Dashboard <ArrowRight size={14} /></Link> : <>
          <Link className="login-link" to="/login">Log in</Link>
          <Link className="primary-button nav-cta" to="/signup">Get started <ArrowRight size={14} /></Link>
        </>}
        {!loading && !user && <span className="nav-plan-note">Free to start</span>}
      </div>
    </header>
    <main>
      <section className="hero-section">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="hero-kicker-dot" /> A CALMER WAY TO ANALYZE</div>
          <h1>Make sense of your data.<br /><span>See what matters.</span></h1>
          <p>Bring spreadsheets into one thoughtfully designed workspace. Preview the details, build charts, and find your next useful question.</p>
          <div className="hero-actions"><Link to={mainAction} className="primary-button hero-cta">{user ? 'Open your dashboard' : 'Get started for free'}<ArrowRight size={16} /></Link><a className="hero-secondary" href="#features">Explore the workspace <ArrowDown size={15} /></a></div>
          <div className="hero-proof"><span className="proof-avatars"><i>A</i><i>J</i><i>M</i></span><span>Private-by-default datasets</span><span className="proof-divider" /><ShieldCheck size={15} /><span>Protected with account-level access</span></div>
        </div>
        <div className="hero-preview" aria-label="Product preview">
          <div className="preview-window-bar"><div className="preview-dots"><i /><i /><i /></div><span>clarity / workspace</span><span className="preview-user">AM</span></div>
          <div className="preview-window-body">
            <div className="preview-sidebar"><span className="preview-mark"><BarChart3 size={14} /></span><i /><i /><i /><i /></div>
            <div className="preview-dashboard">
              <div className="preview-hello"><span>WORKSPACE OVERVIEW</span><strong>Your data, in focus.</strong></div>
              <div className="preview-metrics"><div><span>Total records</span><strong>12,480</strong><i>Across your datasets</i></div><div><span>Active columns</span><strong>18</strong><i>Ready to explore</i></div></div>
              <div className="preview-chart-card"><div className="preview-chart-heading"><span>Monthly revenue</span><i>Last 12 months</i></div><div className="preview-chart"><div className="preview-y-labels"><i>30k</i><i>20k</i><i>10k</i></div><div className="preview-chart-area"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></div><div className="preview-x-labels"><i>Jan</i><i>Mar</i><i>May</i><i>Jul</i><i>Sep</i><i>Dec</i></div></div>
              <div className="preview-query"><span><Sparkles size={12} /></span><i>Show monthly sales trends</i><strong>Suggest a chart</strong></div>
            </div>
          </div>
          <div className="hero-float-card"><span><Database size={15} /></span><div><strong>Sales overview</strong><small>12,480 rows · updated just now</small></div><i><ShieldCheck size={14} /></i></div>
        </div>
      </section>
      <section className="trust-strip"><span>BUILT FOR CLEARER DECISIONS</span><i /><span>Explore</span><i /><span>Understand</span><i /><span>Visualize</span><i /><span>Share with confidence</span></section>
      <section className="marketing-section feature-section" id="features">
        <div className="marketing-section-heading"><div className="section-eyebrow">A THOUGHTFUL TOOLKIT</div><h2>Everything you need to get<br />from rows to understanding.</h2><p>A practical analytics workspace for the parts of data work that matter most.</p></div>
        <div className="feature-grid">{features.map(({ icon: Icon, title, copy }, index) => <article className="feature-card" key={title}><span className={`feature-icon feature-icon-${index}`}><Icon size={20} /></span><h3>{title}</h3><p>{copy}</p><a href="#how-it-works">Learn more <ArrowRight size={13} /></a></article>)}</div>
      </section>
      <section className="how-section" id="how-it-works">
        <div className="how-copy"><div className="section-eyebrow">FROM FILE TO FINDING</div><h2>A clear path through your data.</h2><p>Start with the data you already have. Clarity gives you a calm place to investigate it without getting in your way.</p><Link to={mainAction} className="text-button">{user ? 'Go to your dashboard' : 'Create your account'} <ArrowRight size={14} /></Link></div>
        <div className="steps-list"><article><span>01</span><div><h3>Bring in a dataset</h3><p>Upload a CSV or Excel file. It’s stored privately in your account for later.</p></div></article><article><span>02</span><div><h3>Explore the details</h3><p>Search records, review column types, and prepare the data you want to use.</p></div></article><article><span>03</span><div><h3>Visualize and learn</h3><p>Build charts and review statistics calculated directly from your dataset.</p></div></article></div>
      </section>
      <section className="closing-cta"><div><div className="section-eyebrow">YOUR NEXT INSIGHT STARTS HERE</div><h2>Make room for a better question.</h2><p>Start with a spreadsheet and see where your data takes you.</p></div><Link to={mainAction} className="primary-button">{user ? 'Open dashboard' : 'Get started for free'} <ArrowRight size={15} /></Link></section>
    </main>
    <footer className="marketing-footer"><Link to="/" className="marketing-brand"><Brand /></Link><span>Thoughtful analytics for curious minds.</span><nav><a href="#features">Features</a><a href="#how-it-works">How it works</a><Link to="/login">Log in</Link></nav><small>© {new Date().getFullYear()} Clarity. Your data stays yours.</small></footer>
  </div>;
}

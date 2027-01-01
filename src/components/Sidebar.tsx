import {
  BarChart3,
  CircleHelp,
  Database,
  LayoutDashboard,
  Plus,
  Settings2,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import type { Dataset, PageName } from '../types';

const navigation: { name: PageName; icon: typeof LayoutDashboard }[] = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Datasets', icon: Database },
  { name: 'Chart builder', icon: BarChart3 },
  { name: 'Analytics', icon: Sparkles },
  { name: 'Data pipeline', icon: Workflow },
];

interface SidebarProps {
  activePage: PageName;
  onNavigate: (page: PageName) => void;
  activeDatasetId: string;
  datasets: Dataset[];
  onSelectDataset: (dataset: Dataset) => void;
  userName: string;
  userEmail: string;
  onAccount: () => void;
  onAddDataset: () => void;
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ activePage, onNavigate, activeDatasetId, datasets, onSelectDataset, userName, userEmail, onAccount, onAddDataset, open, onClose }: SidebarProps) {
  return (
    <>
      {open && <button className="mobile-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><BarChart3 size={19} strokeWidth={2.6} /></div>
          <span className="brand-name">clarity<span className="brand-dot">.</span></span>
          <button className="icon-button mobile-close" onClick={onClose} aria-label="Close menu"><X size={18} /></button>
        </div>

        <div className="workspace-switcher">
          <span className="workspace-avatar">A</span>
          <span className="workspace-copy"><strong>Acme workspace</strong><small>Free plan</small></span>
          <span className="workspace-plan">FREE</span>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-item ${activePage === name ? 'nav-active' : ''}`}
              onClick={() => { onNavigate(name); onClose(); }}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{name}</span>
              {name === 'Datasets' && <span className="nav-count">{datasets.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-section-heading">
          <span className="nav-label">YOUR DATASETS</span>
          <button className="tiny-icon-button" aria-label="Add dataset" onClick={onAddDataset}><Plus size={16} /></button>
        </div>
        {datasets.slice(0, 5).map((dataset, index) => (
          <button className={`dataset-nav-item ${dataset.id === activeDatasetId ? 'dataset-nav-active' : ''}`} key={dataset.id} onClick={() => onSelectDataset(dataset)}>
            <span className={`dataset-bullet ${['bullet-violet', 'bullet-blue', 'bullet-orange'][index % 3]}`} />{dataset.name}
          </button>
        ))}

        <div className="sidebar-spacer" />
        <div className="upgrade-card">
          <div className="upgrade-icon"><Sparkles size={16} /></div>
          <strong>Your data stays yours</strong>
          <p>Files are stored privately and accessible only to your signed-in account.</p>
        </div>
        <button className="nav-item support-link" onClick={() => window.alert('Help: upload a CSV or Excel file to start exploring your data.')}>
          <CircleHelp size={18} strokeWidth={1.8} /><span>Help & support</span>
        </button>
        <button className="profile-button" onClick={onAccount}>
          <span className="profile-avatar">{userName.slice(0, 1).toUpperCase()}</span>
          <span className="profile-copy"><strong>{userName}</strong><small>{userEmail}</small></span>
          <Settings2 size={16} className="muted" />
        </button>
      </aside>
    </>
  );
}

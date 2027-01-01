import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Check, ChevronDown, CircleHelp,
  Database, FileSpreadsheet, Filter, LayoutGrid, Menu, Plus, Search, Trash2,
  Sparkles, Upload, WandSparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChartPanel, { type ChartConfig } from './components/ChartPanel';
import DataTable from './components/DataTable';
import Sidebar from './components/Sidebar';
import { useAuth } from './auth/AuthProvider';
import { sampleDatasets } from './data/samples';
import type { DataRow, Dataset, PageName } from './types';
import { deleteDataset, downloadDataset, listDatasets, uploadDataset, type DatasetRecord } from './services/datasets';
import {
  categoryColumns, categorySummary, dropMissing, fillMissing, formatBytes,
  formatNumber, inferType, interpretQuestion, numericColumns, parseFile,
  summaryFor, uniqueRows,
} from './utils/data';

type PipelineAction = 'deduplicate' | 'drop-missing' | 'fill-missing' | 'sort' | 'filter' | 'select';

function makeDataset(name: string, rows: DataRow[], source: string): Dataset {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, source, rows, originalRows: rows, updatedAt: new Date().toLocaleDateString() };
}

function defaultChart(rows: DataRow[]): ChartConfig {
  const numbers = numericColumns(rows);
  const categories = categoryColumns(rows);
  return {
    kind: categories.length ? 'bar' : 'line',
    xKey: categories[0] ?? numbers[0] ?? '',
    yKey: numbers[0] ?? '',
    title: 'Dataset overview',
    color: '#6558d3',
  };
}

function datasetFromRecord(record: DatasetRecord, rows: DataRow[] = []): Dataset {
  return {
    id: record.id,
    name: record.file_name.replace(/\.(csv|xlsx)$/i, ''),
    source: record.file_name,
    sizeBytes: record.byte_size,
    rows,
    originalRows: rows,
    updatedAt: new Date(record.created_at).toLocaleDateString(),
    remoteId: record.id,
    persistedRowCount: record.row_count,
    persistedColumnCount: record.column_count,
  };
}

function datasetRowCount(dataset: Dataset): number {
  return dataset.remoteId && dataset.originalRows.length === 0
    ? dataset.persistedRowCount ?? 0
    : dataset.rows.length;
}

function datasetColumnCount(dataset: Dataset): number {
  return dataset.remoteId && dataset.originalRows.length === 0
    ? dataset.persistedColumnCount ?? 0
    : Object.keys(dataset.rows[0] ?? {}).length;
}

async function openStoredDataset(record: DatasetRecord): Promise<Dataset> {
  const file = await downloadDataset(record);
  const rows = await parseFile(file);
  if (!rows.length) throw new Error('This stored dataset no longer contains any readable records.');
  return datasetFromRecord(record, rows);
}

function AnalyticsWorkspace() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initialSearch = useRef(location.search);
  const userId = user?.id;
  const firstSample = sampleDatasets[0];
  const [datasets, setDatasets] = useState<Dataset[]>(sampleDatasets.map((sample) => makeDataset(sample.name, sample.rows, 'Sample dataset')));
  const [remoteRecords, setRemoteRecords] = useState<DatasetRecord[]>([]);
  const [remoteLoadingId, setRemoteLoadingId] = useState('');
  const [remoteError, setRemoteError] = useState('');
  const [activeDatasetId, setActiveDatasetId] = useState(() => `${Date.now()}-initial`);
  const [activePage, setActivePage] = useState<PageName>('Overview');
  const [chart, setChart] = useState<ChartConfig>(() => defaultChart(firstSample.rows));
  const [question, setQuestion] = useState('');
  const [queryNotice, setQueryNotice] = useState('');
  const [toast, setToast] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pipelineAction, setPipelineAction] = useState<PipelineAction>('deduplicate');
  const [pipelineColumn, setPipelineColumn] = useState(() => Object.keys(firstSample.rows[0]).find((key) => inferType(firstSample.rows.map((row) => row[key])) === 'Text') ?? Object.keys(firstSample.rows[0])[0]);
  const [filterValue, setFilterValue] = useState('');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(Object.keys(firstSample.rows[0]));
  const [pipelineLog, setPipelineLog] = useState<string[]>(['Dataset loaded and ready to explore']);
  const fileInput = useRef<HTMLInputElement>(null);

  const activeDataset = datasets.find((dataset) => dataset.id === activeDatasetId) ?? datasets[0];
  const rows = activeDataset?.rows ?? [];
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const numbers = numericColumns(rows);
  const categories = categoryColumns(rows);
  const currentSummary = numbers.length ? summaryFor(rows, numbers[0]) : null;
  const accountName = user?.name.trim() || user?.email.split('@')[0] || 'Account';
  const totalCells = datasets.reduce((total, dataset) => {
    return total + datasetRowCount(dataset) * datasetColumnCount(dataset);
  }, 0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const params = new URLSearchParams(initialSearch.current);
    void (async () => {
      try {
        const records = await listDatasets();
        if (!active) return;
        setRemoteRecords(records);
        const storedDatasets = records.map((record) => datasetFromRecord(record));
        setDatasets((current) => [...storedDatasets, ...current.filter((dataset) => !dataset.remoteId)]);
        const requestedId = params.get('dataset');
        if (requestedId) {
          const record = records.find((item) => item.id === requestedId);
          if (!record) throw new Error('Dataset could not be found or is not accessible to this account.');
          setRemoteLoadingId(record.id);
          const loaded = await openStoredDataset(record);
          if (!active) return;
          setDatasets((current) => current.map((dataset) => dataset.id === loaded.id ? loaded : dataset));
          setActiveDatasetId(loaded.id);
          setChart(defaultChart(loaded.rows));
          setPipelineColumn(Object.keys(loaded.rows[0]).find((key) => inferType(loaded.rows.map((row) => row[key])) === 'Text') ?? Object.keys(loaded.rows[0])[0]);
          setSelectedColumns(Object.keys(loaded.rows[0]));
          setPipelineLog(['Dataset reopened from your private account storage']);
          setRemoteLoadingId('');
          navigate('/workspace', { replace: true });
        }
        if (params.get('upload') === '1') {
          fileInput.current?.click();
          navigate('/workspace', { replace: true });
        }
      } catch (loadError) {
        if (active) setRemoteError(loadError instanceof Error ? loadError.message : 'Your dataset could not be loaded.');
      } finally {
        if (active) setRemoteLoadingId('');
      }
    })();
    return () => { active = false; };
  }, [navigate, userId]);

  function showToast(message: string, isError = false) {
    setToast(message);
    setToastIsError(isError);
    window.setTimeout(() => setToast(''), 3200);
  }

  function selectDataset(dataset: Dataset, navigate = false) {
    setActiveDatasetId(dataset.id);
    setChart(defaultChart(dataset.rows));
    setPipelineColumn(Object.keys(dataset.rows[0] ?? {}).find((key) => inferType(dataset.rows.map((row) => row[key])) === 'Text') ?? Object.keys(dataset.rows[0] ?? {})[0] ?? '');
    setSelectedColumns(Object.keys(dataset.rows[0] ?? {}));
    setPipelineLog(['Dataset loaded and ready to explore']);
    if (navigate) setActivePage('Datasets');
  }

  async function openDataset(dataset: Dataset, navigateToDatasets = false) {
    if (!dataset.remoteId || dataset.originalRows.length) {
      selectDataset(dataset, navigateToDatasets);
      return;
    }
    const record = remoteRecords.find((item) => item.id === dataset.remoteId);
    if (!record) {
      showToast('Dataset could not be found or is not accessible to this account.', true);
      return;
    }
    setRemoteLoadingId(dataset.id);
    setRemoteError('');
    try {
      const loaded = await openStoredDataset(record);
      setDatasets((current) => current.map((item) => item.id === loaded.id ? loaded : item));
      selectDataset(loaded, navigateToDatasets);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'The stored dataset could not be opened.';
      setRemoteError(message);
      showToast(message, true);
    } finally {
      setRemoteLoadingId('');
    }
  }

  function loadSample(id: string) {
    const sample = sampleDatasets.find((item) => item.id === id);
    if (!sample) return;
    const dataset = makeDataset(sample.name, sample.rows, 'Sample dataset');
    setDatasets((current) => [dataset, ...current.filter((item) => item.name !== sample.name || item.source !== 'Sample dataset')]);
    selectDataset(dataset, true);
    showToast(`${sample.name} is ready to explore`);
  }

  async function removeDataset(dataset: Dataset) {
    if (!dataset.remoteId) return;
    if (!window.confirm(`Permanently delete “${dataset.source}” and its stored file?`)) return;
    setRemoteError('');
    try {
      await deleteDataset(dataset.remoteId);
      setRemoteRecords((current) => current.filter((record) => record.id !== dataset.remoteId));
      setDatasets((current) => current.filter((item) => item.id !== dataset.id));
      if (activeDataset.id === dataset.id) {
        const sample = datasets.find((item) => !item.remoteId && item.id !== dataset.id);
        if (sample) selectDataset(sample, true);
      }
      showToast('Dataset and stored file deleted');
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : 'Dataset could not be deleted.';
      setRemoteError(message);
      showToast(message, true);
    }
  }

  async function handleFile(file?: File) {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      showToast('File is larger than the 50 MB upload limit.', true);
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    setUploading(true);
    try {
      const parsed = await parseFile(file);
      if (!parsed.length) throw new Error('This file has no data rows. Add a header row and at least one record.');
      if (!Object.keys(parsed[0]).length) throw new Error('Could not find column headers. Check that the first row contains column names.');
      if (!user) throw new Error('Your sign-in session is no longer available. Please log in and try again.');
      const record = await uploadDataset(file, parsed.length, Object.keys(parsed[0]).length);
      const dataset = datasetFromRecord(record, parsed);
      setRemoteRecords((current) => [record, ...current.filter((item) => item.id !== record.id)]);
      setDatasets((current) => [dataset, ...current]);
      selectDataset(dataset, true);
      showToast(`${file.name} uploaded successfully`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'The file could not be read.', true);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    void handleFile(event.dataTransfer.files[0]);
  }

  function runQuery(text = question) {
    if (!text.trim()) {
      setQueryNotice('Enter a question to get a chart suggestion.');
      return;
    }
    const suggestion = interpretQuestion(text, rows);
    if (!suggestion) {
      setQueryNotice('This dataset needs at least one numeric and one category column for a chart suggestion.');
      return;
    }
    setChart((current) => ({ ...current, ...suggestion }));
    setQueryNotice(`${suggestion.explanation} This local helper uses simple keyword matching; no AI service is configured.`);
    setActivePage('Chart builder');
  }

  function applyPipeline() {
    if (pipelineAction === 'filter' && !filterValue.trim()) {
      showToast('Enter a value to filter for.', true);
      return;
    }
    let updated = rows;
    let message = '';
    switch (pipelineAction) {
      case 'deduplicate': {
        updated = uniqueRows(rows);
        message = `Removed ${rows.length - updated.length} duplicate rows`;
        break;
      }
      case 'drop-missing': {
        updated = dropMissing(rows);
        message = `Removed ${rows.length - updated.length} rows with missing values`;
        break;
      }
      case 'fill-missing':
        updated = fillMissing(rows);
        message = 'Filled missing cells with “Not specified”';
        break;
      case 'sort':
        updated = [...rows].sort((a, b) => String(a[pipelineColumn] ?? '').localeCompare(String(b[pipelineColumn] ?? ''), undefined, { numeric: true }));
        message = `Sorted rows by ${pipelineColumn}`;
        break;
      case 'filter':
        updated = rows.filter((row) => String(row[pipelineColumn] ?? '').toLowerCase().includes(filterValue.trim().toLowerCase()));
        message = `Kept ${updated.length} rows matching “${filterValue}” in ${pipelineColumn}`;
        break;
      case 'select':
        if (!selectedColumns.length) {
          showToast('Choose at least one column to keep.');
          return;
        }
        updated = rows.map((row) => Object.fromEntries(selectedColumns.filter((column) => column in row).map((column) => [column, row[column]])));
        message = `Kept ${selectedColumns.length} selected columns`;
        break;
    }
    setDatasets((current) => current.map((dataset) => dataset.id === activeDataset.id ? { ...dataset, rows: updated } : dataset));
    setPipelineLog((current) => [message, ...current].slice(0, 5));
    if (pipelineAction === 'select') setChart((current) => ({ ...current, xKey: selectedColumns[0] ?? '', yKey: selectedColumns.find((key) => numericColumns(updated).includes(key)) ?? '' }));
    showToast(message);
  }

  function resetPipeline() {
    const originalRows = activeDataset.originalRows;
    setDatasets((current) => current.map((dataset) => dataset.id === activeDataset.id ? { ...dataset, rows: originalRows } : dataset));
    setChart(defaultChart(originalRows));
    setPipelineColumn(Object.keys(originalRows[0] ?? {}).find((key) => inferType(originalRows.map((row) => row[key])) === 'Text') ?? Object.keys(originalRows[0] ?? {})[0] ?? '');
    setSelectedColumns(Object.keys(originalRows[0] ?? {}));
    setPipelineLog(['Restored the original dataset']);
    showToast('Original dataset restored');
  }

  function changePage(page: PageName) {
    setActivePage(page);
    setMobileNavOpen(false);
  }

  const pageHeading: Record<PageName, string> = {
    Overview: 'Your data, in focus.',
    Datasets: 'Your datasets',
    'Chart builder': 'Chart builder',
    Analytics: 'Analytics',
    'Data pipeline': 'Data pipeline',
  };

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        onNavigate={changePage}
        activeDatasetId={activeDataset.id}
        datasets={datasets}
        onSelectDataset={(dataset) => { void openDataset(dataset, true); }}
        userName={accountName}
        userEmail={user?.email ?? ''}
        onAccount={() => navigate('/settings')}
        onAddDataset={() => fileInput.current?.click()}
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            <button className="menu-toggle icon-button" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
            <span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{activePage}</strong>
          </div>
          <div className="topbar-actions">
            <button className="top-search" onClick={() => setActivePage('Datasets')}><Search size={15} /><span>Browse datasets...</span></button>
            <button className="help-button" aria-label="Help" onClick={() => showToast('Tip: start with a sample dataset or upload your own CSV or Excel file.')}><CircleHelp size={18} /></button>
            <span className="topbar-divider" />
            <button className="top-avatar top-avatar-button" aria-label="Account settings" onClick={() => navigate('/settings')}>{accountName.slice(0, 1).toUpperCase()}</button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-title-row">
            <div>            <div className="eyebrow">{activePage === 'Overview' ? new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase() : 'DATA WORKSPACE'}</div><h1>{pageHeading[activePage]}</h1><p>{activePage === 'Overview' ? 'A clear view of what’s happening across your workspace.' : `Explore and understand ${activeDataset?.name ?? 'your data'} with clarity.`}</p></div>
            <div className="title-actions">
              <button className="secondary-button" onClick={() => changePage('Datasets')}><Database size={16} />Browse data</button>
              <button className="primary-button" onClick={() => fileInput.current?.click()}><Plus size={17} />Import data</button>
              <input ref={fileInput} className="visually-hidden" type="file" accept=".csv,.xlsx" onChange={(event) => void handleFile(event.target.files?.[0])} />
            </div>
          </div>
          {remoteError && <div className="workspace-error" role="alert">{remoteError}<button onClick={() => setRemoteError('')}>Dismiss</button></div>}

          {activePage === 'Overview' && <OverviewPage
            dataset={activeDataset} rows={rows} datasetCount={datasets.length} cells={totalCells} summary={currentSummary}
            chart={chart} onChartChange={setChart} onNavigate={changePage} onLoadSample={loadSample}
            onDrop={handleDrop} onUpload={() => fileInput.current?.click()} uploading={uploading}
            onSelectDataset={openDataset} datasets={datasets}
          />}
          {activePage === 'Datasets' && <DatasetsPage
            datasets={datasets} activeDataset={activeDataset} rows={rows} onSelect={openDataset} onDelete={removeDataset}
            onDrop={handleDrop} onUpload={() => fileInput.current?.click()} uploading={uploading} onLoadSample={loadSample}
            remoteLoadingId={remoteLoadingId}
          />}
          {activePage === 'Chart builder' && <ChartBuilderPage
            rows={rows} chart={chart} onChartChange={setChart} question={question} onQuestionChange={setQuestion}
            notice={queryNotice} onRunQuery={() => runQuery()} onSuggestion={(text) => { setQuestion(text); runQuery(text); }}
          />}
          {activePage === 'Analytics' && <AnalyticsPage rows={rows} numbers={numbers} categories={categories} />}
          {activePage === 'Data pipeline' && <PipelinePage
            rows={rows} columns={columns} action={pipelineAction} onActionChange={setPipelineAction}
            column={pipelineColumn} onColumnChange={setPipelineColumn} filterValue={filterValue}
            onFilterValueChange={setFilterValue} selectedColumns={selectedColumns}
            onSelectedColumnsChange={setSelectedColumns} onApply={applyPipeline} onReset={resetPipeline} log={pipelineLog}
          />}
        </div>
        <footer className="app-footer"><span>Clarity workspace <i /> All changes saved</span><span>Made for curious minds <Sparkles size={12} /></span></footer>
      </main>
      {toast && <div className={`toast-message ${toastIsError ? 'toast-error' : ''}`} role={toastIsError ? 'alert' : 'status'}>{toastIsError ? <CircleHelp size={16} /> : <Check size={16} />}{toast}</div>}
    </div>
  );
}

interface OverviewProps {
  dataset: Dataset; rows: DataRow[]; datasetCount: number; cells: number; summary: ReturnType<typeof summaryFor>;
  chart: ChartConfig; onChartChange: (config: ChartConfig) => void; onNavigate: (page: PageName) => void;
  onLoadSample: (id: string) => void; onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onUpload: () => void; uploading: boolean; onSelectDataset: (dataset: Dataset, navigate?: boolean) => void; datasets: Dataset[];
}

function OverviewPage(props: OverviewProps) {
  const { dataset, rows, datasetCount, cells, summary, chart, onChartChange, onNavigate, onLoadSample, onDrop, onUpload, uploading, onSelectDataset, datasets } = props;
  return <>
    <section className="metric-grid">
      <MetricCard label="Total records" value={rows.length.toLocaleString()} change="Across active dataset" icon={<Database size={17} />} trend="neutral" />
      <MetricCard label="Data points" value={cells.toLocaleString()} change={`${datasetCount} datasets in workspace`} icon={<LayoutGrid size={17} />} trend="neutral" />
      <MetricCard label="Active columns" value={String(rows[0] ? Object.keys(rows[0]).length : 0)} change={`In ${dataset.name}`} icon={<FileSpreadsheet size={17} />} trend="neutral" />
      <MetricCard label={summary ? `Total ${numericColumns(rows)[0]}` : 'Last updated'} value={summary ? formatNumber(summary.total) : dataset.updatedAt} change={summary ? `Average ${formatNumber(summary.average)}` : 'Your workspace is current'} icon={<ArrowUpRight size={17} />} trend="positive" />
    </section>

    <div className="overview-grid">
      <div className="overview-main">
        <div className="section-heading"><div><h2>At a glance</h2><p>A quick look at your selected dataset</p></div><button className="text-button" onClick={() => onNavigate('Analytics')}>View analytics <ArrowRight size={14} /></button></div>
        <ChartPanel rows={rows} config={chart} onChange={onChartChange} compact />
        <section className="content-card preview-card">
          <div className="card-heading"><div><h3>Data preview</h3><p>{dataset.name} <span className="meta-divider">·</span> first records</p></div><button className="text-button" onClick={() => onNavigate('Datasets')}>View all <ArrowRight size={14} /></button></div>
          <DataTable rows={rows} compact />
        </section>
      </div>
      <aside className="overview-side">
        <div className="section-heading"><div><h2>Quick actions</h2><p>Pick up where you left off</p></div></div>
        <div className="quick-actions">
          <button onClick={onUpload}><span className="action-icon action-purple"><Upload size={17} /></span><span><strong>Import a dataset</strong><small>CSV or Excel, up to 50 MB</small></span><ArrowRight size={15} /></button>
          <button onClick={() => onNavigate('Chart builder')}><span className="action-icon action-blue"><BarChart3 size={17} /></span><span><strong>Build a chart</strong><small>Visualize your data</small></span><ArrowRight size={15} /></button>
          <button onClick={() => onNavigate('Data pipeline')}><span className="action-icon action-green"><WandSparkles size={17} /></span><span><strong>Clean your data</strong><small>Prepare a dataset</small></span><ArrowRight size={15} /></button>
        </div>
        <div className="content-card recent-card">
          <div className="card-heading"><div><h3>Recent datasets</h3><p>Recently available in this workspace</p></div><button className="icon-button" aria-label="Browse datasets" onClick={() => onNavigate('Datasets')}><ArrowRight size={16} /></button></div>
          <div className="recent-list">{datasets.slice(0, 4).map((item, index) => (
            <button className={`recent-item ${item.id === dataset.id ? 'recent-selected' : ''}`} key={item.id} onClick={() => onSelectDataset(item)}>
              <span className={`file-icon file-tone-${index % 4}`}><FileSpreadsheet size={16} /></span>
              <span className="recent-copy"><strong>{item.name}</strong><small>{datasetRowCount(item)} rows <span>·</span> {datasetColumnCount(item)} columns</small></span>
              {item.id === dataset.id && <span className="active-mark"><Check size={12} /></span>}
            </button>
          ))}</div>
        </div>
        <div className="sample-callout">
          <div className="sample-callout-icon"><Sparkles size={16} /></div><div><strong>Just exploring?</strong><p>Try a sample dataset to see what Clarity can do.</p></div>
          <div className="sample-buttons">{sampleDatasets.map((sample) => <button key={sample.id} onClick={() => onLoadSample(sample.id)}>{sample.category}<ArrowDownRight size={12} /></button>)}</div>
        </div>
      </aside>
    </div>
    <div className="drop-zone-inline" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      <span><Upload size={15} /> Drop a CSV or Excel file anywhere in this space</span><button onClick={onUpload}>{uploading ? 'Importing…' : 'Choose file'}</button>
    </div>
  </>;
}

function MetricCard({ label, value, change, icon, trend }: { label: string; value: string; change: string; icon: React.ReactNode; trend: 'positive' | 'negative' | 'neutral' }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon metric-icon-${trend}`}>{icon}</span></div><div className="metric-value">{value}</div><div className="metric-change">{trend === 'positive' ? <ArrowUpRight size={13} /> : null}<span>{change}</span></div></div>;
}

interface DatasetPageProps {
  datasets: Dataset[]; activeDataset: Dataset; rows: DataRow[]; onSelect: (dataset: Dataset, navigate?: boolean) => void;
  onDelete: (dataset: Dataset) => void; remoteLoadingId: string;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void; onUpload: () => void; uploading: boolean; onLoadSample: (id: string) => void;
}

function DatasetsPage({ datasets, activeDataset, rows, onSelect, onDelete, remoteLoadingId, onDrop, onUpload, uploading, onLoadSample }: DatasetPageProps) {
  const [tab, setTab] = useState<'all' | 'samples'>('all');
  const availableDatasets = tab === 'samples' ? datasets.filter((dataset) => dataset.source === 'Sample dataset') : datasets;
  return <div className="dataset-page-layout">
    <div className="dataset-main-column">
      <div className="dataset-switcher-row"><div className="segmented-control"><button className={tab === 'all' ? 'segment-active' : ''} onClick={() => setTab('all')}>All datasets <span>{datasets.length}</span></button><button className={tab === 'samples' ? 'segment-active' : ''} onClick={() => setTab('samples')}>Samples</button></div><button className="secondary-button compact-button" onClick={onUpload}><Upload size={15} />{uploading ? 'Importing…' : 'Upload file'}</button></div>
      <div className="dataset-list">{availableDatasets.map((dataset, index) => (
        <button key={dataset.id} className={`dataset-list-item ${dataset.id === activeDataset.id ? 'dataset-list-active' : ''}`} onClick={() => onSelect(dataset)} disabled={remoteLoadingId === dataset.id} aria-busy={remoteLoadingId === dataset.id}>
          <span className={`file-icon file-tone-${index % 4}`}><FileSpreadsheet size={17} /></span>
          <span className="dataset-list-copy"><strong>{remoteLoadingId === dataset.id ? 'Opening dataset…' : dataset.name}</strong><small>{dataset.source} <span>·</span> Updated {dataset.updatedAt}</small></span>
          <span className="dataset-shape">{datasetRowCount(dataset)} rows <i /> {datasetColumnCount(dataset)} cols</span>
          <ChevronDown size={16} className="dataset-chevron" />
        </button>
      ))}</div>
      {tab === 'samples' && <div className="sample-library">
        <div className="section-heading"><div><h2>Explore sample data</h2><p>Ready-made datasets to help you get started.</p></div></div>
        <div className="sample-grid">{sampleDatasets.map((sample) => <div className="sample-card" key={sample.id}><span className="sample-badge">{sample.category}</span><h3>{sample.name}</h3><p>{sample.description}</p><button className="text-button" onClick={() => onLoadSample(sample.id)}>Load dataset <ArrowRight size={14} /></button></div>)}</div>
      </div>}
      <section className="content-card dataset-data-card">
        <div className="card-heading"><div><h3>{activeDataset.name}</h3><p>{datasetRowCount(activeDataset).toLocaleString()} rows <span className="meta-divider">·</span> {datasetColumnCount(activeDataset)} columns <span className="meta-divider">·</span> {activeDataset.source}</p></div><span className="dataset-ready"><i /> Ready</span></div>
        <DataTable rows={rows} />
      </section>
    </div>
    <aside className="dataset-side-column">
      <div className="upload-card" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
        <div className="upload-card-icon"><Upload size={20} /></div><h3>Bring your own data</h3><p>Upload a CSV or Excel spreadsheet and start exploring right away.</p>
        <button className="primary-button upload-choose-button" onClick={onUpload}><Upload size={15} />{uploading ? 'Importing…' : 'Choose a file'}</button>
        <div className="upload-footnote">or drag and drop it here</div>
        <div className="file-format-tags"><span>.CSV</span><span>.XLSX</span><span>50 MB max</span></div>
      </div>
      <div className="content-card dataset-details"><div className="card-heading"><div><h3>Dataset details</h3><p>Current selection</p></div><Database size={16} className="muted" /></div>
        <dl><div><dt>File name</dt><dd>{activeDataset.source}</dd></div><div><dt>File size</dt><dd>{activeDataset.sizeBytes === undefined ? 'Sample data' : formatBytes(activeDataset.sizeBytes)}</dd></div><div><dt>Records</dt><dd>{datasetRowCount(activeDataset).toLocaleString()}</dd></div><div><dt>Columns</dt><dd>{datasetColumnCount(activeDataset)}</dd></div></dl>
        <h4>Column types</h4>{Object.keys(rows[0] ?? {}).map((column) =>         <div className="column-detail-row" key={column}><span className={`column-type ${inferType(rows.map((row) => row[column])) === 'Number' ? 'type-number' : ''}`}>{inferType(rows.map((row) => row[column])) === 'Number' ? '123' : inferType(rows.map((row) => row[column])) === 'Date' ? 'D' : 'Aa'}</span><span>{column}</span><small>{inferType(rows.map((row) => row[column]))}</small></div>)}
        {activeDataset.remoteId && <button className="delete-stored-dataset" onClick={() => onDelete(activeDataset)}><Trash2 size={14} />Delete uploaded dataset</button>}
      </div>
    </aside>
  </div>;
}

interface BuilderProps {
  rows: DataRow[]; chart: ChartConfig; onChartChange: (config: ChartConfig) => void; question: string;
  onQuestionChange: (value: string) => void; notice: string; onRunQuery: () => void; onSuggestion: (text: string) => void;
}

function ChartBuilderPage({ rows, chart, onChartChange, question, onQuestionChange, notice, onRunQuery, onSuggestion }: BuilderProps) {
  const suggestions = rows[0] ? [
    `Show ${numericColumns(rows)[0] ?? 'values'} by ${categoryColumns(rows)[0] ?? 'category'}`,
    'Find the top 5 categories by value',
    `Show ${numericColumns(rows)[0] ?? 'values'} trends over time`,
  ] : [];
  return <div className="builder-layout">
    <div className="query-card">
      <div className="query-card-intro"><span className="query-spark"><Sparkles size={18} /></span><div><h2>Ask a question about your data</h2><p>Describe what you’d like to explore and get a chart suggestion.</p></div></div>
      <div className="query-input-row"><input value={question} onChange={(event) => onQuestionChange(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') onRunQuery(); }} placeholder="e.g. Show monthly sales trends" aria-label="Ask about your data" /><button className="primary-button" onClick={onRunQuery}><WandSparkles size={15} />Suggest a chart</button></div>
      <div className="query-suggestions"><span>TRY</span>{suggestions.map((text) => <button key={text} onClick={() => onSuggestion(text)}>{text}</button>)}</div>
      {notice && <div className="query-notice"><CircleHelp size={14} /><span>{notice}</span></div>}
      <div className="local-ai-note"><span className="local-note-dot" /><span><strong>Local query helper</strong> — uses simple keyword matching. No AI API is connected, so suggestions are not generated by an AI model.</span></div>
    </div>
    <div className="builder-heading"><div><h2>Customize your visualization</h2><p>Configure a chart from the actual records in <strong>{rows.length.toLocaleString()} rows</strong>.</p></div><button className="secondary-button" onClick={() => onChartChange(defaultChart(rows))}>Reset chart</button></div>
    <ChartPanel rows={rows} config={chart} onChange={onChartChange} />
    <div className="content-card builder-preview"><div className="card-heading"><div><h3>Source data</h3><p>Preview of the data used in your chart</p></div><span className="data-source-pill"><i /> Live dataset</span></div><DataTable rows={rows} compact /></div>
  </div>;
}

function AnalyticsPage({ rows, numbers, categories }: { rows: DataRow[]; numbers: string[]; categories: string[] }) {
  const [selectedMetric, setSelectedMetric] = useState(numbers[0] ?? '');
  const [selectedCategory, setSelectedCategory] = useState(categories[0] ?? '');
  const summary = selectedMetric ? summaryFor(rows, selectedMetric) : null;
  const byCategory = selectedCategory && selectedMetric ? categorySummary(rows, selectedCategory, selectedMetric).slice(0, 6) : [];
  const maxAmount = Math.max(...byCategory.map((item) => item.total), 1);
  const top = byCategory[0];
  return <div className="analytics-page">
    <div className="analytics-controls"><div><strong>Analyze</strong><span>Summarize actual values in this dataset.</span></div><label>Metric<select value={selectedMetric} onChange={(event) => setSelectedMetric(event.target.value)}>{numbers.map((key) => <option key={key}>{key}</option>)}</select></label><label>Group by<select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>{categories.map((key) => <option key={key}>{key}</option>)}</select></label></div>
    {summary ? <>
      <div className="section-heading analytics-section-title"><div><h2>{selectedMetric} summary</h2><p>Calculated from {rows.length.toLocaleString()} records in the current dataset.</p></div><span className="data-source-pill"><i /> Computed live</span></div>
      <div className="analytics-stat-grid"><MetricCard label="Total" value={formatNumber(summary.total)} change={`Sum of ${selectedMetric}`} icon={<LayoutGrid size={17} />} trend="neutral" /><MetricCard label="Average" value={formatNumber(summary.average)} change={`Mean ${selectedMetric}`} icon={<Sparkles size={17} />} trend="positive" /><MetricCard label="Minimum" value={formatNumber(summary.min)} change={`Lowest ${selectedMetric}`} icon={<ArrowDownRight size={17} />} trend="negative" /><MetricCard label="Maximum" value={formatNumber(summary.max)} change={`Highest ${selectedMetric}`} icon={<ArrowUpRight size={17} />} trend="positive" /></div>
      <div className="analytics-grid">
        <div className="content-card distribution-card"><div className="card-heading"><div><h3>{selectedMetric} by {selectedCategory}</h3><p>Top categories, ordered by total value</p></div><Filter size={16} className="muted" /></div>
          {byCategory.length ? <div className="bar-list">{byCategory.map((item, index) => <div className="bar-list-item" key={item.name}><div className="bar-list-label"><span>{item.name}</span><strong>{formatNumber(item.total)}</strong></div><div className="bar-track"><span style={{ width: `${Math.max(3, (item.total / maxAmount) * 100)}%`, background: ['#6558d3', '#42a77a', '#ef9a5c', '#5b9bd5', '#d97598', '#87a55a'][index % 6] }} /></div></div>)}</div> : <div className="empty-analytics">No category values to summarize.</div>}
        </div>
        <div className="insight-card"><span className="insight-icon"><Sparkles size={17} /></span><div className="eyebrow">DATA INSIGHT</div><h3>{top ? `${top.name} leads` : 'Not enough data yet'}</h3><p>{top ? `${top.name} has the highest ${selectedMetric} total at ${formatNumber(top.total)}${summary.total ? `, accounting for ${((top.total / summary.total) * 100).toFixed(1)}% of the total.` : '.'}` : 'Add numeric and category columns to see a breakdown.'}</p><div className="insight-footnote">Automatically derived from your current dataset</div></div>
      </div>
      <div className="content-card analytics-table"><div className="card-heading"><div><h3>Dataset preview</h3><p>Underlying records used in this analysis</p></div></div><DataTable rows={rows} compact /></div>
    </> : <div className="empty-state"><Sparkles size={22} /><h3>No numeric columns found</h3><p>Analytics needs at least one numeric column. Load a dataset with numeric values to see summary statistics.</p></div>}
  </div>;
}

interface PipelineProps {
  rows: DataRow[]; columns: string[]; action: PipelineAction; onActionChange: (action: PipelineAction) => void;
  column: string; onColumnChange: (column: string) => void; filterValue: string; onFilterValueChange: (value: string) => void;
  selectedColumns: string[]; onSelectedColumnsChange: (columns: string[]) => void; onApply: () => void; onReset: () => void; log: string[];
}

function PipelinePage({ rows, columns, action, onActionChange, column, onColumnChange, filterValue, onFilterValueChange, selectedColumns, onSelectedColumnsChange, onApply, onReset, log }: PipelineProps) {
  const actionLabels: Record<PipelineAction, string> = {
    deduplicate: 'Remove duplicate rows', 'drop-missing': 'Remove rows with missing values',
    'fill-missing': 'Fill missing values', sort: 'Sort rows by column', filter: 'Filter rows by value', select: 'Select specific columns',
  };
  return <div className="pipeline-layout">
    <div className="pipeline-intro"><span className="pipeline-intro-icon"><WandSparkles size={18} /></span><div><h2>Prepare your dataset</h2><p>Apply a transformation to the current dataset. Changes update your preview, charts, and analytics.</p></div></div>
    <div className="pipeline-grid">
      <section className="content-card pipeline-config">
        <div className="card-heading"><div><h3>Configure transformation</h3><p>Choose an operation and apply it to {rows.length.toLocaleString()} records.</p></div><button className="text-button" onClick={onReset}>Reset data</button></div>
        <label className="form-field">Operation<select value={action} onChange={(event) => onActionChange(event.target.value as PipelineAction)}>{Object.entries(actionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {['sort', 'filter'].includes(action) && <label className="form-field">Column<select value={column} onChange={(event) => onColumnChange(event.target.value)}>{columns.map((key) => <option key={key}>{key}</option>)}</select></label>}
        {action === 'filter' && <label className="form-field">Contains value<input value={filterValue} onChange={(event) => onFilterValueChange(event.target.value)} placeholder="Enter text or value" /></label>}
        {action === 'select' && <label className="form-field">Columns to keep<select multiple value={selectedColumns} onChange={(event) => onSelectedColumnsChange(Array.from(event.target.selectedOptions, (option) => option.value))}>{columns.map((key) => <option key={key}>{key}</option>)}</select><small>Use Ctrl/Cmd to select multiple columns.</small></label>}
        <div className="operation-explainer"><CircleHelp size={15} /><span>{action === 'deduplicate' ? 'Keeps the first copy of each unique row.' : action === 'drop-missing' ? 'Removes a row if any cell is empty.' : action === 'fill-missing' ? 'Replaces empty cells with “Not specified”.' : action === 'sort' ? 'Sorts records in ascending order.' : action === 'filter' ? 'Keeps rows where the selected column contains your text.' : 'Creates a narrower dataset with only selected columns.'}</span></div>
        <button className="primary-button apply-operation" onClick={onApply}><WandSparkles size={15} />Apply transformation</button>
      </section>
      <section className="content-card pipeline-history">
        <div className="card-heading"><div><h3>Processing history</h3><p>Recent changes in this session</p></div><span className="history-count">{log.length}</span></div>
        <div className="history-list">{log.map((entry, index) => <div className="history-item" key={`${entry}-${index}`}><span className={`history-check ${index === 0 ? 'history-check-active' : ''}`}><Check size={12} /></span><span><strong>{entry}</strong><small>{index === 0 ? 'Just now' : `${index + 1} steps ago`}</small></span></div>)}</div>
      </section>
    </div>
    <section className="content-card pipeline-preview"><div className="card-heading"><div><h3>Live data preview</h3><p>Changes are applied immediately to your active dataset.</p></div><span className="data-source-pill"><i /> {rows.length} records</span></div><DataTable rows={rows} compact /></section>
  </div>;
}

export default AnalyticsWorkspace;

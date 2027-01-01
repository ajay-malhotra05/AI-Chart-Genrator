import { Download, MoreHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { ChartKind, DataRow } from '../types';
import { categorySummary, numericColumns, categoryColumns } from '../utils/data';

const colors = ['#6558d3', '#42a77a', '#ef9a5c', '#5b9bd5', '#d97598', '#87a55a'];
const chartOptions: { key: ChartKind; name: string }[] = [
  { key: 'bar', name: 'Bar' }, { key: 'line', name: 'Line' }, { key: 'area', name: 'Area' },
  { key: 'pie', name: 'Pie' }, { key: 'donut', name: 'Donut' }, { key: 'scatter', name: 'Scatter' },
];

export interface ChartConfig {
  kind: ChartKind;
  xKey: string;
  yKey: string;
  title: string;
  color: string;
}

interface ChartPanelProps {
  rows: DataRow[];
  config: ChartConfig;
  onChange: (config: ChartConfig) => void;
  compact?: boolean;
}

export default function ChartPanel({ rows, config, onChange, compact = false }: ChartPanelProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [downloadError, setDownloadError] = useState('');
  const numeric = numericColumns(rows);
  const categories = categoryColumns(rows);
  const xOptions = config.kind === 'scatter' ? numeric : categories.length ? categories : numeric;
  const yOptions = numeric;
  const grouped = config.kind !== 'scatter' && xOptions.some((key) => categories.includes(key))
    ? categorySummary(rows, config.xKey, config.yKey)
    : rows.map((row) => ({ name: String(row[config.xKey] ?? ''), total: typeof row[config.yKey] === 'number' ? row[config.yKey] as number : 0, ...row }));
  const requestedLimit = config.title.match(/\btop\s+(\d+)/i);
  const chartData = grouped.slice(0, Math.min(40, requestedLimit ? Number(requestedLimit[1]) : 40));

  async function downloadPng() {
    setDownloadError('');
    const svg = chartRef.current?.querySelector('svg');
    if (!svg) {
      setDownloadError('The chart is not ready to export.');
      return;
    }
    try {
      const source = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 700;
        const context = canvas.getContext('2d');
        if (!context) {
          URL.revokeObjectURL(url);
          setDownloadError('Your browser could not create the chart image.');
          return;
        }
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const link = document.createElement('a');
        link.download = `${config.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chart'}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        setDownloadError('Could not export this chart. Please try again.');
      };
      image.src = url;
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Could not export this chart.');
    }
  }

  const commonAxis = <><CartesianGrid vertical={false} stroke="#eef0f3" /><XAxis dataKey={config.kind === 'scatter' ? config.xKey : 'name'} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#9299a6' }} tickMargin={11} /><YAxis dataKey={config.kind === 'scatter' ? config.yKey : 'total'} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#9299a6' }} width={45} /><Tooltip cursor={{ fill: '#f6f7fa' }} contentStyle={{ border: '1px solid #e8eaf0', borderRadius: 10, boxShadow: '0 8px 24px #26324712', fontSize: 12 }} /></>;

  function renderChart() {
    const height = compact ? 210 : 300;
    if (config.kind === 'pie' || config.kind === 'donut') {
      return <ResponsiveContainer width="100%" height={height}><PieChart><Tooltip contentStyle={{ border: '1px solid #e8eaf0', borderRadius: 10, fontSize: 12 }} /><Pie data={chartData} dataKey="total" nameKey="name" cx="50%" cy="50%" innerRadius={config.kind === 'donut' ? '57%' : 0} outerRadius="82%" paddingAngle={config.kind === 'donut' ? 4 : 1} stroke="#fff" strokeWidth={3}>{chartData.map((item, index) => <Cell key={item.name} fill={index === 0 ? config.color : colors[index % colors.length]} />)}</Pie></PieChart></ResponsiveContainer>;
    }
    if (config.kind === 'line') return <ResponsiveContainer width="100%" height={height}><LineChart data={chartData}>{commonAxis}<Line type="monotone" dataKey="total" stroke={config.color} strokeWidth={2.5} dot={{ r: 3, fill: config.color, strokeWidth: 0 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer>;
    if (config.kind === 'area') return <ResponsiveContainer width="100%" height={height}><AreaChart data={chartData}>{commonAxis}<defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={config.color} stopOpacity={0.22} /><stop offset="95%" stopColor={config.color} stopOpacity={0.01} /></linearGradient></defs><Area type="monotone" dataKey="total" stroke={config.color} fill="url(#chartFill)" strokeWidth={2.5} /></AreaChart></ResponsiveContainer>;
    if (config.kind === 'scatter') return <ResponsiveContainer width="100%" height={height}><ScatterChart>{commonAxis}<Scatter data={rows.slice(0, 500)} dataKey={config.yKey} fill={config.color} fillOpacity={0.72} /></ScatterChart></ResponsiveContainer>;
    return <ResponsiveContainer width="100%" height={height}><BarChart data={chartData}>{commonAxis}<Bar dataKey="total" fill={config.color} radius={[5, 5, 0, 0]} maxBarSize={38} /></BarChart></ResponsiveContainer>;
  }

  return (
    <section className={`chart-card ${compact ? 'chart-card-compact' : ''}`}>
      <div className="chart-card-heading">
        <div><h3>{config.title || 'Untitled chart'}</h3><p>Based on {rows.length.toLocaleString()} records</p></div>
        <div className="chart-heading-actions">
          <button className="subtle-button" onClick={downloadPng}><Download size={15} /><span>Export</span></button>
          <button className="icon-button chart-more" aria-label="Chart options" onClick={downloadPng}><MoreHorizontal size={18} /></button>
        </div>
      </div>
      {!compact && <div className="chart-controls">
        <label className="chart-title-control">Title<input value={config.title} onChange={(event) => onChange({ ...config, title: event.target.value })} aria-label="Chart title" /></label>
        <label>Chart type<select value={config.kind} onChange={(event) => onChange({ ...config, kind: event.target.value as ChartKind })}>{chartOptions.map((option) => <option key={option.key} value={option.key}>{option.name}</option>)}</select></label>
        <label>X-axis<select value={config.xKey} onChange={(event) => onChange({ ...config, xKey: event.target.value })}>{xOptions.map((key) => <option key={key} value={key}>{key}</option>)}</select></label>
        <label>Y-axis<select value={config.yKey} onChange={(event) => onChange({ ...config, yKey: event.target.value })}>{yOptions.map((key) => <option key={key} value={key}>{key}</option>)}</select></label>
        <label className="color-control">Color<input aria-label="Chart color" type="color" value={config.color} onChange={(event) => onChange({ ...config, color: event.target.value })} /></label>
      </div>}
      <div className="chart-visual" ref={chartRef}>{renderChart()}</div>
      {downloadError && <p className="inline-error">{downloadError}</p>}
      {!compact && <div className="chart-legend"><span><i style={{ backgroundColor: config.color }} />{config.yKey}</span><span className="chart-axis-note">Grouped by {config.xKey}</span></div>}
    </section>
  );
}

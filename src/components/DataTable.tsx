import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { DataRow } from '../types';
import { inferType } from '../utils/data';

interface DataTableProps {
  rows: DataRow[];
  compact?: boolean;
}

export default function DataTable({ rows, compact = false }: DataTableProps) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = compact ? 6 : 8;
  const columns = rows.length ? Object.keys(rows[0]) : [];
  useEffect(() => {
    setPage(0);
    setQuery('');
  }, [rows]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? rows.filter((row) => Object.values(row).some((value) => String(value ?? '').toLowerCase().includes(term))) : rows;
  }, [rows, query]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="table-shell">
      <div className="table-toolbar">
        <div className="table-meta"><span className="table-status-dot" />{filtered.length.toLocaleString()} records <span className="meta-divider">·</span> {columns.length} columns</div>
        <label className="table-search">
          <Search size={15} />
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search rows..." aria-label="Search rows" />
        </label>
      </div>
      <div className="data-table-scroll">
        <table className="data-table">
          <thead>
            <tr>{columns.map((column, index) => {
              const type = inferType(rows.map((row) => row[column]));
              const label = type === 'Number' ? '123' : type === 'Date' ? 'D' : type === 'Boolean' ? '✓' : 'Aa';
              return <th key={column}><span className={`column-type ${type === 'Number' ? 'type-number' : ''}`}>{label}</span>{column}<span className="column-index">{String(index + 1).padStart(2, '0')}</span></th>;
            })}</tr>
          </thead>
          <tbody>
            {visible.map((row, rowIndex) => (
              <tr key={`${page}-${rowIndex}`}>{columns.map((column) => {
                const value = row[column];
                return <td key={column} title={String(value ?? '')}>{value === null || value === '' ? <span className="empty-value">—</span> : String(value)}</td>;
              })}</tr>
            ))}
            {!visible.length && <tr><td className="empty-table" colSpan={Math.max(columns.length, 1)}>No rows match your search.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>Showing {filtered.length ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, filtered.length)} of {filtered.length} rows</span>
        <div className="pagination">
          <button aria-label="Previous page" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={16} /></button>
          <span>{page + 1} <span className="page-of">/ {pageCount}</span></span>
          <button aria-label="Next page" disabled={page >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}><ChevronRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}

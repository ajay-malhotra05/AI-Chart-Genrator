import Papa from 'papaparse';
import type { ChartKind, DataRow, DataValue } from '../types';

export function inferType(values: DataValue[]): string {
  const present = values.filter((value) => value !== null && value !== '');
  if (!present.length) return 'Empty';
  if (present.every((value) => typeof value === 'number')) return 'Number';
  if (present.every((value) => typeof value === 'boolean')) return 'Boolean';
  if (present.every((value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /\d/.test(value))) return 'Date';
  return 'Text';
}

export function numericColumns(rows: DataRow[]): string[] {
  if (!rows.length) return [];
  return Object.keys(rows[0]).filter((key) => inferType(rows.map((row) => row[key])) === 'Number');
}

export function categoryColumns(rows: DataRow[]): string[] {
  if (!rows.length) return [];
  return Object.keys(rows[0]).filter((key) => !numericColumns(rows).includes(key));
}

export function parseFile(file: File): Promise<DataRow[]> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'csv') {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        skipEmptyLines: 'greedy',
        dynamicTyping: true,
        complete: (result) => {
          if (result.errors.length) {
            reject(new Error(result.errors[0].message));
            return;
          }
          resolve(result.data.map((row) => normalizeRow(row)));
        },
        error: (error) => reject(error),
      });
    });
  }
  if (extension === 'xlsx') {
    return import('read-excel-file').then(({ default: readXlsxFile }) => readXlsxFile(file)).then((sheet) => {
      const [headerRow, ...dataRows] = sheet;
      if (!headerRow) throw new Error('The workbook does not contain a readable sheet.');
      const headers = headerRow.map((value, index) => String(value ?? `Column ${index + 1}`).trim());
      return dataRows.map((values) => {
        const record = headers.reduce<Record<string, unknown>>((result, header, index) => {
          if (header) result[header] = values[index] ?? null;
          return result;
        }, {});
        return normalizeRow(record);
      });
    });
  }
  return Promise.reject(new Error('Choose a CSV or Excel workbook (.csv or .xlsx).'));
}

function normalizeRow(row: Record<string, unknown>): DataRow {
  const cleaned = Object.entries(row).reduce<DataRow>((result, [key, value]) => {
    const column = key.trim();
    if (!column) return result;
    result[column] = value instanceof Date
      ? value.toISOString().slice(0, 10)
      : typeof value === 'string'
        ? (value.trim() || null)
        : typeof value === 'number' || typeof value === 'boolean'
          ? value
          : null;
    return result;
  }, {});
  return cleaned;
}

export function uniqueRows(rows: DataRow[]): DataRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function fillMissing(rows: DataRow[]): DataRow[] {
  return rows.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, value === null || value === '' ? 'Not specified' : value]),
  ) as DataRow);
}

export function dropMissing(rows: DataRow[]): DataRow[] {
  return rows.filter((row) => Object.values(row).every((value) => value !== null && value !== ''));
}

export function summaryFor(rows: DataRow[], column: string) {
  const values = rows.map((row) => row[column]).filter((value): value is number => typeof value === 'number');
  if (!values.length) return null;
  return {
    total: values.reduce((sum, value) => sum + value, 0),
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

export function categorySummary(rows: DataRow[], category: string, value: string) {
  const totals = new Map<string, number>();
  rows.forEach((row) => {
    const key = String(row[category] ?? 'Not specified');
    const amount = typeof row[value] === 'number' ? row[value] : 1;
    totals.set(key, (totals.get(key) ?? 0) + amount);
  });
  return Array.from(totals, ([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}

export interface QuerySuggestion {
  xKey: string;
  yKey: string;
  chart: ChartKind;
  title: string;
  explanation: string;
}

export function interpretQuestion(question: string, rows: DataRow[]): QuerySuggestion | null {
  if (!rows.length) return null;
  const lower = question.toLowerCase();
  const numbers = numericColumns(rows);
  const categories = categoryColumns(rows);
  if (!numbers.length || !categories.length) return null;
  const yKey = numbers.find((key) => lower.includes(key.toLowerCase())) ?? numbers[0];
  const xKey = categories.find((key) => lower.includes(key.toLowerCase())) ?? categories[0];
  const trend = /trend|over time|monthly|daily|weekly|timeline/.test(lower);
  const share = /share|proportion|distribution|breakdown|percentage/.test(lower);
  const scatter = /relationship|correlation|versus| vs |scatter/.test(lower) && numbers.length > 1;
  const chart: ChartKind = scatter ? 'scatter' : trend ? 'line' : share ? 'donut' : 'bar';
  const questionTitle = question.trim().replace(/[?.!]+$/, '');
  return {
    xKey: scatter ? numbers[0] : xKey,
    yKey: scatter ? numbers[1] : yKey,
    chart,
    title: questionTitle ? questionTitle.charAt(0).toUpperCase() + questionTitle.slice(1) : 'Suggested data view',
    explanation: `A ${chart} chart using ${scatter ? `${numbers[0]} and ${numbers[1]}` : `${xKey} and ${yKey}`}.`,
  };
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

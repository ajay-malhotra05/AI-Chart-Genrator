export type DataValue = string | number | boolean | null;
export type DataRow = Record<string, DataValue>;
export type PageName = 'Overview' | 'Datasets' | 'Chart builder' | 'Analytics' | 'Data pipeline';
export type ChartKind = 'bar' | 'line' | 'area' | 'pie' | 'donut' | 'scatter';

export interface Dataset {
  id: string;
  name: string;
  source: string;
  sizeBytes?: number;
  rows: DataRow[];
  originalRows: DataRow[];
  updatedAt: string;
  remoteId?: string;
  persistedRowCount?: number;
  persistedColumnCount?: number;
}

export interface SampleDataset {
  id: string;
  name: string;
  description: string;
  category: string;
  rows: DataRow[];
}

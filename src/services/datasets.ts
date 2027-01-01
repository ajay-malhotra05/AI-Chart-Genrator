import { apiDownload, apiRequest } from './api';

export interface DatasetRecord {
  id: string;
  file_name: string;
  byte_size: number;
  row_count: number;
  column_count: number;
  content_type: string;
  created_at: string;
}

export async function listDatasets(): Promise<DatasetRecord[]> {
  return apiRequest<DatasetRecord[]>('/api/datasets');
}

export async function uploadDataset(
  file: File,
  rowCount: number,
  columnCount: number,
): Promise<DatasetRecord> {
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw new Error('Choose a CSV or XLSX file.');
  if (file.size > 50 * 1024 * 1024) throw new Error('File is larger than the 50 MB upload limit.');
  const body = new FormData();
  body.set('file', file);
  body.set('rowCount', String(rowCount));
  body.set('columnCount', String(columnCount));
  return apiRequest<DatasetRecord>('/api/datasets', { method: 'POST', body });
}

export async function downloadDataset(record: DatasetRecord): Promise<File> {
  const data = await apiDownload(`/api/datasets/${encodeURIComponent(record.id)}/file`);
  return new File([data], record.file_name, { type: record.content_type });
}

export async function deleteDataset(datasetId: string): Promise<void> {
  await apiRequest<{ success: true }>(`/api/datasets/${encodeURIComponent(datasetId)}`, { method: 'DELETE' });
}

import { randomUUID } from 'node:crypto';

export type CanvasFileExtension = 'docx' | 'pdf';

export interface CanvasFileNameContext {
  date?: Date;
  departmentCode?: string | null;
  documentType?: string | null;
  caseId?: string | null;
  fallback?: string | null;
}

const DEFAULT_FALLBACK = 'canvas';
const MAX_SEGMENT_LENGTH = 40;

export function buildCanvasFileName(context: CanvasFileNameContext, extension: CanvasFileExtension): string {
  const datePart = formatDate(context.date ?? new Date());
  const segments: string[] = [datePart];

  addSegment(segments, context.departmentCode);
  addSegment(segments, context.documentType);
  addSegment(segments, context.caseId);

  if (segments.length === 1) {
    addSegment(segments, context.fallback ?? DEFAULT_FALLBACK);
  }

  const base = segments.join('_');

  return `${base}.${extension}`;
}

export function buildObjectKey(fileName: string, prefix = 'canvas'): string {
  return `${prefix}/${randomUUID()}/${fileName}`;
}

function addSegment(segments: string[], value?: string | null): void {
  const sanitized = sanitizeSegment(value);

  if (sanitized) {
    segments.push(sanitized);
  }
}

function sanitizeSegment(value?: string | null): string | undefined {
  if (!value) {
    return undefined;
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return undefined;
  }

  const asciiOnly = trimmed
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!asciiOnly) {
    return undefined;
  }

  return asciiOnly.slice(0, MAX_SEGMENT_LENGTH).toLowerCase();
}

function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = (date.getUTCMonth() + 1).toString().padStart(2, '0');
  const day = date.getUTCDate().toString().padStart(2, '0');

  return `${year}-${month}-${day}`;
}

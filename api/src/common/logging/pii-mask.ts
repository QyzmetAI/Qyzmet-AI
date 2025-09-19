// Короткие RU‑комментарии: маскирование ПДн в строках/URL
import { URLSearchParams } from 'node:url';

// Простые шаблоны
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const IIN_RE = /\b\d{12}\b/g; // ИИН (12 цифр)
// KZ телефон: +7/8 (xxx) xxx-xx-xx, допускаем разные разделители
const PHONE_RE = /\b(?:\+?7|8)[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-()]*\d{2}[\s\-()]*\d{2}\b/g;

const SENSITIVE_QUERY_KEYS = new Set([
  'fullName',
  'fio',
  'firstName',
  'lastName',
  'middleName',
  'iin',
  'email',
  'phone',
]);

// Маскируем ПДн в произвольной строке
export function maskPII(value: string): string {
  if (typeof value !== 'string' || value.length === 0) return value as unknown as string;
  return value.replace(EMAIL_RE, '[email]').replace(IIN_RE, '[iin]').replace(PHONE_RE, '[phone]');
}

// Маскируем значения чувствительных квери‑параметров и общие паттерны в URL/путях
export function maskUrl(input: string): string {
  if (typeof input !== 'string' || input.length === 0) return input;

  const [path, query = ''] = input.split('?', 2);
  if (!query) {
    // В пути всё равно уберём email/phone/iin, если вдруг встретятся
    return maskPII(path);
  }

  const params = new URLSearchParams(query);
  for (const key of params.keys()) {
    if (SENSITIVE_QUERY_KEYS.has(key)) {
      params.set(key, '[masked]');
    } else {
      const v = params.get(key);
      if (typeof v === 'string' && v) {
        params.set(key, maskPII(v));
      }
    }
  }

  const maskedPath = maskPII(path);
  const maskedQuery = params.toString();
  return maskedQuery ? `${maskedPath}?${maskedQuery}` : maskedPath;
}


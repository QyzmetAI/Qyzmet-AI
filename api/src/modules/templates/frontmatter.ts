import { BadRequestException } from '@nestjs/common';
import { LanguageCode } from '@prisma/client';

export interface TemplateFrontMatter {
  tone: string;
  voice: string;
  audience: string;
  requiredSections: string[];
  closingFormula?: string;
  signatureBlock?: string;
  bulletsStyle?: string;
  citationsRequired?: boolean;
  maxLength?: number;
  bannedPhrases?: string[];
  placeholders?: string[];
}

export interface ParsedTemplateSpec {
  markdown: string;
  frontMatter: TemplateFrontMatter;
}

const KEY_MAP: Record<string, keyof TemplateFrontMatter> = {
  tone: 'tone',
  voice: 'voice',
  audience: 'audience',
  required_sections: 'requiredSections',
  closing_formula: 'closingFormula',
  signature_block: 'signatureBlock',
  bullets_style: 'bulletsStyle',
  citations_required: 'citationsRequired',
  max_length: 'maxLength',
  banned_phrases: 'bannedPhrases',
  placeholders: 'placeholders',
};

const REQUIRED_KEYS: Array<keyof TemplateFrontMatter> = ['tone', 'voice', 'audience', 'requiredSections'];
const SCRIPT_TAG_REGEX = /<script[\s>]/i;
const RU_TEXT_REGEX = /[А-ЯЁа-яё]/;
const KZ_TEXT_REGEX = /[ӘәҒғҚқҢңӨөҰұҮүҺһІі]/;
const PLACEHOLDER_REGEX = /^\{\{[a-zA-Z0-9_.-]+\}\}$/;

export function parseTemplateMarkdown(raw: string, lang: LanguageCode): ParsedTemplateSpec {
  if (!raw || raw.trim().length === 0) {
    throw new BadRequestException('Шаблон не может быть пустым');
  }

  const normalized = raw.replace(/\r\n/g, '\n').trim();

  if (!normalized.startsWith('---\n')) {
    throw new BadRequestException('Шаблон должен начинаться с YAML front matter');
  }

  const fmEndIdx = findFrontMatterEnd(normalized);
  if (fmEndIdx === -1) {
    throw new BadRequestException('Не найден конец блока front matter (---)');
  }

  const frontMatterRaw = normalized.slice(4, fmEndIdx).trim();
  let markdownBody = normalized.slice(fmEndIdx + 4);
  if (markdownBody.startsWith('\n')) {
    markdownBody = markdownBody.slice(1);
  }
  const markdown = markdownBody.trimStart();

  if (markdown.length < 20) {
    throw new BadRequestException('Тело шаблона должно содержать хотя бы 20 символов');
  }

  if (SCRIPT_TAG_REGEX.test(markdown)) {
    throw new BadRequestException('HTML-теги script запрещены в шаблоне');
  }

  ensureLanguageContent(frontMatterRaw + '\n' + markdown, lang);

  const parsedFrontMatter = parseFrontMatter(frontMatterRaw);
  const normalizedFrontMatter = normalizeFrontMatter(parsedFrontMatter);
  validateRequiredFields(normalizedFrontMatter);

  if (normalizedFrontMatter.placeholders) {
    ensureUnique(normalizedFrontMatter.placeholders, 'placeholders');
    normalizedFrontMatter.placeholders.forEach((item) => {
      if (!PLACEHOLDER_REGEX.test(item)) {
        throw new BadRequestException(`Плейсхолдер ${item} имеет неверный формат`);
      }
    });
  }

  if (normalizedFrontMatter.bannedPhrases) {
    ensureUnique(normalizedFrontMatter.bannedPhrases, 'banned_phrases');
  }

  ensureUnique(normalizedFrontMatter.requiredSections, 'required_sections');

  return {
    markdown,
    frontMatter: normalizedFrontMatter,
  };
}

function findFrontMatterEnd(content: string): number {
  const closing = content.indexOf('\n---', 4);
  if (closing === -1) {
    return -1;
  }

  return closing;
}

function ensureLanguageContent(payload: string, lang: LanguageCode): void {
  const normalized = payload.replace(/[0-9_*`>\[\]#\-]/g, '');

  if (lang === LanguageCode.RU) {
    if (!RU_TEXT_REGEX.test(normalized)) {
      throw new BadRequestException('Русская версия шаблона должна содержать кириллический текст');
    }
    return;
  }

  if (lang === LanguageCode.KZ) {
    const hasKz = KZ_TEXT_REGEX.test(normalized);
    const hasGeneric = RU_TEXT_REGEX.test(normalized);
    if (!hasKz && !hasGeneric) {
      throw new BadRequestException('Казахская версия шаблона должна содержать кириллический текст');
    }
  }
}

function parseFrontMatter(raw: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let currentListKey: string | null = null;

  for (const originalLine of raw.split('\n')) {
    const trimmed = originalLine.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const listMatch = originalLine.match(/^\s*-\s+(.*)$/);
    if (listMatch) {
      if (!currentListKey) {
        throw new BadRequestException('Элемент списка без ключа в front matter');
      }

      const list = Array.isArray(result[currentListKey]) ? (result[currentListKey] as unknown[]) : [];
      list.push(parseScalar(listMatch[1].trim()));
      result[currentListKey] = list;
      continue;
    }

    const keyMatch = trimmed.match(/^([A-Za-z0-9_]+):(?:\s*(.*))?$/);
    if (!keyMatch) {
      throw new BadRequestException(`Некорректная строка front matter: ${trimmed}`);
    }

    const key = keyMatch[1];
    const valueRaw = keyMatch[2] ?? '';
    currentListKey = null;

    if (valueRaw === '') {
      result[key] = [];
      currentListKey = key;
      continue;
    }

    if (valueRaw.startsWith('[') && valueRaw.endsWith(']')) {
      const inner = valueRaw.slice(1, -1).trim();
      if (!inner) {
        result[key] = [];
      } else {
        const items = inner
          .split(',')
          .map((segment) => parseScalar(segment.trim()))
          .filter((item) => item !== undefined);
        result[key] = items;
      }
      continue;
    }

    result[key] = parseScalar(valueRaw);
  }

  return result;
}

function parseScalar(value: string): unknown {
  const trimmed = value.trim();

  if (!trimmed) {
    return '';
  }

  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith('\'') && trimmed.endsWith('\''))) {
    return trimmed.slice(1, -1);
  }

  if (/^(true|false)$/i.test(trimmed)) {
    return trimmed.toLowerCase() === 'true';
  }

  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }

  if (trimmed === 'null' || trimmed === '~') {
    return null;
  }

  return trimmed;
}

function normalizeFrontMatter(raw: Record<string, unknown>): TemplateFrontMatter {
  const result: Partial<TemplateFrontMatter> = {};

  for (const [rawKey, value] of Object.entries(raw)) {
    const mapped = KEY_MAP[rawKey];

    if (!mapped) {
      throw new BadRequestException(`Поле ${rawKey} не поддерживается`);
    }

    switch (mapped) {
      case 'tone':
      case 'voice':
      case 'audience':
      case 'closingFormula':
      case 'signatureBlock':
      case 'bulletsStyle':
        result[mapped] = normalizeString(value, rawKey);
        break;
      case 'citationsRequired':
        result[mapped] = normalizeBoolean(value, rawKey);
        break;
      case 'maxLength':
        result[mapped] = normalizeNumber(value, rawKey);
        break;
      case 'requiredSections':
        result[mapped] = normalizeStringArray(value, rawKey, false);
        break;
      case 'bannedPhrases':
      case 'placeholders':
        result[mapped] = normalizeStringArray(value, rawKey, true);
        break;
      default:
        break;
    }
  }

  return result as TemplateFrontMatter;
}

function validateRequiredFields(frontMatter: TemplateFrontMatter): void {
  for (const key of REQUIRED_KEYS) {
    if (!frontMatter[key] || (Array.isArray(frontMatter[key]) && frontMatter[key]!.length === 0)) {
      throw new BadRequestException(`Поле ${key} обязательно для заполнения`);
    }
  }

  if (frontMatter.maxLength !== undefined) {
    if (!Number.isInteger(frontMatter.maxLength) || frontMatter.maxLength <= 0 || frontMatter.maxLength > 20000) {
      throw new BadRequestException('max_length должен быть целым числом от 1 до 20000');
    }
  }
}

function normalizeString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(`Поле ${field} должно быть строкой`);
  }

  const normalized = value.trim();
  if (!normalized) {
    throw new BadRequestException(`Поле ${field} не может быть пустым`);
  }

  if (normalized.length > 512) {
    throw new BadRequestException(`Поле ${field} превышает максимально допустимую длину 512 символов`);
  }

  return normalized;
}

function normalizeBoolean(value: unknown, field: string): boolean {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') {
      return true;
    }
    if (value.toLowerCase() === 'false') {
      return false;
    }
  }

  throw new BadRequestException(`Поле ${field} должно быть логическим значением`);
}

function normalizeNumber(value: unknown, field: string): number {
  if (typeof value === 'number') {
    return Math.floor(value);
  }

  if (typeof value === 'string' && /^-?\d+$/.test(value)) {
    return Number.parseInt(value, 10);
  }

  throw new BadRequestException(`Поле ${field} должно быть числом`);
}

function normalizeStringArray(value: unknown, field: string, allowEmpty: boolean): string[] {
  const source = Array.isArray(value) ? value : [value];
  const result: string[] = [];

  for (const item of source) {
    if (item === null || item === undefined) {
      continue;
    }

    if (typeof item !== 'string') {
      throw new BadRequestException(`Элементы массива ${field} должны быть строками`);
    }

    const normalized = item.trim();

    if (!normalized && !allowEmpty) {
      throw new BadRequestException(`Элементы массива ${field} не могут быть пустыми`);
    }

    if (normalized) {
      result.push(normalized);
    }
  }

  if (!allowEmpty && result.length === 0) {
    throw new BadRequestException(`Массив ${field} должен содержать хотя бы одно значение`);
  }

  return result;
}

function ensureUnique(items: string[], field: string): void {
  const unique = new Set(items);
  if (unique.size !== items.length) {
    throw new BadRequestException(`Массив ${field} содержит дубликаты`);
  }
}

export interface BannedPhrasesOptions {
  banned: string[];
  allowlist?: string[];
}

export interface BannedPhraseViolation {
  phrase: string;
  match: string;
  index: number;
  context: string;
}

const CONTEXT_RADIUS = 24;
const WHITESPACE_REGEX = /\s+/g;

export function findBannedPhrases(text: string, options: BannedPhrasesOptions): BannedPhraseViolation[] {
  if (!text || !options.banned || options.banned.length === 0) {
    return [];
  }

  const allowSet = new Set((options.allowlist ?? []).map(normalizePhrase));
  const result: BannedPhraseViolation[] = [];

  for (const phrase of options.banned) {
    const normalizedPhrase = normalizePhrase(phrase);

    if (!normalizedPhrase || allowSet.has(normalizedPhrase)) {
      continue;
    }

    const regexp = buildPhraseRegex(phrase);
    let match: RegExpExecArray | null;

    while ((match = regexp.exec(text)) !== null) {
      const normalizedMatch = normalizePhrase(match[0]);
      if (allowSet.has(normalizedMatch)) {
        continue;
      }

      result.push({
        phrase: phrase.trim(),
        match: match[0],
        index: match.index,
        context: extractContext(text, match.index, match[0].length),
      });
    }
  }

  return result;
}

function buildPhraseRegex(phrase: string): RegExp {
  const trimmed = phrase.trim();
  if (!trimmed) {
    throw new Error('Недопустимая пустая фраза');
  }

  const parts = trimmed.split(WHITESPACE_REGEX).map(escapeRegex).filter(Boolean);
  const pattern = parts.join('\\s+');
  return new RegExp(pattern, 'gi');
}

function extractContext(text: string, index: number, length: number): string {
  const start = Math.max(0, index - CONTEXT_RADIUS);
  const end = Math.min(text.length, index + length + CONTEXT_RADIUS);
  return text.slice(start, end).replace(WHITESPACE_REGEX, ' ').trim();
}

function normalizePhrase(value: string): string {
  return value.trim().replace(WHITESPACE_REGEX, ' ').toLowerCase();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

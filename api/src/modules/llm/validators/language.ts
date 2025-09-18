import { loadModule, LanguageCode, LanguageIdentifier } from 'cld3-asm';

export type SupportedLanguage = 'ru' | 'kz';

export interface LanguageCheckResult {
  ok: boolean;
  detected: SupportedLanguage | null;
  confidence: number;
  reason?: string;
}

const DETECTOR_TIMEOUT_MS = 5_000;
const MAX_SAMPLE_LENGTH = 5_000;
const RU_CONFIDENCE_THRESHOLD = 0.8;
const KZ_CONFIDENCE_THRESHOLD = 0.7;
const LOW_CONFIDENCE_BOUND = 0.4;
const MIN_CYRILLIC_COVERAGE = 0.5;
const MIN_KZ_SPECIFIC_RATIO = 0.05;
const MARKERS_REGEX = /\[(SIGN|STAMP|ATTACH|PAGEBREAK|CIT:\d+)\]/gi;
const CODE_BLOCK_REGEX = /```[\s\S]*?```/g;
const INLINE_CODE_REGEX = /`[^`]*`/g;
const CYRILLIC_REGEX = /[\u0400-\u04FF]/g;
const LETTER_REGEX = /[\p{L}]/gu;
const KZ_SPECIFIC_REGEX = /[ӘәҒғҚқҢңӨөҰұҮүҺһІі]/g;
const RU_BIGRAMS = ['ст', 'пр', 'то', 'ра', 'ен', 'ов', 'ни', 'но', 'на', 'ко'];
const KZ_BIGRAMS = ['қы', 'қа', 'ің', 'ңғ', 'гө', 'әк', 'құ', 'ұқ', 'үң', 'өң', 'іө', 'әд'];

let identifierPromise: Promise<LanguageIdentifier> | null = null;

export async function validateLanguage(text: string, expected: SupportedLanguage): Promise<LanguageCheckResult> {
  const sample = prepareSample(text);
  if (!sample) {
    return {
      ok: false,
      detected: null,
      confidence: 0,
      reason: 'Ответ не содержит текста',
    };
  }

  const identifier = await getIdentifier();
  const detection = identifier.findLanguage(sample);
  const mapped = mapLanguageCode(detection.language);
  const normalized = sample.toLowerCase();
  const coverage = computeCyrillicCoverage(normalized);
  const kzSpecificRatio = computeKazakhSpecificRatio(normalized);
  const fallback = guessByBigrams(normalized);
  const isUnknown = detection.language === LanguageCode.UNKNOWN;

  if (expected === 'ru') {
    if (mapped === 'ru' && detection.probability >= RU_CONFIDENCE_THRESHOLD) {
      return {
        ok: true,
        detected: 'ru',
        confidence: detection.probability,
      };
    }

    if (isUnknown && fallback === 'ru' && coverage >= MIN_CYRILLIC_COVERAGE) {
      return {
        ok: true,
        detected: 'ru',
        confidence: detection.probability,
      };
    }

    return {
      ok: false,
      detected: mapped ?? fallback,
      confidence: detection.probability,
      reason: 'Ответ не прошёл проверку на русский язык',
    };
  }

  if (expected === 'kz') {
    if (
      mapped === 'kz' &&
      detection.probability >= KZ_CONFIDENCE_THRESHOLD &&
      coverage >= MIN_CYRILLIC_COVERAGE &&
      kzSpecificRatio >= MIN_KZ_SPECIFIC_RATIO
    ) {
      return {
        ok: true,
        detected: 'kz',
        confidence: detection.probability,
      };
    }

    if (
      (isUnknown || detection.probability < LOW_CONFIDENCE_BOUND) &&
      fallback === 'kz' &&
      coverage >= MIN_CYRILLIC_COVERAGE &&
      kzSpecificRatio >= MIN_KZ_SPECIFIC_RATIO
    ) {
      return {
        ok: true,
        detected: 'kz',
        confidence: detection.probability,
      };
    }

    return {
      ok: false,
      detected: mapped ?? fallback,
      confidence: detection.probability,
      reason: 'Ответ не прошёл проверку на казахский язык',
    };
  }

  return {
    ok: false,
    detected: mapped ?? fallback,
    confidence: detection.probability,
    reason: 'Неподдерживаемый язык',
  };
}

async function getIdentifier(): Promise<LanguageIdentifier> {
  if (!identifierPromise) {
    identifierPromise = loadModule({ timeout: DETECTOR_TIMEOUT_MS })
      .then((factory) => factory.create(0, MAX_SAMPLE_LENGTH))
      .catch((error) => {
        identifierPromise = null;
        throw error;
      });
  }

  return identifierPromise;
}

function prepareSample(text: string): string {
  if (!text) {
    return '';
  }

  const sanitized = text
    .replace(MARKERS_REGEX, ' ')
    .replace(CODE_BLOCK_REGEX, ' ')
    .replace(INLINE_CODE_REGEX, ' ')
    .replace(/[\r\t]/g, ' ')
    .trim();

  if (!sanitized) {
    return '';
  }

  return sanitized.length > MAX_SAMPLE_LENGTH ? sanitized.slice(0, MAX_SAMPLE_LENGTH) : sanitized;
}

function mapLanguageCode(code: LanguageCode): SupportedLanguage | null {
  if (code === LanguageCode.RU || code === LanguageCode.RU_LATN) {
    return 'ru';
  }

  if (code === LanguageCode.KK) {
    return 'kz';
  }

  return null;
}

function computeCyrillicCoverage(text: string): number {
  const letters = text.match(LETTER_REGEX);
  if (!letters || letters.length === 0) {
    return 0;
  }

  const cyrillicMatches = text.match(CYRILLIC_REGEX);
  const cyrillicCount = cyrillicMatches ? cyrillicMatches.length : 0;

  return cyrillicCount / letters.length;
}

function computeKazakhSpecificRatio(text: string): number {
  const cyrillicMatches = text.match(CYRILLIC_REGEX);
  if (!cyrillicMatches || cyrillicMatches.length === 0) {
    return 0;
  }

  const kazakhMatches = text.match(KZ_SPECIFIC_REGEX);
  const kazakhCount = kazakhMatches ? kazakhMatches.length : 0;

  return kazakhCount / cyrillicMatches.length;
}

function guessByBigrams(text: string): SupportedLanguage | null {
  const ruScore = countBigrams(text, RU_BIGRAMS);
  const kzScore = countBigrams(text, KZ_BIGRAMS);

  if (ruScore === 0 && kzScore === 0) {
    return null;
  }

  if (kzScore > ruScore * 1.1 && kzScore >= 2) {
    return 'kz';
  }

  if (ruScore > kzScore * 1.1 && ruScore >= 2) {
    return 'ru';
  }

  return null;
}

function countBigrams(text: string, bigrams: readonly string[]): number {
  let score = 0;
  for (const bigram of bigrams) {
    let index = text.indexOf(bigram);
    while (index !== -1) {
      score += 1;
      index = text.indexOf(bigram, index + 1);
    }
  }
  return score;
}

// Кратко: юнит-тесты валидаторов LLM (JSON schema, запрещённые фразы, язык)
import { validateLlmResponseSchema } from '../validators/jsonSchema';
import { findBannedPhrases } from '../validators/banned';
import { validateLanguage } from '../validators/language';

// Мокаем cld3-asm, чтобы не грузить wasm
jest.mock('cld3-asm', () => {
  enum LC { UNKNOWN = 'UNKNOWN', RU = 'RU', RU_LATN = 'RU_LATN', KK = 'KK' }

  const identifier = {
    findLanguage: (text: string) => {
      // очень простая эвристика для тестов
      const hasKazakh = /[ӘәІіҢңҒғҚқҰұҮүҺһӚӛ]/.test(text);
      const hasRussian = /[ЁёЖжЫыЭэЩщЪъ]/.test(text) || /ст|пр|то|ра/.test(text.toLowerCase());
      if (hasKazakh) return { language: LC.KK, probability: 0.92 } as any;
      if (hasRussian) return { language: LC.RU, probability: 0.9 } as any;
      return { language: LC.UNKNOWN, probability: 0.1 } as any;
    },
  };

  return {
    loadModule: async () => ({ create: () => identifier }),
    LanguageCode: LC,
  };
});

describe('LLM validators: JSON schema', () => {
  it('валидный объект проходит проверку', () => {
    const ok = validateLlmResponseSchema({
      answer_markdown: 'Текст ответа [CIT:1] [SIGN]',
      citations: [
        { doc_code: 'KZ-001', doc_name: 'Закон РК', pages: [1, 2], score: 0.7 },
      ],
    });
    expect(ok.ok).toBe(true);
    expect(ok.data?.answer_markdown).toContain('Текст');
  });

  it('невалидный объект возвращает ошибки', () => {
    const bad = validateLlmResponseSchema({
      citations: [{ doc_name: 'Без кода' }],
    } as any);
    expect(bad.ok).toBe(false);
    expect(bad.errors && bad.errors.length).toBeGreaterThan(0);
  });
});

describe('LLM validators: запрещённые фразы', () => {
  it('находит запрещённую фразу с контекстом', () => {
    const text = 'В документе есть СЕКРЕТНЫЕ    ДАННЫЕ и номера телефонов.';
    const violations = findBannedPhrases(text, { banned: ['секретные данные'] });
    expect(violations.length).toBe(1);
    expect(violations[0].phrase.toLowerCase()).toBe('секретные данные');
    expect(violations[0].context.length).toBeGreaterThan(0);
  });

  it('allowlist подавляет совпадение', () => {
    const text = 'секретные данные доступны авторизованным пользователям.';
    const violations = findBannedPhrases(text, { banned: ['секретные данные'], allowlist: ['секретные данные'] });
    expect(violations.length).toBe(0);
  });
});

describe('LLM validators: язык RU/KZ', () => {
  it('несоответствие языка — ошибка', async () => {
    const text = 'This is english text only without cyrillic.';
    const res = await validateLanguage(text, 'ru');
    expect(res.ok).toBe(false);
    expect(res.reason).toBeTruthy();
  });
});

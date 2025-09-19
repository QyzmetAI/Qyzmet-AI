// Простой мок для ESM-пакета 'marked' (для jest/ts-jest)
export const marked = {
  setOptions: () => void 0,
  lexer: (_src: string) => [] as any[],
};

export type Token = any; // типы не важны в моках
export const Tokens: any = {};


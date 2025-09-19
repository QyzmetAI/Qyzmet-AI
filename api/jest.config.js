// Базовая конфигурация Jest для NestJS + TypeScript
/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: [
    '<rootDir>/src/**/*.spec.ts',
    '<rootDir>/src/**/*.test.ts',
    '<rootDir>/test/**/*.e2e-spec.ts',
  ],
  moduleFileExtensions: ['ts', 'js', 'json'],
  coverageDirectory: '<rootDir>/coverage',
  verbose: true,
  setupFiles: [], // минимально
  testTimeout: 15000,
  globals: {
    'ts-jest': {
      diagnostics: { warnOnly: true }, // не валим тесты из-за TS в сторонних типах
      isolatedModules: true,
    },
  },
  moduleNameMapper: {
    '^marked$': '<rootDir>/test/mocks/marked.ts',
  },
};

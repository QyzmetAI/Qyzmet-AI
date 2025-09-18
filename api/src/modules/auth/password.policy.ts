import { BadRequestException } from '@nestjs/common';

export const PASSWORD_MIN_LENGTH = 12;

const UPPER_REGEX = /\\p{Lu}/u;
const LOWER_REGEX = /\\p{Ll}/u;
const DIGIT_REGEX = /\\d/;
const SPECIAL_REGEX = /[^\\p{L}\\d]/u;

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
}

export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const errors: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push('Пароль должен содержать не менее ' + PASSWORD_MIN_LENGTH + ' символов');
  }

  if (!UPPER_REGEX.test(password)) {
    errors.push('Пароль должен содержать хотя бы одну заглавную букву');
  }

  if (!LOWER_REGEX.test(password)) {
    errors.push('Пароль должен содержать хотя бы одну строчную букву');
  }

  if (!DIGIT_REGEX.test(password)) {
    errors.push('Пароль должен содержать хотя бы одну цифру');
  }

  if (!SPECIAL_REGEX.test(password)) {
    errors.push('Пароль должен содержать хотя бы один специальный символ');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function assertPasswordPolicy(password: string): void {
  const result = validatePasswordPolicy(password);

  if (!result.valid) {
    throw new BadRequestException({
      message: 'Пароль не соответствует политике безопасности',
      reasons: result.errors,
    });
  }
}

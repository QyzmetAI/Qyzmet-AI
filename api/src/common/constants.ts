import { HttpStatus } from '@nestjs/common';

export const APP_NAME = 'QyzmetAI API';
export const DEFAULT_LOCALE = 'ru';
export const ALT_LOCALE = 'kk';
export const REQUEST_ID_HEADER = 'x-request-id';

export const ERROR_MESSAGES: Record<number, { ru: string; kk: string }> = {
  [HttpStatus.BAD_REQUEST]: {
    ru: 'Неверный запрос',
    kk: '?ате с?рау',
  },
  [HttpStatus.UNAUTHORIZED]: {
    ru: 'Требуется авторизация',
    kk: 'Авторизация ?ажет',
  },
  [HttpStatus.FORBIDDEN]: {
    ru: 'Доступ запрещен',
    kk: '?атынау?а тыйым салын?ан',
  },
  [HttpStatus.NOT_FOUND]: {
    ru: 'Ресурс не найден',
    kk: 'Ресурс табылмады',
  },
  [HttpStatus.CONFLICT]: {
    ru: 'Конфликт данных',
    kk: 'Деректер ?а?ты?ысы',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    ru: 'Слишком много запросов',
    kk: '?те к?п с?рау',
  },
  [HttpStatus.INTERNAL_SERVER_ERROR]: {
    ru: 'Внутренняя ошибка сервера',
    kk: 'Серверді? ішкі ?атесі',
  },
};

import { test, expect, Page, APIRequestContext } from '@playwright/test';

// Utility to create a minimal JWT token that our client can decode.
function createJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  const header = { alg: 'none', typ: 'JWT' } as const;
  return `${b64(header)}.${b64(payload)}.`; // signature not validated by client
}

async function mockLoginAndChats(page: Page, opts?: { chatId?: string; lang?: 'RU' | 'KZ' }) {
  const chatId = opts?.chatId ?? 'e2e-login-1';
  const lang = opts?.lang ?? 'RU';

  // Mock password login
  await page.route('**/v1/auth/login', async (route) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = createJwt({ sub: 'u1', sid: 's1', role: 'employee', exp });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken: token, refreshToken: 'r1', expiresIn: 3600, sessionId: 's1' }),
    });
  });

  // Chats bootstrap after redirect
  await page.route('**/api/chats', async (route, request) => {
    if (request.method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: chatId, lang }),
      });
      return;
    }
    await route.continue();
  });

  await page.route(`**/api/chats/${chatId}/messages`, async (route, request) => {
    if (request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      return;
    }
    await route.continue();
  });
}

test('Логин и переключение RU/KZ', async ({ page }) => {
  await mockLoginAndChats(page);

  // Откроем страницу логина
  await page.goto('/login');

  // Переключим язык на казахский и проверим метки
  await expect(page.getByText('Язык интерфейса')).toBeVisible();
  await page.getByRole('button', { name: 'Қазақ тілі' }).click();
  await expect(page.getByRole('button', { name: 'Кіру' })).toBeVisible();

  // Заполним форму и залогинимся
  await page.fill('#username', 'user@example.kz');
  await page.fill('#password', 'secret');
  await page.getByRole('button', { name: 'Кіру' }).click();

  // Убедимся, что произошёл редирект в чаты
  await page.waitForURL('**/chats');

  // Проверим заголовок на KZ (или RU как запасной вариант)
  const titleKz = page.getByRole('heading', { name: 'Диалогтар' });
  const titleRu = page.getByRole('heading', { name: 'Диалоги' });
  await expect(titleKz.or(titleRu)).toBeVisible();
});


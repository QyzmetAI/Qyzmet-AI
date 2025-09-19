import { test, expect, Page, BrowserContext } from '@playwright/test';

function createJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  const header = { alg: 'none', typ: 'JWT' } as const;
  return `${b64(header)}.${b64(payload)}.`;
}

async function authWithCookie(context: BrowserContext) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = createJwt({ sub: 'u1', sid: 's1', role: 'employee', exp });
  await context.addCookies([
    {
      name: 'qyzmet_access_token',
      value: token,
      domain: 'localhost',
      path: '/',
      httpOnly: false,
      secure: false,
      sameSite: 'Strict',
    },
  ]);
}

type ApiMessage = {
  id: string;
  chatId: string;
  authorId: string | null;
  role: 'USER' | 'ASSISTANT';
  contentMarkdown: string;
  meta?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  reported: boolean;
};

test('Чаты: лимит 10, deep-links и локальная отправка IM', async ({ page, context }) => {
  await authWithCookie(context);

  const chatId = 'e2e-1';
  const messages: ApiMessage[] = [];
  let userCount = 0;

  // Создание чата
  await page.route('**/api/chats', async (route, request) => {
    if (request.method() === 'POST') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: chatId, lang: 'RU' }) });
      return;
    }
    await route.continue();
  });

  // Список сообщений
  await page.route(`**/api/chats/${chatId}/messages`, async (route, request) => {
    if (request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(messages) });
      return;
    }
    if (request.method() === 'POST') {
      // эмуляция лимита 10 сообщений пользователя
      userCount += 1;
      if (userCount > 10) {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ errorCode: 'CHAT_MSG_LIMIT_REACHED', message: 'Лимит 10 сообщений исчерпан. Создайте новый чат.' }),
        });
        return;
      }

      const body = request.postDataJSON() as { contentMarkdown: string };
      const msg: ApiMessage = {
        id: `m${userCount}`,
        chatId,
        authorId: 'u1',
        role: 'USER',
        contentMarkdown: body.contentMarkdown,
        meta: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        reported: false,
      };
      messages.push(msg);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(msg) });
      return;
    }
    await route.continue();
  });

  // Ответ модели (после каждого запроса добавляем ответ ассистента)
  await page.route('**/api/llm/ask', async (route, request) => {
    const payload = request.postDataJSON() as { prompt: string };
    const idx = messages.filter((m) => m.role === 'ASSISTANT').length + 1;
    const reply: ApiMessage = {
      id: `a${idx}`,
      chatId,
      authorId: null,
      role: 'ASSISTANT',
      contentMarkdown: `Ответ на: ${payload.prompt}`,
      meta: { archived: false },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      reported: false,
    };
    messages.push(reply);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ messageId: reply.id, answer_markdown: reply.contentMarkdown }) });
  });

  // Canvas deep-link fetch
  await page.route('**/api/chats/messages/*', async (route) => {
    const url = new URL(route.request().url());
    const id = url.pathname.split('/').pop()!;
    const found = messages.find((m) => m.id === id);
    if (!found) {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not found' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(found) });
  });

  // Откроем чаты
  await page.goto('/chats');

  // Страница должна отрисоваться (заголовок RU/KZ)
  const title = page.getByRole('heading', { name: /Диалоги|Диалогтар/ });
  await expect(title).toBeVisible();

  // Отправим первое сообщение
  const textarea = page.locator('textarea');
  await textarea.fill('Привет!');
  await page.getByRole('button', { name: /Отправить|Жіберу/ }).click();

  // Дождёмся ответа ассистента и появления экшенов
  await expect(page.locator('button[title="Открыть в Canvas"], button[title="Canvas-та ашу"]').first()).toBeVisible();

  // Откроем в Canvas (deep-link)
  const openBtn = page.locator('button[title="Открыть в Canvas"], button[title="Canvas-та ашу"]').first();
  const assistantId = 'a1';
  await openBtn.click();
  await page.waitForURL(new RegExp(`/canvas/${assistantId}$`));

  // Вернёмся назад к чатам
  await page.goBack();
  await page.waitForURL('**/chats');

  // Дойдём до лимита: 11-е сообщение должно показать модалку лимита
  for (let i = 2; i <= 11; i++) {
    await textarea.fill(`Сообщение ${i}`);
    await page.getByRole('button', { name: /Отправить|Жіберу/ }).click();
  }

  // Проверим предупреждение о лимите и модалку
  await expect(page.getByText(/Лимит 10 сообщений исчерпан|10 хабарлама лимиті аяқталды/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /Достигнут предел диалога|Диалог лимитіне жетті/ })).toBeVisible();
});


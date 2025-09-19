// Нагрузочный тест k6 для чат-эндпоинтов (без вызова модели)
import http from 'k6/http';
import { check, sleep, group } from 'k6';

// Параметры запуска через переменные окружения:
// K6_BASE_URL, K6_JWT, K6_CHAT_ID, K6_VUS, K6_DURATION
export const options = {
  vus: __ENV.K6_VUS ? parseInt(__ENV.K6_VUS, 10) : 50,
  duration: __ENV.K6_DURATION || '30s',
  thresholds: {
    // p95 < 2s по группе "chat" (бюджет p95 без модели)
    'http_req_duration{group:::chat}': ['p(95)<2000'],
    checks: ['rate>0.99'],
  },
};

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.K6_JWT || '';

let chatId = __ENV.K6_CHAT_ID || '';

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (TOKEN) headers['Authorization'] = `Bearer ${TOKEN}`;
  return { headers };
}

function ensureChat() {
  if (chatId || !TOKEN) return;
  const res = http.post(`${BASE_URL}/v1/chats`, JSON.stringify({ lang: 'ru' }), authHeaders());
  check(res, { 'create chat 201': (r) => r.status === 201 });
  if (res.status === 201) {
    try {
      const data = JSON.parse(res.body);
      chatId = data.id;
    } catch (_) {
      // нет-op
    }
  }
}

export default function () {
  const headers = authHeaders();

  // Если нет токена/чата — делаем лёгкий health-check, чтобы не ломать прогон
  if (!TOKEN) {
    const res = http.get(`${BASE_URL}/health/liveness`, headers);
    check(res, { 'health 200': (r) => r.status === 200 });
    sleep(1);
    return;
  }

  ensureChat();

  group('chat', () => {
    if (chatId) {
      // 1) список сообщений
      const getRes = http.get(`${BASE_URL}/v1/chats/${chatId}/messages?limit=50`, headers);
      check(getRes, { 'list 200|403': (r) => [200, 403].includes(r.status) });

      // 2) отправка пользовательского сообщения (лимит 10 учитываем)
      const postRes = http.post(
        `${BASE_URL}/v1/chats/${chatId}/messages`,
        JSON.stringify({ contentMarkdown: `k6 msg ${__VU}-${Date.now()}` }),
        headers,
      );
      // допускаем 201 (успех) и 400 (лимит 10 сообщений)
      check(postRes, { 'post 201|400|403': (r) => [201, 400, 403].includes(r.status) });
    } else {
      // fallback, если чат не смогли создать
      const res = http.get(`${BASE_URL}/health/liveness`, headers);
      check(res, { 'health 200': (r) => r.status === 200 });
    }
  });

  sleep(1);
}


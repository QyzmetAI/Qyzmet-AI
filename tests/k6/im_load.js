// Простейший k6-сценарий для IM API (без создания токена)
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: __ENV.K6_VUS ? parseInt(__ENV.K6_VUS, 10) : 20,
  duration: __ENV.K6_DURATION || '30s',
  thresholds: {
    http_req_duration: ['p(95)<2000'], // p95 < 2s (без модели)
  },
};

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.K6_JWT || '';
const CONV_ID = __ENV.K6_CONVERSATION_ID || '';

export default function () {
  const headers = { 'Content-Type': 'application/json' };
  if (TOKEN) headers['Authorization'] = `Bearer ${TOKEN}`;

  if (CONV_ID) {
    const res = http.post(
      `${BASE_URL}/v1/im/messages`,
      JSON.stringify({
        conversationId: CONV_ID,
        clientMsgId: `${__VU}-${Date.now()}`,
        text: `hello from k6 ${__VU}`,
      }),
      { headers },
    );
    check(res, {
      'im message: 201|400|403': (r) => [201, 400, 403].includes(r.status),
    });
  } else {
    const res = http.get(`${BASE_URL}/health/liveness`, { headers });
    check(res, { 'health ok': (r) => [200].includes(r.status) });
  }

  sleep(1);
}


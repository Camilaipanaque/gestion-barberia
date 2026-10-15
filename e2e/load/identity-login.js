import http from 'k6/http';
import { check, sleep } from 'k6';

const api = __ENV.API_BASE_URL || 'http://localhost:3000/api';
export const options = {
  scenarios: { login_profile: { executor: 'constant-vus', vus: 5, duration: '30s' } },
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<500'] },
};

export default function () {
  const login = http.post(
    `${api}/identidad/sesiones`,
    JSON.stringify({
      email: __ENV.DEMO_EMAIL || 'admin.demo@barbers.local',
      password: __ENV.DEMO_PASSWORD || 'DemoAdmin2026!',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  const loggedIn = check(login, { 'login responde 200': (response) => response.status === 200 });
  if (loggedIn) {
    const token = login.json('accessToken');
    const profile = http.get(`${api}/identidad/perfil`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    check(profile, { 'perfil responde 200': (response) => response.status === 200 });
  }
  sleep(1);
}

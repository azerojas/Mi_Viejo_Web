// Prueba de carga con k6 (https://k6.io): 1000 usuarios virtuales navegando el sitio.
// Ejecuta contra un entorno de pruebas, nunca contra producción:  k6 run -e BASE=https://staging.miviejo.bo/api/v1 load/k6.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 300 },
    { duration: '3m', target: 1000 },
    { duration: '1m', target: 0 },
  ],
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<300'] },
};

const BASE = __ENV.BASE || 'http://localhost:3000/api/v1';

export default function () {
  const list = http.get(`${BASE}/events`);
  check(list, { 'eventos 200': (r) => r.status === 200 });
  const items = list.json('items') || [];
  if (items.length) http.get(`${BASE}/events/${items[Math.floor(Math.random() * items.length)].slug}`);
  http.get(`${BASE}/news`);
  sleep(2 + Math.random() * 4); // una persona real lee antes de volver a pedir
}

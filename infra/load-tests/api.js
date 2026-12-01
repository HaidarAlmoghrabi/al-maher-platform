import http from "k6/http";
import { check, sleep } from "k6";

const baseUrl = __ENV.BASE_URL || "http://localhost:4000";
const username = __ENV.USERNAME || "student";
const password = __ENV.PASSWORD || "Student123!";

export const options = {
  stages: [
    { duration: "1m", target: 100 },
    { duration: "3m", target: 500 },
    { duration: "1m", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{endpoint:lessons}": ["p(95)<500"],
  },
};

export function setup() {
  const login = http.post(
    `${baseUrl}/auth/login`,
    JSON.stringify({ username, password }),
    { headers: { "Content-Type": "application/json" } },
  );
  const loginOk = check(login, { "login succeeds": (response) => response.status === 200 });
  if (!loginOk) throw new Error(`Load-test login failed: ${login.status}`);
  return { token: login.json("accessToken") };
}

export default function (data) {
  const lessons = http.get(`${baseUrl}/lessons?page=1&limit=20`, {
    headers: { Authorization: `Bearer ${data.token}` },
    tags: { endpoint: "lessons" },
  });
  check(lessons, { "lessons are available": (response) => response.status === 200 });
  sleep(15);
}

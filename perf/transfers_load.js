import http from "k6/http";
import {check,sleep} from "k6";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000"

export const options = {
    stages: [
        {duration: '30s', target: 5},
        {duration: '1m', target: 10},
        {duration: '30s', target: 0},
    ],
    thresholds: {
        http_req_duration: ['p(95)<500', 'p(99)<1000'],
        http_req_failed: ['rate<0.01'],
        checks: ['rate==1.0'],
    },
};

export function setup() {
    const loginres = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
        email: "alice@finledger.test",
        password: "Alice@123"
    }), {
        headers: {
            "Content-Type": "application/json"
        }
    });

    const ok = check(loginres, {
        "login status is 200": (res) => res.status === 200
    });

    if (!ok) {
        throw new Error(`Login failed with status ${loginres.status}`);
    }

   const {token} =loginres.json();
   return {token};
}

export default function(data) {
    const authHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.token}`
    };

    const transfersres = http.get(`${BASE_URL}/api/transfers`, {
        headers: authHeaders
    });

    check(transfersres, {
        "transfers status is 200": (res) => res.status === 200
    });

    const amounts = [100, 250, 500, 750, 1000];
    const amount = amounts[(__VU + __ITER) % amounts.length];
    const reference = `load-test-${__VU}-${__ITER}`;

    const assessres = http.post(`${BASE_URL}/api/ai/risk-assess`, JSON.stringify({
        amount_cents: amount,
        reference
    }), {
        headers: authHeaders
    });

    check(assessres, {
        "risk assessment status is 200": (res) => res.status === 200
    });

    sleep(1);
}
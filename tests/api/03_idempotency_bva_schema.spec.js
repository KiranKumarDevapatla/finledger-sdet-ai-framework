import { test, expect } from "../../fixtures/apiFixtures.js";
import fs from "fs";
import {
  assertJsonContentType,
  assertResponseTime,
  assertValidSchema,
} from "../../utils/apiAssertions.js";
import { buildTransferPayload } from "../../utils/transferFactory.js";
import { faker } from "@faker-js/faker";

const transferSchema = JSON.parse(
  fs.readFileSync(
    new URL("../../schemas/transfer.schema.json", import.meta.url),
    "utf-8",
  ),
);

test("Test 1 — Schema, Content-Type & SLA", async ({
  authClient,
  transferClient,
  authSession,
}) => {
  const payload = buildTransferPayload();
  const res = await transferClient.create(authSession.token, payload);

  expect(res.status()).toBe(201);

  assertJsonContentType(res);
  assertResponseTime(transferClient.lastDurationMs, 1000);

  await assertValidSchema(res, transferSchema);
});

test("Test 2 — Idempotency (Idempotency-Key)", async ({
  authClient,
  transferClient,
  authSession,
}) => {
  const key = faker.string.uuid();
  const putPayload = buildTransferPayload({ amount_cents: 1500 });

  const firstResponse = await transferClient.create(
    authSession.token,
    putPayload,
    key,
  );
  expect(firstResponse.status()).toBe(201);
  const first = await firstResponse.json();

  const secondResponse = await transferClient.create(
    authSession.token,
    putPayload,
    key,
  );
  expect(secondResponse.status()).toBe(200);
  const second = await secondResponse.json();

  expect(second.id).toBe(first.id);

  const auth_client = await authClient.getProfile(authSession.token);
  expect(auth_client.status()).toBe(200);
  const body = await auth_client.json();

  expect(body.balance_cents).toBe(98500);
});

const testcase = [
  {
    name: "amount_cents is zero",
    overrides: { amount_cents: 0 },
    expectedStatus: 400,
  },
  {
    name: "amount_cents is negative",
    overrides: { amount_cents: -1 },
    expectedStatus: 400,
  },
  {
    name: "amount_cents is 1 cent over balance",
    overrides: { amount_cents: 100001 },
    expectedStatus: 422,
  },
  {
    name: "currency is invalid",
    overrides: { currency: "XYZ" },
    expectedStatus: 400,
  },
  {
    name: "reference is below minimum length",
    overrides: { reference: "ab" },
    expectedStatus: 400,
  },
  {
    name: "valid lower bounds",
    overrides: { amount_cents: 1, reference: "ABC" },
    expectedStatus: 201,
  },
];

for (const tc of testcase) {
  test(`BVA: ${tc.name}`, async ({
    authClient,
    transferClient,
    authSession,
  }) => {
    const payloadbva = buildTransferPayload(tc.overrides);
    const createres = await transferClient.create(
      authSession.token,
      payloadbva,
    );

    expect(createres.status()).toBe(tc.expectedStatus);

    const data = await createres.json();
    if (tc.expectedStatus >= 400) {
      expect(data.error).toBeTruthy();
    } else {
      expect(data.id).toBeDefined();
    }
  });
}

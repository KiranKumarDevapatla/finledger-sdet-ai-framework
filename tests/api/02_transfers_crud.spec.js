import { test, expect } from "@playwright/test";
import { faker } from "@faker-js/faker";
import { AuthClient } from "../../api/AuthClient.js";
import { TransfersClient } from "../../api/TransfersClient.js";

async function registerAndLogin(auth) {
  const sender = {
    email: faker.internet.email().toLowerCase(),
    name: faker.person.fullName(),
    password: faker.internet.password({ min: 10 }),
  };

  const registerRes = await auth.register(sender);
  expect(registerRes.status()).toBe(201);

  const loginRes = await auth.login(sender.email, sender.password);
  expect(loginRes.status()).toBe(200);
  const { token } = await loginRes.json();

  return token;
}

async function seedTransfer(auth, transfers, amountCents = 2500) {
  const token = await registerAndLogin(auth);
  const payload = {
    receiverEmail: "bob@finledger.test",
    amount_cents: amountCents,
    currency: "USD",
    reference: `INV-${faker.string.alphanumeric(6)}`,
    note: "Initial invoice payment",
  };

  const createRes = await transfers.create(token, payload);
  expect(createRes.status()).toBe(201);
  const created = await createRes.json();

  return { token, payload, created };
}

test.describe("Transfers CRUD API", () => {
  test("POST /api/transfers creates a transfer and deducts sender balance", async ({ request }) => {
    const auth = new AuthClient(request);
    const transfers = new TransfersClient(request);

    const { token, payload, created } = await seedTransfer(auth, transfers, 2500);
    expect(created.id).toBeDefined();
    expect(created.amount_cents).toBe(payload.amount_cents);
    expect(created.currency).toBe(payload.currency);
    expect(created.status).toBe("completed");

    const profileRes = await auth.getProfile(token);
    expect(profileRes.status()).toBe(200);
    const profile = await profileRes.json();
    expect(profile.balance_cents).toBe(100000 - payload.amount_cents);
  });

  test("GET /api/transfers/:id and filtered list return the created transfer", async ({ request }) => {
    const auth = new AuthClient(request);
    const transfers = new TransfersClient(request);

    const { token, payload, created } = await seedTransfer(auth, transfers);

    const fetchRes = await transfers.getById(token, created.id);
    expect(fetchRes.status()).toBe(200);
    const fetched = await fetchRes.json();
    expect(fetched.id).toBe(created.id);
    expect(fetched.reference).toBe(payload.reference);

    const listRes = await transfers.list(token, "completed");
    expect(listRes.status()).toBe(200);
    const list = await listRes.json();
    expect(Array.isArray(list)).toBe(true);
    expect(list.some((item) => item.id === created.id)).toBe(true);
  });

  test("PUT /api/transfers/:id replaces reference, note, and status", async ({ request }) => {
    const auth = new AuthClient(request);
    const transfers = new TransfersClient(request);

    const { token, created } = await seedTransfer(auth, transfers);
    const putPayload = {
      reference: "INV-UPDATED",
      note: "Updated via PUT",
      status: "pending",
    };

    const putRes = await transfers.updatePut(token, created.id, putPayload);
    expect(putRes.status()).toBe(200);
    const updated = await putRes.json();
    expect(updated).toMatchObject(putPayload);
  });

  test("PATCH /api/transfers/:id updates only note while keeping other fields intact", async ({ request }) => {
    const auth = new AuthClient(request);
    const transfers = new TransfersClient(request);

    const { token, payload, created } = await seedTransfer(auth, transfers);

    const patchRes = await transfers.updatePatch(token, created.id, {
      note: "Updated via PATCH",
    });
    expect(patchRes.status()).toBe(200);

    const patched = await patchRes.json();
    expect(patched.note).toBe("Updated via PATCH");
    expect(patched.reference).toBe(payload.reference);
    expect(patched.status).toBe("completed");
  });

  test("DELETE /api/transfers/:id removes transfer and returns 404 afterward", async ({ request }) => {
    const auth = new AuthClient(request);
    const transfers = new TransfersClient(request);

    const { token, created } = await seedTransfer(auth, transfers);

    const deleteRes = await transfers.remove(token, created.id);
    expect(deleteRes.status()).toBe(204);

    const verifyRes = await transfers.getById(token, created.id);
    expect(verifyRes.status()).toBe(404);
  });
});

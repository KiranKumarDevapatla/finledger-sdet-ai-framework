import { test, expect } from "../../fixtures/apiFixtures.js";
import { buildTransferPayload } from "../../utils/transferFactory.js";
import { faker } from "@faker-js/faker";

test.describe("Security Testing (OWASP API Top 10)", () => {
  test("Test 1 — BOLA / IDOR protection (403 across GET, PUT, PATCH, DELETE)", async ({
    authClient,
    transferClient,
    authSession,
  }) => {
    const payload = buildTransferPayload();
    const res = await transferClient.create(authSession.token, payload);

    expect(res.status()).toBe(201);
    const resBody = await res.json();
    const transferID = resBody.id;

    const second_User_payload = {
      email: faker.internet.email().toLowerCase(),
      name: faker.person.fullName(),
      password: faker.internet.password({ min: 10 }),
    };

    const second_res = await authClient.register(second_User_payload);
    expect(second_res.status()).toBe(201);
    const loginRes = await authClient.login(
      second_User_payload.email,
      second_User_payload.password,
    );
    expect(loginRes.status()).toBe(200);

    const { token: second_user_token } = await loginRes.json();

    const get_id_response = await transferClient.getById(
      second_user_token,
      transferID,
    );

    expect(get_id_response.status()).toBe(403);

    const update_response = await transferClient.updatePut(
      second_user_token,
      transferID,
      { reference: "HACKED", note: "tamper", status: "cancelled" },
    );
    expect(update_response.status()).toBe(403);

    const patch_response = await transferClient.updatePatch(
      second_user_token,
      transferID,
      { note: "tamper" },
    );
    expect(patch_response.status()).toBe(403);

    const remove_response = await transferClient.remove(
      second_user_token,
      transferID,
    );
    expect(remove_response.status()).toBe(403);
  });

  test("Test 2 — Mass Assignment protection (POST /api/auth/register)", async ({
    authClient,
  }) => {
    const payload = {
      email: faker.internet.email().toLowerCase(),
      name: faker.person.fullName(),
      password: faker.internet.password({ min: 10 }),
      role: "admin",
      balance_cents: 9999999,
    };
    const auth_response = await authClient.register(payload);
    expect(auth_response.status()).toBe(201);

    const auth_body = await auth_response.json();
    expect(auth_body.role).toBe("customer");
    expect(auth_body.balance_cents).toBe(100000);
  });

  test("Test 3 — Brute-force rate limiting (429) & X-Powered-By disabled", async({authClient})=>{
      const target_email= faker.internet.email().toLowerCase();

      for(let attempt=0;attempt<10;attempt++)
      {
        const auth_response=await authClient.login(target_email,"WrongPass123");
        expect(auth_response.status()).toBe(401);
      }
      const res11= await authClient.login(target_email,"WrongPass123");
      expect(res11.status()).toBe(429);

      expect(res11.headers()["x-powered-by"]).toBeUndefined();

  })
});

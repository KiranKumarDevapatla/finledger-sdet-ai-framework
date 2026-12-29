import { test, expect } from "../../fixtures/apiFixtures.js";
import { buildTransferPayload } from "../../utils/transferFactory.js";
import Ajv from "ajv";
import fs from "fs";

const transferSchema = JSON.parse(
  fs.readFileSync(
    new URL("../../schemas/transfer.schema.json", import.meta.url),
    "utf-8",
  ),
);

test.describe("Demo Failures for AI Triage (API)", () => {
  test("Demo Failure 1 — Status code mismatch (expected 200, received 401)", async ({
    authClient,
  }) => {
    console.log("Calling profile with Authorization: Bearer demoFakeSecretJwt999");
    const res = await authClient.getProfile("demoFakeSecretJwt999");
    expect(res.status()).toBe(200);
  });

  test("Demo Failure 2 — Schema / Contract Drift on transfer payload", async ({
    transferClient,
    authSession,
  }) => {
    const res = await transferClient.create(
      authSession.token,
      buildTransferPayload({ amount_cents: 1200 }),
    );
    expect(res.status()).toBe(201);

    const body = await res.json();
    // Simulate unexpected backend contract drift for Ajv validation demo.
    body.unexpected_drift_field = "contract_mismatch";

    const ajv = new Ajv({ allErrors: true });
    const validate = ajv.compile(transferSchema);
    const isValid = validate(body);
    expect(isValid, JSON.stringify(validate.errors, null, 2)).toBe(true);
  });
});

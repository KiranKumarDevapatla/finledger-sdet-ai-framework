import { test, expect } from "../../fixtures/apiFixtures.js";
import { DashBoardPage } from "../../pages/DashboardPage.js";
import { buildTransferPayload } from "../../utils/transferFactory.js";

test.describe("Demo Failures for AI Triage (Hybrid UI)", () => {
  test("Demo Failure 3 — Hybrid UI balance mismatch after API transfer", async ({
    page,
    transferClient,
    authSession,
  }) => {
    const createRes = await transferClient.create(
      authSession.token,
      buildTransferPayload({ amount_cents: 2500 }),
    );
    expect(createRes.status()).toBe(201);

    const dashboard = new DashBoardPage(page);
    await dashboard.authenticateWithToken(authSession.token);
    await dashboard.goto();

    // Intentional mismatch: UI shows $975.00 after 2500 cents transfer.
    await expect(dashboard.userbalance).toHaveText("$500.00", {
      timeout: 2000,
    });
  });
});

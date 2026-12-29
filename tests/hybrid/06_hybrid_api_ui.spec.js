import { test, expect } from "../../fixtures/apiFixtures.js";
import { DashBoardPage } from "../../pages/DashboardPage.js";
import { buildTransferPayload } from "../../utils/transferFactory.js";

test.describe("Hybrid testcases+ ui testcases", () => {
  test("API-seeded transfer visible in UI", async ({
    page,
    transferClient,
    authSession,
  }) => {
    const sendMoney = await transferClient.create(
      authSession.token,
      buildTransferPayload({ amount_cents: 2500 }),
    );

    expect(sendMoney.status()).toBe(201);

    const dashboard = new DashBoardPage(page);
    const auth_token = await dashboard.authenticateWithToken(authSession.token);

    await dashboard.goto();

    const seededTransfer = await sendMoney.json();

    await expect(page.locator("#user-name")).toHaveText(authSession.user.name);
    await expect(page.locator("#user-balance")).toHaveText("$975.00");
    await expect(page.locator("#transfers-body")).toContainText(
      seededTransfer.reference,
    );
  });

  test("UI transfer", async ({ page, authSession }) => {
    const dashboard = new DashBoardPage(page);
    await dashboard.authenticateWithToken(authSession.token);

    await dashboard.goto();

    const transferPayload = buildTransferPayload({ amount_cents: 2500 });
    const postPromise = page.waitForResponse(
      (response) =>
        response.url().includes("/api/transfers") &&
        response.request().method() === "POST",
    );

    await dashboard.sendTransfer(transferPayload);

    const postResponse = await postPromise;
    expect(postResponse.status()).toBe(201);

    const transfer = await postResponse.json();
    await expect(page.locator("#transfers-body")).toContainText(
      transfer.reference,
    );
    await expect(page.locator("#user-balance")).toHaveText("$975.00");
  });

  test("Test 3 — Deterministic 500 error", async({page,authSession})=>{
    const dashboard = new DashBoardPage(page);
    await dashboard.authenticateWithToken(authSession.token);
    await dashboard.goto();
    await dashboard.username.waitFor({ state: "visible" });
    await page.route("**/api/transfers", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Simulated outage" }),
        });
      } else {
        await route.continue();
      }
    });

    await dashboard.sendTransfer(buildTransferPayload({amount_cents:2500}));

    await expect(dashboard.error_banner).toBeVisible();
    await expect(dashboard.error_banner).toContainText("Transfer failed (500)")


  })
});

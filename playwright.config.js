import dotenv from "dotenv";
dotenv.config({ quiet: true });
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  reporter: [["html"], ["json", { outputFile: "test-results/results.json" }]],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,

  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    trace:"on-first-retry"
  },
  projects: [
    {
      name: "api",
      testDir: "./tests/api",
    },
    {
      name: "hybrid",
      testDir: "./tests/hybrid",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
  ],
  webServer: {
    command: "npm run start:app",
    url: "http://localhost:3000/api/health",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});

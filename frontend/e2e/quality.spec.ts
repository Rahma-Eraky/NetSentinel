import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const token = () => readFileSync(join(process.env.NETSENTINEL_E2E_DATA as string, "token"), "utf8").trim();
const shots = process.env.NETSENTINEL_SHOTS;
const VIEWS = ["Network", "Findings", "Changes", "Compare", "Traffic", "Reports", "Activity log"];
const SIZES = { desktop: { width: 1366, height: 768 }, short: { width: 1280, height: 620 }, wide: { width: 1920, height: 1080 }, phone: { width: 390, height: 800 } };

const view = (page: Page, name: string) => page.getByRole("navigation", { name: "Views" }).getByRole("button", { name: new RegExp(`^${name}`) });

async function problems(page: Page, label: string) {
  const found: string[] = [];
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  for (const violation of scan.violations) {
    found.push(`${label}: ${violation.id} (${violation.impact}) on ${violation.nodes.length}: ${violation.nodes[0].target.join(" ")}`);
  }
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    unnamed: [...document.querySelectorAll("button, a, select, input, textarea")]
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .filter((e) => !(e.getAttribute("aria-label") || e.textContent?.trim() || (e as HTMLInputElement).labels?.length || e.getAttribute("placeholder")))
      .map((e) => e.outerHTML.slice(0, 120)),
  }));
  if (layout.overflow > 1) found.push(`${label}: page scrolls sideways by ${layout.overflow}px`);
  found.push(...layout.unnamed.map((html) => `${label}: control without a name ${html}`));
  return found;
}

async function settle(page: Page, label: string) {
  await page.waitForTimeout(shots ? 450 : 200);
  await expect(page.getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0);
  await page.waitForTimeout(shots ? 800 : 250);
  if (shots) await page.screenshot({ path: join(shots, `${label}.png`) });
}

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const space of ["Demo", "Live"]) {
    test(`${space} workspace on ${size} has no accessibility, layout or console faults`, async ({ page }) => {
      test.setTimeout(60_000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.setViewportSize(viewport);
      await page.goto(`/#token=${token()}`);
      await page.getByRole("button", { name: space, exact: true }).click();
      const found: string[] = [];
      for (const name of VIEWS) {
        await view(page, name).click();
        await settle(page, `${size}-${space}-${name}`);
        found.push(...(await problems(page, name)));
        const tabs = page.getByRole("tab");
        for (let i = 0; i < (await tabs.count()); i++) {
          await tabs.nth(i).click();
          await settle(page, `${size}-${space}-${name}-${i}`);
          found.push(...(await problems(page, `${name} tab ${i}`)));
        }
      }
      await page.getByRole("button", { name: "Reading the results" }).click();
      await settle(page, `${size}-${space}-help`);
      found.push(...(await problems(page, "help")));
      await page.keyboard.press("Escape");
      await view(page, "Findings").click();
      const source = page.getByRole("tab", { name: "NetSentinel" });
      if (await source.count()) await source.click();
      const row = page.getByRole("region", { name: "Findings list" }).locator("tbody tr").first();
      if (await row.count()) {
        await row.click();
        await settle(page, `${size}-${space}-finding`);
        found.push(...(await problems(page, "finding drawer")));
        await page.keyboard.press("Escape");
      }
      expect([...new Set(found)]).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("dialogs are accessible, trap nothing and close with Escape", async ({ page }) => {
  await page.goto(`/#token=${token()}`);
  await page.getByRole("button", { name: "Register scope" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await problems(page, "scope dialog")).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a service failure is explained in every view and can be retried", async ({ page }) => {
  await page.goto(`/#token=${token()}`);
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await expect(page.getByTestId("topology")).toBeVisible();
  await page.route("**/api/demo/**", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"detail":"The database is unavailable."}' }));
  for (const name of ["Traffic", "Activity log"]) {
    await view(page, name).click();
    await expect(page.getByRole("alert").first()).toContainText("The database is unavailable.");
  }
  await page.unroute("**/api/demo/**");
  await view(page, "Network").click();
  await view(page, "Traffic").click();
  await expect(page.getByRole("heading", { name: "Synthetic incident" })).toBeVisible();
});

test("a slow answer shows a loading state", async ({ page }) => {
  await page.route("**/api/demo/captures", async (route) => {
    await new Promise((done) => setTimeout(done, 1200));
    await route.continue();
  });
  await page.goto(`/#token=${token()}`);
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await view(page, "Traffic").click();
  await expect(page.getByRole("status").filter({ hasText: "Loading captures" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Synthetic incident" })).toBeVisible();
});

test("a stopped service is reported as disconnected", async ({ page }) => {
  await page.goto(`/#token=${token()}`);
  await page.route("**/api/**", (route) => route.abort());
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("not answering");
});

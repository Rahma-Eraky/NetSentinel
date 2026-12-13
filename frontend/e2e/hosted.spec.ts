import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const VIEWS = ["Network", "Findings", "Changes", "Compare", "Traffic", "Reports", "Activity log"];
const faults: string[] = [];

const view = (page: Page, name: string) => page.getByRole("navigation", { name: "Views" }).getByRole("button", { name: new RegExp(`^${name}`) });
const workspace = (page: Page, name: "Recorded lab" | "Demo") => page.getByRole("group", { name: "Workspace" }).or(page.getByRole("radiogroup", { name: "Workspace" })).getByText(name, { exact: true });

test.beforeEach(({ page, baseURL }) => {
  faults.length = 0;
  const origin = new URL(baseURL as string).origin;
  page.on("pageerror", (e) => faults.push(e.message));
  page.on("console", (m) => m.type() === "error" && faults.push(m.text()));
  page.on("request", (r) => {
    if (r.method() !== "GET") faults.push(`wrote with ${r.method()} ${r.url()}`);
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) faults.push(`left the site for ${r.url()}`);
  });
  page.on("response", (r) => r.status() >= 400 && faults.push(`${r.status()} ${r.url()}`));
});
test.afterEach(() => expect(faults).toEqual([]));

async function open(page: Page) {
  await page.goto("./");
  await expect(page.getByTestId("topology")).toBeVisible();
}

async function save(page: Page, button: string) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  return { name: download.suggestedFilename(), body: readFileSync(await download.path()) };
}

async function settle(page: Page) {
  await page.waitForTimeout(300);
  await expect(page.getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0);
  await expect(page.getByText("Could not load", { exact: false })).toHaveCount(0);
  await page.waitForTimeout(900);
}

for (const [size, viewport] of Object.entries({ desktop: { width: 1366, height: 768 }, phone: { width: 390, height: 800 } })) {
  for (const space of ["Demo", "Recorded lab"] as const) {
    test(`every page of ${space} loads cleanly on ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("./");
      await workspace(page, space).click();
      const found: string[] = [];
      for (const name of VIEWS) {
        await view(page, name).click();
        await settle(page);
        const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        found.push(...scan.violations.map((v) => `${name}: ${v.id} on ${v.nodes[0].target.join(" ")}`));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overflow > 1) found.push(`${name}: scrolls sideways by ${overflow}px`);
      }
      expect(found).toEqual([]);
    });
  }
}

test("no control offers to scan, import or delete", async ({ page }) => {
  await open(page);
  await workspace(page, "Recorded lab").click();
  for (const name of VIEWS) {
    await view(page, name).click();
    await settle(page);
    await expect(page.getByRole("button", { name: /New scan|Add scope|Delete|Remove|Cancel scan/ })).toHaveCount(0);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Recorded results, what this shows" })).toBeVisible();
});

test("a device opens with evidence, and its name and importance change in this tab", async ({ page }) => {
  await open(page);
  await page.locator('[data-node][data-role="server"]').first().click();
  const panel = page.getByRole("complementary", { name: /Device 10\.77\.0\./ });
  await expect(panel.getByText("How it was found")).toBeVisible();
  await panel.getByText("Name and importance").click();
  await panel.getByRole("textbox").fill("Front desk server");
  await panel.getByRole("button", { name: "Save name" }).click();
  await expect(panel.getByText("Front desk server", { exact: true })).toBeVisible();
  await panel.getByRole("combobox", { name: "Importance" }).click();
  await page.getByRole("option", { name: "High, adds 1.0" }).click();
  await expect(panel.getByRole("combobox", { name: "Importance" })).toContainText("High");
  for (const tab of ["Ports", "Findings", "History"]) {
    await panel.getByRole("tab", { name: new RegExp(tab) }).click();
    await expect(panel.getByRole("tabpanel")).not.toBeEmpty();
  }
});

test("findings filter and the recorded OpenVAS comparison works", async ({ page }) => {
  await open(page);
  await workspace(page, "Recorded lab").click();
  await view(page, "Findings").click();
  await expect(page.getByRole("heading", { name: /^\d+ findings?$/ })).toHaveText(/^[1-9]\d+ findings$/);
  await page.getByRole("list", { name: "By severity" }).getByRole("button", { name: /^High/ }).click();
  await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible();
  await page.getByRole("tab", { name: "OpenVAS comparison" }).click();
  await expect(page.getByRole("region", { name: "CVE overlap" })).toBeVisible();
  await expect(page.getByText("OpenVAS Metasploitable2", { exact: false })).toBeVisible();
});

test("changes can be reviewed and two scans compared", async ({ page }) => {
  await open(page);
  await view(page, "Changes").click();
  const row = page.getByRole("listitem").filter({ hasText: "New device at 10.77.0.77" }).last();
  await row.getByRole("button", { name: "Mark reviewed" }).click();
  await expect(row.getByRole("button", { name: "Mark unreviewed" })).toBeVisible();
  await view(page, "Compare").click();
  await expect(page.getByRole("row", { name: /Open ports/ })).toContainText("11");
});

test("captures replay and the model results are shown", async ({ page }) => {
  await open(page);
  await view(page, "Traffic").click();
  const replay = page.getByRole("region", { name: "Replay" });
  const position = replay.getByRole("slider", { name: "Replay position" });
  await replay.getByRole("button", { name: "Replay", exact: true }).click();
  await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(1);
  await replay.getByRole("button", { name: "Stop replay" }).click();
  await page.getByRole("tab", { name: "Unusual activity" }).click();
  await expect(page.getByRole("status")).toContainText("flagged by the model");
  const capture = await save(page, "JSON");
  expect(JSON.parse(capture.body.toString()).summary.packets).toBeGreaterThan(100);
});

test("reports and the activity log download", async ({ page }) => {
  await open(page);
  for (const space of ["Demo", "Recorded lab"] as const) {
    await workspace(page, space).click();
    await view(page, "Reports").click();
    await settle(page);
    const pdf = await save(page, "Download PDF");
    expect(pdf.name).toMatch(/\.pdf$/);
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
    const json = await save(page, "Download JSON");
    expect(JSON.parse(json.body.toString()).product).toBe("NetSentinel");
    await page.getByRole("combobox", { name: "Compare with" }).click();
    await page.getByRole("option").nth(1).click();
    expect((await save(page, "Download PDF")).body.subarray(0, 4).toString()).toBe("%PDF");
  }
  await view(page, "Activity log").click();
  await expect(page.getByRole("list", { name: "Events" })).toBeVisible();
  const log = await save(page, "Markdown");
  expect(log.body.toString()).toContain("| Time (UTC) |");
});

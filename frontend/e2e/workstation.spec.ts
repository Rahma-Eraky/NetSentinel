import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const token = () => readFileSync(join(process.env.NETSENTINEL_E2E_DATA as string, "token"), "utf8").trim();
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function openDemo(page: Page) {
  await page.goto(`/#token=${token()}`);
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await expect(page.getByTestId("topology")).toBeVisible();
}

const history = (page: Page) => page.getByRole("button", { name: /^Scan history/ });
const view = (page: Page, name: string) => page.getByRole("navigation", { name: "Views" }).getByRole("button", { name: new RegExp(`^${name}`) });

test("a tab without the token cannot read anything", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "This tab is not connected" })).toBeVisible();
  expect((await request.get("/api/demo/scans")).status()).toBe(401);
});

test("the chart renders and can be driven from the keyboard", async ({ page }) => {
  await openDemo(page);
  const box = await page.getByTestId("topology").boundingBox();
  expect(box?.height).toBeGreaterThan(300);
  await page.getByTestId("topology").focus();
  await page.keyboard.press("ArrowRight");
  const panel = page.getByRole("complementary", { name: "Device 10.77.0.10" });
  await expect(panel).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("complementary", { name: "Device 10.77.0.20" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("complementary")).toHaveCount(0);
});

test("clicking a node opens its evidence, ports and findings", async ({ page }) => {
  await openDemo(page);
  await page.locator('[data-node][data-role="server"]').first().click();
  const panel = page.getByRole("complementary", { name: /Device 10\.77\.0\./ });
  await expect(panel.getByText("How it was found")).toBeVisible();
  await panel.getByRole("tab", { name: "Ports" }).click();
  await expect(panel.getByText("tcp/22")).toBeVisible();
  await panel.getByRole("tab", { name: /Findings/ }).click();
  await expect(panel.getByRole("button").first()).toBeVisible();
});

test("search and the table view find devices by service", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Table" }).click();
  await page.getByRole("searchbox", { name: "Search devices" }).fill("ms-wbt-server");
  await expect(page.getByText("1 of 4 devices match")).toBeVisible();
  await expect(page.getByRole("row", { name: /10\.77\.0\.30/ })).toBeVisible();
});

test("a silent host is shown as found by ARP only", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Discovery methods" }).click();
  await expect(page.getByText("Only ARP found 10.77.0.41.", { exact: false })).toBeVisible();
});

test("findings can be investigated with evidence and remediation", async ({ page }) => {
  await openDemo(page);
  await history(page).click();
  await page.getByRole("button", { name: /Scan 1, standard/ }).click();
  await view(page, "Findings").click();
  await page.getByRole("searchbox", { name: "Search findings" }).fill("vsftpd");
  await page.getByRole("button", { name: "CVE-2011-2523 in vsftpd 2.3.4" }).click();
  const article = page.getByRole("article");
  await expect(article.getByRole("heading", { name: "CVE-2011-2523 in vsftpd 2.3.4" })).toBeVisible();
  for (const heading of ["Why it matters", "What to do", "Evidence", "References"]) await expect(article.getByRole("heading", { name: heading })).toBeVisible();
});

test("changes lead to the affected device and can be reviewed", async ({ page }) => {
  await openDemo(page);
  await view(page, "Changes").click();
  const row = page.getByRole("listitem").filter({ hasText: "New device at 10.77.0.77" }).last();
  await row.getByRole("button", { name: "Mark reviewed" }).click();
  await expect(row.getByRole("button", { name: "Mark unreviewed" })).toBeVisible();
  await row.getByRole("button", { name: "Investigate" }).click();
  await expect(page.getByRole("complementary", { name: "Device 10.77.0.77" })).toBeVisible();
});

test("before and after shows reduced exposure without claiming unpatched software is fixed", async ({ page }) => {
  await openDemo(page);
  await view(page, "Compare").click();
  await expect(page.getByRole("row", { name: /Open ports/ })).toContainText("11");
  await expect(page.getByRole("row", { name: /Open ports/ })).toContainText("8");
  await expect(page.getByRole("heading", { name: /Not rechecked/ })).toBeVisible();
});

test("reports download as PDF and JSON", async ({ page }) => {
  await openDemo(page);
  await view(page, "Reports").click();
  for (const kind of ["PDF", "JSON"]) {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download ${kind}` }).click()]);
    expect(download.suggestedFilename()).toBe(`netsentinel-demo-scan-3.${kind.toLowerCase()}`);
    const body = readFileSync(await download.path());
    expect(body.length).toBeGreaterThan(2000);
    if (kind === "PDF") expect(body.subarray(0, 4).toString()).toBe("%PDF");
    else expect(JSON.parse(body.toString()).data_kind).toContain("demonstration");
  }
});

test("live workspace refuses a public scope and will not scan without passing checks", async ({ page }) => {
  await page.goto(`/#token=${token()}`);
  await page.getByRole("button", { name: "Register scope" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Lab");
  await dialog.getByLabel(/Network in CIDR/).fill("8.8.8.0/24");
  await dialog.getByLabel("Who authorised").fill("Browser test, nothing will be sent.");
  await dialog.getByRole("button", { name: "Register scope" }).click();
  await expect(dialog.getByRole("alert")).toContainText("not inside a private range");
  await dialog.getByLabel(/Network in CIDR/).fill("192.168.56.0/24");
  await dialog.getByRole("button", { name: "Register scope" }).click();
  await page.getByRole("button", { name: "New scan" }).first().click();
  const scan = page.getByRole("dialog");
  await scan.getByLabel(/I am authorised/).check();
  await scan.getByLabel(/no NAT or bridged/).check();
  await scan.getByLabel(/Type 192.168.56.0\/24/).fill("192.168.56.0/24");
  await expect(scan.getByText("Interface exists")).toBeVisible();
  await expect(scan.getByRole("button", { name: "Start scan" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await view(page, "Activity log").click();
  await expect(page.getByRole("list", { name: "Events" }).getByText("refused")).toBeVisible();
});

test("the phone layout starts with the table and keeps every view reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#token=${token()}`);
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(view(page, "Activity log")).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("demo captures show rule detections and explain unusual activity", async ({ page }) => {
  await openDemo(page);
  await view(page, "Traffic").click();
  await expect(page.getByRole("heading", { name: /tried 200 ports/ })).toBeVisible();
  await page.getByRole("tab", { name: "Unusual activity" }).click();
  await expect(page.getByRole("status")).toContainText("flagged by the model");
  await expect(page.getByRole("cell", { name: /destination ports 200/ })).toBeVisible();
});

test("a capture can be imported into the live workspace and junk is refused", async ({ page }) => {
  await page.goto(`/#token=${token()}`);
  await view(page, "Traffic").click();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "junk.pcap", mimeType: "application/octet-stream", buffer: Buffer.from("not a capture at all") });
  await expect(page.getByRole("alert")).toContainText("not a readable");
  const header = Buffer.from("d4c3b2a1020004000000000000000000ffff000001000000", "hex");
  const frame = Buffer.concat([Buffer.alloc(12, 2), Buffer.from("86dd", "hex"), Buffer.alloc(40)]);
  const record = Buffer.alloc(16);
  record.writeUInt32LE(frame.length, 8);
  record.writeUInt32LE(frame.length, 12);
  await input.setInputFiles({ name: "small.pcap", mimeType: "application/octet-stream", buffer: Buffer.concat([header, record, frame]) });
  await expect(page.getByRole("heading", { name: "small.pcap" })).toBeVisible();
});

test("the demo does not invent an OpenVAS report", async ({ page }) => {
  await openDemo(page);
  await view(page, "Findings").click();
  await page.getByRole("tab", { name: "OpenVAS comparison" }).click();
  await expect(page.getByRole("heading", { name: "No imported reports in the demo" })).toBeVisible();
});

test("dropdowns work from the keyboard and filter the chart", async ({ page }) => {
  await openDemo(page);
  const filter = page.getByRole("combobox", { name: "Filter by priority" });
  await filter.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox", { name: "Filter by priority" })).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await filter.click();
  await page.getByRole("option", { name: "Medium" }).click();
  await expect(page.getByText("3 of 4 devices match")).toBeVisible();
});

test("severity bars and evidence grades filter the findings", async ({ page }) => {
  await openDemo(page);
  await view(page, "Findings").click();
  const count = page.getByRole("heading", { name: /^\d+ findings?$/ });
  await expect(count).toHaveText("11 findings");
  await page.getByRole("list", { name: "By severity" }).getByRole("button", { name: /^High/ }).click();
  await expect(count).toHaveText("4 findings");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(count).toHaveText("11 findings");
});

test("a recorded capture can be replayed and is labelled as recorded", async ({ page }) => {
  await openDemo(page);
  await view(page, "Traffic").click();
  const replay = page.getByRole("region", { name: "Replay" });
  await expect(replay.getByText("Recorded capture, not live")).toBeVisible();
  const position = replay.getByRole("slider", { name: "Replay position" });
  await replay.getByRole("button", { name: "Replay", exact: true }).click();
  await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(1);
  await replay.getByRole("button", { name: "Pause" }).click();
  const paused = await position.inputValue();
  await page.waitForTimeout(400);
  expect(await position.inputValue()).toBe(paused);
  await replay.getByRole("button", { name: "Stop replay" }).click();
  await expect(replay.getByText("packets in the capture")).toBeVisible();
});

test("Escape in fullscreen closes the device first and then fullscreen", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Fullscreen" }).click();
  await page.locator('[data-node][data-role="server"]').first().click();
  await expect(page.getByRole("complementary")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Fullscreen" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Fullscreen" })).toHaveAttribute("aria-pressed", "false");
});

test("reduced motion removes the waves and moving dots", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDemo(page);
  await expect(page.locator("animateMotion, .wave, .pulse, .flow")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Decorative motion" })).toHaveCount(0);
});

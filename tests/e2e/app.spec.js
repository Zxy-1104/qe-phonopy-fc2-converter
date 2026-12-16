"use strict";

const { test, expect } = require("@playwright/test");
const fs = require("fs");
const os = require("os");
const path = require("path");
const core = require("../../core.js");

const ROOT = path.join(__dirname, "..", "..");

function collectPageErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

test("forward page: synthetic sample conversion, download and language switch", async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await page.goto("/index.html");
  await expect(page.locator("h1")).toContainText("FC2");
  await page.click("#btnLoadSample");
  await expect(page.locator("#headerInput")).toHaveValue(/ F/);
  await page.click("#btnConvert");
  await expect(page.locator("#outputPreview")).toHaveValue(/1\s+1\s+1\s+1/, { timeout: 15000 });
  await expect(page.locator("#btnDownload")).toBeEnabled();
  await expect(page.locator("#kpiN")).toHaveText("16");

  const downloadPromise = page.waitForEvent("download");
  await page.click("#btnDownload");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("FORCE_CONSTANTS_ifc2.fc");
  const filePath = await download.path();
  const text = fs.readFileSync(filePath, "utf8");
  expect(text).toContain("2   2   2");

  await page.click("#langToggle");
  await expect(page.locator("h1")).toContainText("Converter");
  await expect(page.locator("#btnConvert")).toHaveText("Convert");

  expect(errors).toEqual([]);
});

test("forward page: upload complete ifc2 extracts header; stale result invalidation", async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await page.goto("/index.html");
  await page.setInputFiles(
    "#ifc2HeaderFile",
    path.join(ROOT, "samples", "sample_ifc2_2atom_2x2x2.fc")
  );
  await expect(page.locator("#headerInput")).toHaveValue(/ F/);
  const value = await page.locator("#headerInput").inputValue();
  expect(value.trim().split("\n").length).toBe(6);

  await page.setInputFiles("#fc2File", path.join(ROOT, "samples", "sample_fc2_2atom_2x2x2.txt"));
  await expect(page.locator("#fc2Meta")).toHaveValue(/N = 16/, { timeout: 15000 });
  await page.click("#btnConvert");
  await expect(page.locator("#outputPreview")).toHaveValue(/1\s+1\s+1\s+1/, { timeout: 15000 });
  await expect(page.locator("#btnDownload")).toBeEnabled();
  await page.fill("#dimsInput", "2 2 2");
  await expect(page.locator("#btnDownload")).toBeDisabled();
  await expect(page.locator("#outputPreview")).toHaveValue("");
  expect(errors).toEqual([]);
});

test("forward page: invalid header shows a clear error", async ({ page }) => {
  await page.goto("/index.html");
  await page.click("#btnLoadSample");
  await page.fill("#headerInput", core.SAMPLE_HEADER_2ATOM.replace(/\n F\n/, "\n"));
  await page.click("#btnConvert");
  await expect(page.locator("#log")).toContainText("E_LRIGID", { timeout: 15000 });
});

test("reverse page: synthetic sample conversion and download", async ({ page }) => {
  const errors = collectPageErrors(page);
  await page.goto("/ifc2_to_fc2.html");
  await page.click("#btnSample");
  await expect(page.locator("#metaOut")).toHaveValue(/nat=2/);
  await page.click("#btnConvert");
  await expect(page.locator("#outputPreview")).toHaveValue(/^16\s+16/, { timeout: 15000 });
  await expect(page.locator("#btnDownload")).toBeEnabled();
  await expect(page.locator("#btnBorn")).toBeDisabled();
  const downloadPromise = page.waitForEvent("download");
  await page.click("#btnDownload");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("FORCE_CONSTANTS");
  const text = fs.readFileSync(await download.path(), "utf8");
  expect(text.startsWith("16  16\n")).toBe(true);
  expect(errors).toEqual([]);
});

test("reverse page: T header exposes BORN download", async ({ page }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fc2-e2e-"));
  const syn = core.generateSyntheticFc2({ nat: 4, dims: [2, 2, 2] });
  const ifc = core.convertFc2ToIfc2(syn.text, core.SAMPLE_HEADER, { dims: [2, 2, 2] }).text;
  const ifcPath = path.join(dir, "wurtzite.fc");
  fs.writeFileSync(ifcPath, ifc, "utf8");

  await page.goto("/ifc2_to_fc2.html");
  await page.setInputFiles("#ifc2File", ifcPath);
  await expect(page.locator("#metaOut")).toHaveValue(/lrigid=true/, { timeout: 15000 });
  await page.click("#btnConvert");
  await expect(page.locator("#btnBorn")).toBeEnabled({ timeout: 15000 });
  const downloadPromise = page.waitForEvent("download");
  await page.click("#btnBorn");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("BORN");
  const born = fs
    .readFileSync(await download.path(), "utf8")
    .trim()
    .split("\n");
  expect(born.length).toBe(6);
  expect(born[0]).toBe("default");
});

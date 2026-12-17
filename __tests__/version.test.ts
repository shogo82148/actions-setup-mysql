import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), "setup-mysql-cache-"));
process.env["RUNNER_TOOL_CACHE"] = cacheRoot;

import * as tc from "@actions/tool-cache";
import { matchVersion, toCacheKey } from "../src/installer.js";

describe("matchVersion", () => {
  it.each([
    // three-part versions behave as semver
    ["8.4.13", "8.4", true],
    ["8.4.13", "8.4.13", true],
    ["8.4.13", "8.4.12", false],
    ["8.4.13", "*", true],
    // four-part versions match broad requests
    ["26.10.0.1", "*", true],
    ["26.10.0.1", "26", true],
    ["26.10.0.1", "26.10", true],
    ["9.7.4.1", "9.7", true],
    ["8.4.13.1", "8.4", true],
    ["8.4.13.1", "8.4.13", true],
    ["8.4.13.1", "8.0", false],
    // four-part requests must match exactly
    ["26.10.0.1", "26.10.0.1", true],
    ["26.10.0", "26.10.0.1", false],
    ["26.10.0.2", "26.10.0.1", false],
  ])("matchVersion(%s, %s) = %s", (available, requested, expected) => {
    expect(matchVersion(available, requested)).toBe(expected);
  });
});

describe("toCacheKey", () => {
  it.each([
    ["8.4.13", "8.4.13"],
    ["26.10.0.1", "26.10.0-1"],
  ])("toCacheKey(%s) = %s", (version, expected) => {
    expect(toCacheKey(version)).toBe(expected);
  });

  afterAll(() => {
    fs.rmSync(cacheRoot, { recursive: true, force: true });
  });

  it("can be found in the tool cache", async () => {
    const src = fs.mkdtempSync(path.join(os.tmpdir(), "setup-mysql-src-"));
    try {
      fs.writeFileSync(path.join(src, "dummy"), "");
      await tc.cacheDir(src, "mysql", toCacheKey("26.10.0.1"));
      await tc.cacheDir(src, "mysql", toCacheKey("26.10.0"));
      expect(tc.find("mysql", toCacheKey("26.10.0.1"))).toBe(
        path.join(cacheRoot, "mysql", "26.10.0-1", os.arch()),
      );
      expect(tc.find("mysql", toCacheKey("26.10.0"))).toBe(
        path.join(cacheRoot, "mysql", "26.10.0", os.arch()),
      );
    } finally {
      fs.rmSync(src, { recursive: true, force: true });
    }
  });
});

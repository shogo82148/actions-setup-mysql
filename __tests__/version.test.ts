import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), "setup-mysql-cache-"));
process.env["RUNNER_TOOL_CACHE"] = cacheRoot;

import * as tc from "@actions/tool-cache";
import { findCachedTool, matchVersion } from "../src/installer.js";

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

describe("findCachedTool", () => {
  afterAll(() => {
    fs.rmSync(cacheRoot, { recursive: true, force: true });
  });

  it("finds four-part and three-part versions in the tool cache", async () => {
    expect(findCachedTool("mysql", "26.10.0.1")).toBe("");

    const src = fs.mkdtempSync(path.join(os.tmpdir(), "setup-mysql-src-"));
    try {
      fs.writeFileSync(path.join(src, "dummy"), "");
      // the cache directory must be named by the four-part version as it is.
      expect(await tc.cacheDir(src, "mysql", "26.10.0.1")).toBe(
        path.join(cacheRoot, "mysql", "26.10.0.1", os.arch()),
      );
      expect(await tc.cacheDir(src, "mysql", "26.10.0")).toBe(
        path.join(cacheRoot, "mysql", "26.10.0", os.arch()),
      );
      expect(findCachedTool("mysql", "26.10.0.1")).toBe(
        path.join(cacheRoot, "mysql", "26.10.0.1", os.arch()),
      );
      expect(findCachedTool("mysql", "26.10.0")).toBe(
        path.join(cacheRoot, "mysql", "26.10.0", os.arch()),
      );
      expect(findCachedTool("mysql", "26.10.0.2")).toBe("");
    } finally {
      fs.rmSync(src, { recursive: true, force: true });
    }
  });
});

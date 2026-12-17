import { matchVersion } from "../src/installer.js";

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

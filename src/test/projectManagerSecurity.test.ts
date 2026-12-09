import { describe, expect, it } from "vitest";
import { removedProjectFilePaths, shouldDenyBlockedUser } from "../../supabase/functions/project-manager/security";

describe("project manager access safeguards", () => {
  it("denies project access to blocked verified users but preserves super-admin access", () => {
    expect(shouldDenyBlockedUser(false, true, true)).toBe(true);
    expect(shouldDenyBlockedUser(false, true, false)).toBe(false);
    expect(shouldDenyBlockedUser(false, true, null)).toBe(true);
    expect(shouldDenyBlockedUser(true, true, true)).toBe(false);
  });

  it("returns only safe file paths removed from a replacement project file list", () => {
    expect(removedProjectFilePaths(
      [{ path: "index.html" }, { path: "src/old.js" }, { path: "src/old.js" }, { path: "../private.txt" }],
      ["index.html", "src/new.js"],
    )).toEqual(["src/old.js"]);
  });
});
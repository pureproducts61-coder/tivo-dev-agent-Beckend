import { describe, expect, it } from "vitest";
import { isTrustedPreviewSource, parseSandboxLog } from "@/lib/tivo/sandboxRunner";

describe("live preview message security", () => {
  it("accepts messages only from the preview iframe", () => {
    const frame = {} as Window;
    expect(isTrustedPreviewSource(frame, frame)).toBe(true);
    expect(isTrustedPreviewSource({} as Window, frame)).toBe(false);
    expect(isTrustedPreviewSource(null, frame)).toBe(false);
  });

  it("rejects malformed log messages and bounds accepted text", () => {
    expect(parseSandboxLog({ type: "OTHER", level: "error", text: "x", ts: 1 })).toBeNull();
    expect(parseSandboxLog({ type: "TIVO_SANDBOX_LOG", level: "fatal", text: "x", ts: 1 })).toBeNull();
    expect(parseSandboxLog({ type: "TIVO_SANDBOX_LOG", level: "error", text: 5, ts: 1 })).toBeNull();
    expect(parseSandboxLog({ type: "TIVO_SANDBOX_LOG", level: "ready", text: "r".repeat(2500), ts: 1 })?.text)
      .toHaveLength(2000);
  });
});
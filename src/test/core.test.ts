import { describe, it, expect } from "vitest";
import { evaluateGate, legacyRiskToGate } from "@/core/control-plane/security-gates";
import { compose } from "@/core/composition/engine";
import { CAPABILITY_MANIFEST } from "@/core/capabilities/manifest";
describe("A0-A4 gates", () => {
  it("unknown level is denied", () => expect(evaluateGate(undefined, { authenticated: true })).toBe("DENY"));
  it("A3 needs boundary approval", () => {
    expect(evaluateGate("A3", { authenticated: true, planApproved: true })).toBe("REQUIRE_APPROVAL");
    expect(evaluateGate("A3", { authenticated: true, boundaryApproved: true })).toBe("ALLOW");
  });
  it("A4 needs dual approval", () => expect(evaluateGate("A4", { authenticated: true, boundaryApproved: true })).toBe("REQUIRE_DUAL_APPROVAL"));
  it("A2 allowed after plan approval", () => expect(evaluateGate("A2", { authenticated: true, planApproved: true })).toBe("ALLOW"));
  it("unauthenticated side effects denied", () => expect(evaluateGate("A1", { authenticated: false })).toBe("DENY"));
  it("legacy HIGH maps to A3", () => expect(legacyRiskToGate("HIGH", true)).toBe("A3"));
});
describe("composition", () => {
  it("has 10 capabilities", () => expect(CAPABILITY_MANIFEST).toHaveLength(10));
  it("verdict composes full chain in order", () =>
    expect(compose("verdict").steps).toEqual(["PERCEIVE", "UNDERSTAND", "GENERATE", "TRANSFORM", "EXECUTE", "OBSERVE", "VERIFY"]));
  it("reports missing instead of inventing", () => expect(compose("teleport").missing).toEqual(["teleport"]));
});

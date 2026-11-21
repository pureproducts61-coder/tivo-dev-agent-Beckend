/** TIVO — A0–A4 deny-by-default gate. Deterministic, no AI. */
import type { GateLevel } from "@/core/capabilities/manifest";
export type GateDecision = "ALLOW" | "REQUIRE_APPROVAL" | "REQUIRE_DUAL_APPROVAL" | "DENY";
export interface GateContext { authenticated: boolean; planApproved?: boolean; boundaryApproved?: boolean; dualApproved?: boolean; known?: boolean }
const ORDER: GateLevel[] = ["A0", "A1", "A2", "A3", "A4"];
export function evaluateGate(level: GateLevel | undefined, ctx: GateContext): GateDecision {
  if (!level || !ORDER.includes(level) || ctx.known === false) return "DENY";
  if (!ctx.authenticated) return level === "A0" ? "ALLOW" : "DENY";
  if (level === "A0" || level === "A1") return "ALLOW";
  if (level === "A2") return ctx.planApproved ? "ALLOW" : "REQUIRE_APPROVAL";
  if (level === "A3") return ctx.boundaryApproved ? "ALLOW" : "REQUIRE_APPROVAL";
  return ctx.dualApproved ? "ALLOW" : "REQUIRE_DUAL_APPROVAL";
}
/** Map legacy world.ts risk to gate level. */
export function legacyRiskToGate(risk: "LOW" | "MEDIUM" | "HIGH", sideEffect: boolean): GateLevel {
  if (risk === "HIGH") return "A3";
  if (risk === "MEDIUM") return sideEffect ? "A2" : "A1";
  return sideEffect ? "A1" : "A0";
}

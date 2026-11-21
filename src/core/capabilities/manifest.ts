/** TIVO — 10 core capabilities as declarative manifests (no if/else routing). */
import type { Primitive } from "@/lib/tivo/world";
export type GateLevel = "A0" | "A1" | "A2" | "A3" | "A4";
export interface CapabilityManifest {
  id: Primitive; provides: string[]; requires: string[]; after: Primitive[]; risk: GateLevel; description: string;
}
export const CAPABILITY_MANIFEST: CapabilityManifest[] = [
  { id: "PERCEIVE", provides: ["input"], requires: [], after: [], risk: "A0", description: "Read input, files, pages" },
  { id: "UNDERSTAND", provides: ["intent"], requires: ["input"], after: ["PERCEIVE"], risk: "A0", description: "Derive goal/intent" },
  { id: "ACCESS", provides: ["resource"], requires: ["intent"], after: ["UNDERSTAND"], risk: "A0", description: "Reach resources/APIs/storage" },
  { id: "GENERATE", provides: ["draft"], requires: ["intent"], after: ["UNDERSTAND"], risk: "A0", description: "Produce code/text/plan proposals" },
  { id: "TRANSFORM", provides: ["change"], requires: ["draft"], after: ["GENERATE"], risk: "A2", description: "Write/convert data or files" },
  { id: "COMPOSE", provides: ["pipeline"], requires: ["intent"], after: ["UNDERSTAND"], risk: "A0", description: "Chain manifests into a plan" },
  { id: "EXECUTE", provides: ["result"], requires: ["change"], after: ["TRANSFORM"], risk: "A3", description: "Run via TDEF runtime" },
  { id: "OBSERVE", provides: ["evidence"], requires: ["result"], after: ["EXECUTE"], risk: "A0", description: "Collect real runtime facts" },
  { id: "VERIFY", provides: ["verdict"], requires: ["evidence"], after: ["OBSERVE"], risk: "A0", description: "Check goal met on evidence" },
  { id: "RECOVER", provides: ["result"], requires: ["verdict"], after: ["VERIFY"], risk: "A1", description: "Retry/alternate path, max 5" },
];
export const getManifest = (id: Primitive) => CAPABILITY_MANIFEST.find((m) => m.id === id);

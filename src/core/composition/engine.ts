/** TIVO — composes a primitive chain from manifest metadata (requires/provides/after). */
import { CAPABILITY_MANIFEST, type CapabilityManifest } from "@/core/capabilities/manifest";
import type { Primitive } from "@/lib/tivo/world";
export interface Composition { steps: Primitive[]; missing: string[] }
/** Resolve the steps needed to obtain `goal` (a provided token, e.g. "verdict"). */
export function compose(goal: string, have: string[] = [], manifest: CapabilityManifest[] = CAPABILITY_MANIFEST): Composition {
  const steps: Primitive[] = []; const missing: string[] = []; const owned = new Set(have); const visiting = new Set<string>();
  const need = (token: string) => {
    if (owned.has(token)) return;
    if (visiting.has(token)) { missing.push(token); return; }
    visiting.add(token);
    const m = manifest.find((x) => x.provides.includes(token) && x.id !== "RECOVER");
    if (!m) { missing.push(token); return; }
    m.requires.forEach(need);
    if (!steps.includes(m.id)) steps.push(m.id);
    m.provides.forEach((p) => owned.add(p));
  };
  need(goal);
  return { steps, missing };
}

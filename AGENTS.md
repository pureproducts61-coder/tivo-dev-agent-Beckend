
- Runtime connections live in backend-only `runtime_connections` referencing `system_credentials` keys; browser gets secret-free descriptors via backend-api `runtimes/*`. Why: Credential != Runtime != Capability, no secrets client-side.
- Private AI instructions are read through a super-admin-checked backend route, never directly from browser database access. Why: client bundles and ordinary authenticated sessions must not expose internal guidance.
- One Brain (`src/lib/tivo/brain.ts`) picks the AI provider (local → configured → Lovable last) and reviews model output as untrusted proposals; models never execute, authorize, or declare success. Why: providers are swappable, the Brain is singular.
- Evidence (`src/lib/tivo/evidence.ts`) records only facts a runtime actually returned and attaches them to every TDEF result; success of a goal requires VERIFY on this evidence. Why: no fake progress or completion.
- The app-wide live preview drawer belongs to `AppShell`; feature pages dispatch a project ID instead of owning duplicate drawers. Why: project actions must work from any active route.

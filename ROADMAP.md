# TIVO Master Roadmap (canonical — all work follows this)

Principles (never violated): One Brain decides; models only propose. 10 primitives
(PERCEIVE, UNDERSTAND, ACCESS, TRANSFORM, EXECUTE, GENERATE, COMPOSE, OBSERVE, VERIFY,
RECOVER) are the Brain's tools, never separate brains. Provider order: local → configured
→ Lovable last. Credential != Runtime != Capability; secrets backend-only. EXECUTE never
self-authorizes. No success without VERIFY on real evidence. No fake progress, no static
robotic cards. One plan approval covers in-project work; ask again only at boundaries
(deploy/hosting, credentials, user's machine, destructive). Everything dynamic, nothing fixed.

## Reuse as-is
DB tables (projects, conversations, messages, proposed_changes, job_queue, system_credentials,
system_memory, execution_events, notifications, profiles, user_roles, ai_constitution);
edge functions backend-api, project-manager, sandbox, ai-engine (adapt, not rewrite);
hf-docker build engine + GH Actions; AppShell/Chat UI/design tokens;
src/lib/tivo: world, cognition, evidence, brain, capabilities, events, device, runtimes,
runtimeConnections, approval, verification, recovery, tdef.

## Steps
- [x] 1 World model + affordances + Control (world.ts)
- [x] 2 TDEF real interaction execution (tdef.ts)
- [x] 3 Evidence layer + One Brain provider selection (evidence.ts, brain.ts)
- [x] 4 Verification (6 states) + scoped approval + 5-step recovery (tests: step4.test.ts)
- [x] 5 Dynamic synthesis (synthesis.ts, step5.test.ts) & gap negotiation — Brain reports gaps, proposes alternatives, asks user; never invents tools
- [ ] 6 Dynamic Resource & Credential Vault UI — add/remove local/external/Lovable models, runtimes, hosting; secret-free status (connected, health, capabilities, approval needed). Merge HybridSettings + System into SettingsSheet. Fix credential-name mismatch.
  - [x] Legacy HybridSettings no longer edits duplicate keys; System shows live resource health; Advanced offers cache, diagnostics, and database checks.
- [x] 6a Chat fixes — first reply no longer wiped by restore, project picker at top of the input ⋮ menu, ⋮ menu acts on picked project, real ZIP download, truthful analytics/visitors/performance
- [ ] 7 Real execution & observability — ai-engine uses brain.selectProvider (remove hardcoded gateway, fix stream fallback); job_queue worker/Docker runtime; real logs/exit codes; DEGRADED/UNAVAILABLE honesty; unify proposals denied/rejected
- [ ] 8 Dynamic conversational UI — plan preview, one-click approve/customize, live status, evidence badges, verdict + recovery explanation; unify constitution into ai_constitution (10 primitives + rules)
  - [x] Verified plans open the shared in-app preview; evidence badges and recovery explanation remain open.
- [ ] 9 Native export — APK/EXE/ZIP with hash/size verification and download
- [ ] 10 Full E2E proof, cleanup of legacy pages only after parity, system lock

## Master Vision v2 (from TIVO master manifest) — Build mode follows this exactly
Tenets: One Brain != One Model; manifest composition (no if/else); TDEF + A0–A4 deny-by-default;
honest telemetry; sealed vault + local autonomy (cloud → client-direct → on-device).
Gates: A0 read-only=allow; A1 local reversible=allow; A2 cloud reversible=plan approval;
A3 irreversible/external (deploy, credentials, spend, delete)=boundary approval; A4 system critical=dual approval.

Target layout (src/lib/tivo stays; src/core re-exports it so nothing breaks):
- [x] src/core/brain, tdef, world (re-export barrels)
- [x] src/core/capabilities/manifest.ts — 10 capabilities: provides/requires/after/risk
- [x] src/core/control-plane/security-gates.ts — evaluateGate(A0–A4), legacyRiskToGate
- [x] src/core/composition/engine.ts — compose(goal) from manifest, reports missing
- [x] src/local/code-runner.ts — Web Worker JS sandbox (no network, timeout)
- [x] src/local/device-engine.ts — honest CPU/RAM/storage/WebGPU profile
- [x] V1 Wire evaluateGate into world.authorize; TDEF consumes its approval result. A4 remains denied until a distinct dual-approval flow exists.
- [ ] V2 Register local code-runner as a TDEF runtime ("local.run_js", A1) + evidence
- [ ] V3 Sealed vault: src/local/sealed-vault.ts (WebCrypto AES-GCM in IndexedDB) + client-direct router
- [ ] V4 Offline mirror: src/local/db.ts IndexedDB + user-approved sync; precaching sw.js
- [ ] V5 Chat: slash commands /search /code /web, live preview drawer, mobile bottom bar, profile + storage meter
  - [x] Live preview is shared by Chat and project menus and reads the selected project's stored source files.
- [ ] V6 Local models: detect WebGPU + Ollama :11434 → Brain provider list (local first)
- [ ] V7 Termux/localhost bridge (:8088 pairing), full offline small LLM
Then legacy Steps 7–10 above.

## Lovable resources placement (dynamic, activated when a step needs them)
AI Gateway → Brain model runtime (last resort). Cloud DB → state plane. Cloud functions →
World/Control/TDEF adapters. Secrets → credential vault. Storage → artifact resource +
evidence refs. Web search → research runtime. Auth → Control plane identity.

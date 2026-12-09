# TIVO Canonical Core Architecture Contract

**Document role:** This is the single authoritative specification for TIVO's core architecture. It defines the intended architecture; it does not claim that proposed components are already implemented.

**Scope of the status review:** Status labels below are based on the architecture notes and the minimum relevant source modules reviewed for this document. This is not a full project audit.

## 1. Authority and status language

When older architecture notes or roadmap statements conflict with this contract, this document governs the target architecture. The source code remains the authority for what is implemented today; roadmap files may sequence the work but must not redefine these principles.

- **EXISTING** — directly supported by current source code.
- **PARTIAL** — a real implementation exists, but it does not yet satisfy the full contract or is not wired through the full user workflow.
- **MISSING** — no implementation was found in the reviewed source areas.
- **PROPOSED** — a required target design or future implementation, not a claim about current behavior.

These labels describe the reviewed evidence, not a guarantee that every project path was audited.

## 2. Immutable architectural principles

1. **Local-first, cloud-optional.** A user's local data is the primary source of truth. Cloud services may extend TIVO but must not be required for core use.
2. **Portable storage.** IndexedDB is the initial browser storage adapter. SQLite or OPFS may be added behind the same storage contract. Cloud databases are optional adapters.
3. **One Brain.** One coordinating Brain owns intent interpretation and orchestration across World, capabilities, composition, permissions, TDEF, evidence, verification, and recovery. Individual models and runtimes are advisors or executors, not independent authorities.
4. **Models propose; policy authorizes.** Model output is untrusted input. Deterministic TIVO control-plane rules—not a model, provider, or plugin—authorize actions.
5. **No mandatory vendor.** No model provider, runtime, database vendor, or cloud platform may become a mandatory architectural dependency.
6. **Brokered credentials.** Raw secrets are isolated behind secure brokers. They must not be exposed to models, browser UI, logs, ordinary application data, or plugin code.
7. **Bounded plugins.** Plugins require validated manifests, declared capabilities, a compatible runtime contract, and explicit permission boundaries. Plugins cannot bypass World, Control, or TDEF.
8. **General-purpose work.** TIVO's core is not limited to coding. It composes declared capabilities for research, information work, files, automation, building, and other supported tasks.
9. **Evidence before claims.** TIVO must not claim execution, testing, deployment, or goal success without facts returned by a real runtime and a verification decision based on those facts.
10. **Portable lifecycle.** Schemas, migrations, bootstrap, repositories, and exported data must be designed to move between supported environments without making one database vendor the application contract.

## 3. Current implementation map

| Area | Status | Current source evidence and limits |
|---|---|---|
| One Brain and provider proposals | **PARTIAL** | `src/lib/tivo/brain.ts` selects among available providers and reviews model proposals. `src/lib/tivo/router.ts` classifies intent and selects a capability/runtime. These pieces exist, but the Brain is not yet a single end-to-end coordinator for every action path. |
| Ten primitives and World affordances | **EXISTING** | `src/lib/tivo/world.ts` declares the ten primitives, resource references, affordances, validation, and deterministic authorization. The current affordance catalog is small and does not represent every possible capability. |
| Capability classes and availability | **EXISTING** | `src/lib/tivo/capabilities.ts` classifies inference, execution, and research capabilities, and provides task classification. Availability is meaningful only where a runtime advertises and implements the required methods. |
| Capability manifest and composition | **PARTIAL** | `src/core/capabilities/manifest.ts` declares primitive dependencies; `src/core/composition/engine.ts` resolves a goal from `provides`/`requires`. This is not yet a complete plugin catalog or proof that every composed step has an executable binding. |
| A0–A4 security gates | **PARTIAL** | `src/core/control-plane/security-gates.ts` contains deterministic gate decisions and is called by World authorization. The legacy risk mapping does not fully distinguish local from cloud actions, and A4 remains denied because a distinct dual-approval flow is absent. |
| Scoped plan approval | **EXISTING** | `src/lib/tivo/approval.ts` limits plan grants to listed resources and affordances and does not let a grant cover boundary-crossing or destructive actions. |
| Runtime registry and adapters | **PARTIAL** | `src/lib/tivo/runtimes.ts` defines runtime contracts, capabilities, health, and availability. `src/lib/tivo/runtimeConnections.ts` loads secret-free descriptors, but reports execution connections as degraded when no verified generic execution proxy is enabled. |
| TDEF dispatch | **PARTIAL** | `src/lib/tivo/tdef.ts` denies unauthorized requests, selects a runtime, prevents repeat successful idempotency keys, and records actual results. Only a limited set of affordances is currently dispatched; unsupported bindings fail honestly. |
| Evidence and verification | **EXISTING** | `src/lib/tivo/evidence.ts` extracts facts from runtime output; `src/lib/tivo/verification.ts` is the verdict authority. Evidence is currently held in an in-memory session map, not a portable durable evidence store. |
| Recovery | **EXISTING** | `src/lib/tivo/recovery.ts` retries and re-verifies up to five times, stopping for blocked or unverifiable outcomes. |
| Local JavaScript runner and device profile | **PARTIAL** | `src/local/code-runner.ts` runs JavaScript in a Web Worker with a timeout and disables selected network APIs; `src/local/device-engine.ts` reports available device signals. The runner is not registered as a TDEF runtime and is not, by itself, a complete security boundary for hostile code. |
| Local-first project storage | **MISSING** | No IndexedDB project database or storage adapter was found in the reviewed `src/core`, `src/local`, or TIVO core modules. The current project uses a Supabase client integration; the reviewed code does not establish local data as the primary source of truth. |
| Portable repository/schema/migration contract | **MISSING** | No storage port, portable migration/bootstrap contract, or interchangeable database adapter was found in the reviewed core modules. Existing vendor-specific integration types do not satisfy this contract. |
| Secure credential broker | **PARTIAL** | Project rules and runtime descriptors intend backend-only credentials. However, `src/lib/tivo/runtimeConnections.ts` accepts a `masterSecret` in client-module options and sends it in a request header. This conflicts with the brokered-credential principle and must be reconciled before credential isolation can be considered complete. |
| Validated plugin system | **MISSING** | The capability manifest describes TIVO primitives; no complete plugin manifest validation, plugin permission enforcement, or plugin lifecycle system was found in the reviewed source. |
| General-purpose capability coverage | **PARTIAL** | Capability types include research, browser, files, execution, builds, tests, security scans, deployment, and model management. Actual runtime bindings and task orchestration do not yet cover all declared capabilities. |

## 4. Core responsibilities and dependency boundaries

### Core responsibilities

- **Brain:** Interpret a goal, request a proposal when appropriate, reject invalid model suggestions, select required capabilities, and coordinate the verified work cycle. The Brain does not grant itself permissions or execute model output.
- **Capability catalog and composition:** Describe what TIVO can do, the inputs and prerequisites, and which capabilities compose into a requested outcome. A declared capability is not proof that a runtime is available.
- **World:** Describe known resources and real affordances; validate resource scope and inputs; produce an interaction request. World does not perform side effects.
- **Control plane:** Resolve identity, policy gates, approvals, and boundary checks deterministically. Denial or missing authorization is final for that request.
- **TDEF:** Select a runtime that actually implements the requested operation, execute only an authorized request, apply idempotency and cancellation where supported, and return the runtime result.
- **Evidence and verification:** Preserve runtime-returned facts, associate them with the task, and decide PASS/PARTIAL/FAILED/UNCERTAIN/BLOCKED/NOT_VERIFIABLE. Models and UI labels cannot replace this decision.
- **Recovery:** Retry only through the defined recovery policy and verify each attempt. Recovery cannot bypass denial, missing permissions, or missing runtime capability.
- **Adapters:** Implement provider, runtime, storage, and cloud-specific details behind TIVO-owned contracts. They may report facts and perform their declared operation, but cannot change TIVO policy.

### Dependency rules

1. Core contracts may depend on platform-neutral types and browser primitives, but not on a specific AI vendor, cloud provider, database client, or plugin package.
2. Vendor SDKs, database clients, and network protocols belong in adapters or integration boundaries. Vendor-specific types must not leak into Brain, World, composition, Control, or TDEF contracts.
3. UI code requests actions through TIVO-owned interfaces. It must not directly invoke a privileged runtime, choose an authorization outcome, or receive raw credentials.
4. Storage repositories depend on a storage contract. Feature logic depends on repositories, not directly on IndexedDB, SQLite, OPFS, or a cloud database.
5. A plugin may depend only on its declared inputs and capabilities. Every operation returns through the same World → Control → TDEF → Evidence path as built-in work.
6. A runtime is an implementation environment, not a capability. A model that can describe a build is not a build runtime.

## 5. Canonical data and execution flow

The following is the **target flow**. Current source implements several stages, but not every connection is complete.

```text
User / UI
   │ goal and authorized context
   ▼
One Brain ── derives intent and requests an untrusted model proposal when useful
   │ validated goal/capability intent
   ▼
Capability Manifest + Composition ── resolves prerequisites and missing capabilities
   │ proposed interaction
   ▼
World ── resolves resource and affordance; validates inputs and scope
   │ deterministic authorization request
   ▼
Control Plane ── identity + A0–A4 policy + plan/boundary/dual approval
   │ ALLOW only
   ▼
TDEF ── selects a runtime that genuinely supports the operation
   │ execution request
   ▼
Runtime Adapter ── local, optional cloud, or another compatible environment
   │ actual result, logs, exit status, artifacts, or explicit failure
   ▼
Evidence ── records observed facts ──► VERIFY ──► Brain/UI reports the verdict
                                      │
                                      └── permitted recovery and re-verification
```

Data persistence is a separate, adapter-based path:

```text
Feature / Core repository contract
   ├── primary local adapter: IndexedDB (initial browser implementation)
   ├── future local adapters: SQLite or OPFS behind the same contract
   └── optional cloud adapter: explicit, user-governed sync or remote capability
```

The local record is authoritative. Cloud synchronization must not silently replace newer local data, erase local-only work, or make offline reads/writes impossible. Conflicts require an explicit deterministic policy and observable outcome.

## 6. Security and permission boundaries

### A0–A4 policy intent

| Gate | Intended class | Required control |
|---|---|---|
| A0 | Read-only observation | Allow only the declared read-only operation; still enforce resource scope and data visibility. |
| A1 | Local, reversible action | Allow within the user's local scope when the runtime and capability are available. |
| A2 | Reversible cloud action | Require approval of the concrete plan and its resource scope. |
| A3 | Irreversible or external-boundary action (for example publish, credential change, spend, or deletion) | Require explicit boundary approval for that action. |
| A4 | System-critical action | Require a distinct dual-approval flow. Until implemented, deny; never silently downgrade to A3. |

Gate assignment must be based on the actual resource and side effect, not only a coarse legacy risk label. Unknown action, unknown runtime, invalid manifest, missing evidence, missing approval, or unsupported capability fails closed.

### Non-negotiable safeguards

- Model output is untrusted data; it cannot authorize, execute, add capabilities, or declare success.
- Resolve ownership and privilege on a trusted boundary. Client-provided owner IDs, roles, capability claims, and approval flags are not authoritative.
- Raw credentials stay inside a secure broker boundary. UI and model prompts receive only safe status or a narrowly scoped operation result.
- Plugins and runtimes receive least privilege and only the inputs needed for their declared operation. Secrets are not ambient plugin context.
- Execution evidence identifies the runtime and operation that produced it. A model-generated summary is not execution evidence.
- Keep authentication, authorization, and data ownership checks separate from UI visibility.
- Treat local execution as untrusted code execution. A Worker or iframe boundary reduces exposure but must not be described as a complete sandbox without a documented threat model and verified controls.

## 7. Storage, schema, and portability contract

The storage design must meet these requirements before it is considered local-first:

1. **Stable storage port:** Define TIVO-owned repository and transaction interfaces for projects, conversations, messages, tasks, evidence, settings, and other persisted records. Keep adapter-specific APIs outside core features.
2. **IndexedDB first:** Implement the initial browser adapter using versioned object stores and explicit schema migrations. Browser storage limits and eviction must be surfaced honestly.
3. **Alternative adapters:** SQLite and OPFS may implement the same contract. They must not require changes to feature-level business logic.
4. **Local authority:** Local reads and writes work without a cloud connection. Cloud connectivity is an adapter/capability, not the precondition for opening or editing local work.
5. **Optional synchronization:** Sync is explicit and policy-controlled, reports conflicts, and preserves local data. It must not imply that a server copy is the canonical record.
6. **Portable schema lifecycle:** Schema versions, bootstrap data, and migrations are versioned, deterministic, repeatable where safe, and testable against each supported adapter. Migration code must not rely on vendor-managed schemas or triggers as the only source of application behavior.
7. **Import/export:** Define a documented, versioned portable representation so a user can back up and move their data without a particular cloud account.
8. **Secret separation:** Credentials are not stored in ordinary project records, exports, logs, evidence payloads, or model context. Store only broker references and non-sensitive status where needed.

## 8. Plugin and runtime contract

A future plugin manifest must be versioned and schema-validated before registration. It must declare at least:

- stable plugin ID and contract version;
- capabilities provided and required;
- accepted input and output schemas;
- compatible runtime class and minimum contract version;
- resource scope, side effects, and required gate level;
- credential references (never raw secret values);
- health, cancellation, timeout, and evidence behavior where applicable.

The registry rejects unknown capabilities, incompatible contracts, undeclared side effects, and attempts to elevate permissions. Plugin output is treated as untrusted. Registration does not automatically grant approval or prove availability.

## 9. Implementation phases

These phases are a target sequence, not a claim of completed work.

| Phase | Status | Outcome and completion condition |
|---|---|---|
| 0. Canonical contract | **EXISTING — this document** | One authoritative architecture contract exists and makes current implementation gaps explicit. |
| 1. Storage boundary and local source of truth | **PROPOSED** | Define repository/storage ports; implement IndexedDB, versioned migrations, bootstrap, export/import, and offline behavior. Verify persistence through the repository API. |
| 2. One Brain execution path | **PARTIAL → PROPOSED** | Connect intent, manifest composition, World, deterministic gates, scoped approvals, TDEF, real runtime selection, evidence, verification, and recovery through one observable path. Register local execution only after its contract and safety boundary are sufficient. |
| 3. Credential broker and security closure | **PARTIAL → PROPOSED** | Remove the client-side master-secret contract mismatch; ensure secrets remain behind trusted brokers; implement or continue to deny A4 until distinct dual approval exists. |
| 4. Validated plugins and portable adapters | **MISSING → PROPOSED** | Add manifest validation and permission boundaries; prove that model, execution, storage, and cloud adapters can be substituted without changing core policy. |
| 5. Optional sync and broader capability coverage | **PARTIAL → PROPOSED** | Add explicit local-to-cloud sync and additional general-purpose runtimes only through existing contracts; preserve honest availability and evidence reporting. |

Each implementation phase must add focused tests for its security and data-integrity rules. No phase may be marked complete because a type or UI control exists; completion requires the real flow and its evidence to satisfy the stated exit condition.

## 10. Unresolved architectural conflicts

1. **Cloud as current authority vs local-first target:** Existing project notes and integrations use a cloud database and cloud functions as active infrastructure. The reviewed core has no IndexedDB repository, so the current implementation does not yet meet the local-source-of-truth principle.
2. **Provider ordering vs provider neutrality:** The existing roadmap prescribes local → configured → Lovable ordering. This may remain a configurable preference, but no provider—including Lovable—may be a mandatory fallback or required for core operation.
3. **Client secret handling:** The reviewed runtime-connection module accepts and forwards `masterSecret` from its caller, while the project's security rule says secrets remain backend-only. This must be reconciled before the credential-broker requirement is considered satisfied.
4. **Risk mapping vs gate semantics:** Current authorization maps legacy risk/side-effect flags to gates without enough resource context to reliably distinguish A1 local reversible work from A2 cloud work or A3 boundary-crossing work.
5. **Manifest vs plugin system:** The current capability manifest describes core primitive dependencies; it is not the validated plugin contract required by this document.
6. **Runtime contract vs executable proxy:** Runtime connections can be described and health-checked, but the reviewed adapter intentionally does not expose a generic execution proxy. Advertised execution must remain DEGRADED/UNAVAILABLE until a real compatible operation path exists.
7. **Roadmap alignment:** `ROADMAP.md` contains cloud-state-plane and provider-order assumptions that need a later reconciliation with this contract. This documentation task does not modify the roadmap or application code.

## 11. Reviewed source references

- `ROADMAP.md` — current task sequencing and Master Vision v2 notes.
- `AGENTS.md` — current project architecture constraints.
- `.lovable/north-star/north-star.md` — product aim and success measure.
- `src/lib/tivo/brain.ts`, `router.ts`, `world.ts`, `capabilities.ts`, `runtimes.ts`, `runtimeConnections.ts`, `tdef.ts`, `evidence.ts`, `verification.ts`, `recovery.ts`, `approval.ts` — current core contracts and execution behavior.
- `src/core/capabilities/manifest.ts`, `src/core/composition/engine.ts`, `src/core/control-plane/security-gates.ts` — core architecture additions.
- `src/local/code-runner.ts`, `src/local/device-engine.ts` — current local utilities.
- `package.json` — current dependency evidence; a Supabase client is present, and no IndexedDB or alternative local-storage adapter package was identified in the reviewed dependency list.
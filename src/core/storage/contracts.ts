/** TIVO-owned, vendor-neutral contracts for durable local data. */

export const LOCAL_STORE_NAMES = [
  "projects",
  "conversations",
  "messages",
  "preferences",
  "tasks",
] as const;

export type LocalStoreName = (typeof LOCAL_STORE_NAMES)[number];
export type StorageConflictPolicy = "reject" | "replace";
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface ScopedRecord {
  id: string;
  owner_scope: string;
  user_id?: string | null;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

/** Local project metadata mirrors the safe fields used by the current UI. */
export interface ProjectRecord extends ScopedRecord {
  name: string;
  description?: string | null;
  status?: string;
  build_status?: string | null;
  public_url?: string | null;
  repo_url?: string | null;
}

export interface ConversationRecord extends ScopedRecord {
  title: string;
}

export interface MessageRecord extends ScopedRecord {
  conversation_id: string;
  role: string;
  content: string;
}

export interface PreferenceRecord extends ScopedRecord {
  key: string;
  value: JsonValue;
}

/** Local descriptive metadata only; this is not a job queue or execution claim. */
export interface TaskRecord extends ScopedRecord {
  status: string;
  conversation_id?: string | null;
  project_id?: string | null;
  capability?: string | null;
  summary?: string | null;
}

export interface StoreRecordMap {
  projects: ProjectRecord;
  conversations: ConversationRecord;
  messages: MessageRecord;
  preferences: PreferenceRecord;
  tasks: TaskRecord;
}

export interface StorageCapabilities {
  adapter: string;
  offline: boolean;
  transactions: boolean;
  exportImport: boolean;
  schemaVersion: number;
}

export interface StorageListOptions {
  conversationId?: string;
}

export type StorageMutation = {
  [S in LocalStoreName]:
    | {
        kind: "put";
        store: S;
        record: StoreRecordMap[S];
        conflict: StorageConflictPolicy;
      }
    | {
        kind: "delete";
        store: S;
        id: string;
        ownerScope: string;
      };
}[LocalStoreName];

export interface StorageAdapter {
  readonly capabilities: StorageCapabilities;
  initialize(): Promise<void>;
  get<S extends LocalStoreName>(
    store: S,
    id: string,
    ownerScope: string,
  ): Promise<StoreRecordMap[S] | null>;
  list<S extends LocalStoreName>(
    store: S,
    ownerScope: string,
    options?: StorageListOptions,
  ): Promise<StoreRecordMap[S][]>;
  /** Applies a set of mutations in one all-or-nothing transaction. */
  writeBatch(mutations: StorageMutation[]): Promise<void>;
  close(): void;
}

export type StorageErrorCode =
  | "UNAVAILABLE"
  | "BLOCKED"
  | "QUOTA_EXCEEDED"
  | "MIGRATION_FAILED"
  | "VALIDATION_FAILED"
  | "CONFLICT"
  | "TRANSACTION_FAILED";

export class StorageError extends Error {
  readonly name = "StorageError";

  constructor(
    readonly code: StorageErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface LocalDataArchive {
  format: "tivo-local-data";
  formatVersion: 1;
  schemaVersion: number;
  ownerScope: string;
  exportedAt: string;
  records: { [S in LocalStoreName]: StoreRecordMap[S][] };
}

export interface ImportResult {
  inserted: number;
  replaced: number;
}
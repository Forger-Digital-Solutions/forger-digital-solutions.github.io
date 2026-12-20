/**
 * SaveManager — Local-first, versioned save storage with schema migrations,
 * corruption recovery, JSON export/import, and graceful storage-unavailable fallback.
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface VersionedSave {
  schemaVersion: number;
  updatedAt: string;
}

export type SaveMigrator<T extends VersionedSave> = (raw: Record<string, unknown>, fromVersion: number) => T;

export interface SaveLoadResult<T extends VersionedSave> {
  data: T;
  persistent: boolean;
  recoveredFromCorruption: boolean;
  migrated: boolean;
  warning: string | null;
}

export const LOCAL_STORAGE_WARNING =
  'Progress is saved locally in this browser only. Clearing site data or switching devices will erase local records unless you export a backup.';

export function probeBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    const store = window.localStorage;
    const key = '__fds_arcade_probe__';
    store.setItem(key, '1');
    store.removeItem(key);
    return store;
  } catch {
    return null;
  }
}

export class SaveManager<T extends VersionedSave> {
  readonly storageKey: string;
  readonly currentVersion: number;
  private readonly createDefault: () => T;
  private readonly normalize: (raw: unknown) => T;
  private readonly migrate?: SaveMigrator<T>;
  private readonly storage: StorageLike | null;
  private memoryFallback: T | null = null;

  constructor(options: {
    storageKey: string;
    currentVersion: number;
    createDefault: () => T;
    normalize: (raw: unknown) => T;
    migrate?: SaveMigrator<T>;
    storage?: StorageLike | null;
  }) {
    this.storageKey = options.storageKey;
    this.currentVersion = options.currentVersion;
    this.createDefault = options.createDefault;
    this.normalize = options.normalize;
    this.migrate = options.migrate;
    this.storage = options.storage === undefined ? probeBrowserStorage() : options.storage;
  }

  load(): SaveLoadResult<T> {
    if (!this.storage) {
      const data = this.memoryFallback ?? this.createDefault();
      return {
        data,
        persistent: false,
        recoveredFromCorruption: false,
        migrated: false,
        warning: 'Browser local storage is unavailable; progress will not persist after closing this tab.',
      };
    }

    try {
      const rawText = this.storage.getItem(this.storageKey);
      if (!rawText) {
        return {
          data: this.createDefault(),
          persistent: true,
          recoveredFromCorruption: false,
          migrated: false,
          warning: null,
        };
      }
      const parsed: unknown = JSON.parse(rawText);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        const fresh = this.createDefault();
        this.save(fresh);
        return {
          data: fresh,
          persistent: true,
          recoveredFromCorruption: true,
          migrated: false,
          warning: 'Corrupted save data was detected and safely reset to defaults.',
        };
      }
      const obj = parsed as Record<string, unknown>;
      const rawVersion = typeof obj.schemaVersion === 'number' && Number.isFinite(obj.schemaVersion) ? obj.schemaVersion : 0;
      let migrated = false;
      let normalized: T;
      if (rawVersion !== this.currentVersion && this.migrate) {
        normalized = this.normalize(this.migrate(obj, rawVersion));
        migrated = true;
      } else {
        normalized = this.normalize(obj);
      }
      normalized.schemaVersion = this.currentVersion;
      if (migrated) this.save(normalized);
      return {
        data: normalized,
        persistent: true,
        recoveredFromCorruption: false,
        migrated,
        warning: null,
      };
    } catch {
      const fresh = this.createDefault();
      this.save(fresh);
      return {
        data: fresh,
        persistent: true,
        recoveredFromCorruption: true,
        migrated: false,
        warning: 'Unreadable save JSON was detected and safely reset to defaults.',
      };
    }
  }

  save(data: T): boolean {
    const stamped: T = {
      ...data,
      schemaVersion: this.currentVersion,
      updatedAt: new Date().toISOString(),
    };
    this.memoryFallback = stamped;
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(stamped));
      return true;
    } catch {
      return false;
    }
  }

  clear(): boolean {
    this.memoryFallback = null;
    if (!this.storage) return false;
    try {
      this.storage.removeItem(this.storageKey);
      return true;
    } catch {
      return false;
    }
  }

  exportJson(data: T): string {
    return JSON.stringify(
      {
        format: 'fds-arcade-save',
        key: this.storageKey,
        exportedAt: new Date().toISOString(),
        payload: { ...data, schemaVersion: this.currentVersion },
      },
      null,
      2,
    );
  }

  importJson(jsonText: string): { ok: true; data: T } | { ok: false; error: string } {
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (typeof parsed !== 'object' || parsed === null) {
        return { ok: false, error: 'Backup file is not a valid JSON object.' };
      }
      const envelope = parsed as Record<string, unknown>;
      if (envelope.format !== 'fds-arcade-save' || envelope.key !== this.storageKey || !envelope.payload) {
        return { ok: false, error: `Backup file does not match game save key (${this.storageKey}).` };
      }
      const rawPayload = envelope.payload as Record<string, unknown>;
      const ver = typeof rawPayload.schemaVersion === 'number' ? rawPayload.schemaVersion : 0;
      const migrated = ver !== this.currentVersion && this.migrate ? this.migrate(rawPayload, ver) : rawPayload;
      const clean = this.normalize(migrated);
      clean.schemaVersion = this.currentVersion;
      this.save(clean);
      return { ok: true, data: clean };
    } catch {
      return { ok: false, error: 'Could not parse backup JSON file.' };
    }
  }
}

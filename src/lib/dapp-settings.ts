import { useCallback, useEffect, useState } from "react";
import { Either, Schema } from "effect";

export const TaskDensitySchema = Schema.Literal("comfortable", "compact");
export type TaskDensity = typeof TaskDensitySchema.Type;

export const DappSettingsSchema = Schema.Struct({
  defaultBoardName: Schema.String,
  showCompletedTasks: Schema.Boolean,
  taskDensity: TaskDensitySchema,
});
export type DappSettings = typeof DappSettingsSchema.Type;

export const DEFAULT_DAPP_SETTINGS: DappSettings = {
  defaultBoardName: "New board",
  showCompletedTasks: true,
  taskDensity: "comfortable",
};

const DAPP_SETTINGS_STORAGE_KEY = "enbox-focus-board:dapp-settings";
const DAPP_SETTINGS_UPDATED_EVENT = "enbox-focus-board:dapp-settings-updated";

export function readDappSettings(): DappSettings {
  try {
    const stored = globalThis.localStorage?.getItem(DAPP_SETTINGS_STORAGE_KEY);
    if (!stored) {
      return DEFAULT_DAPP_SETTINGS;
    }

    return normalizeDappSettings(JSON.parse(stored));
  } catch {
    return DEFAULT_DAPP_SETTINGS;
  }
}

export function useDappSettings() {
  const [settings, setSettings] = useState<DappSettings>(() => readDappSettings());

  const writeSettings = useCallback((nextSettings: DappSettings) => {
    setSettings(nextSettings);
    try {
      globalThis.localStorage?.setItem(DAPP_SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
      globalThis.window?.dispatchEvent(new CustomEvent(DAPP_SETTINGS_UPDATED_EVENT));
    } catch {
      // Ignore blocked localStorage; the in-memory state still updates for this session.
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<DappSettings>) => {
    setSettings((current) => {
      const nextSettings = normalizeDappSettings({ ...current, ...patch });
      try {
        globalThis.localStorage?.setItem(DAPP_SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
        globalThis.window?.dispatchEvent(new CustomEvent(DAPP_SETTINGS_UPDATED_EVENT));
      } catch {
        // Ignore blocked localStorage; the in-memory state still updates for this session.
      }
      return nextSettings;
    });
  }, []);

  const resetSettings = useCallback(() => {
    writeSettings(DEFAULT_DAPP_SETTINGS);
  }, [writeSettings]);

  useEffect(() => {
    const refreshSettings = () => setSettings(readDappSettings());

    window.addEventListener(DAPP_SETTINGS_UPDATED_EVENT, refreshSettings);
    window.addEventListener("storage", refreshSettings);
    return () => {
      window.removeEventListener(DAPP_SETTINGS_UPDATED_EVENT, refreshSettings);
      window.removeEventListener("storage", refreshSettings);
    };
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}

function normalizeDappSettings(value: unknown): DappSettings {
  const decoded = Schema.decodeUnknownEither(DappSettingsSchema)(value);
  if (Either.isRight(decoded)) {
    return decoded.right;
  }

  if (!value || typeof value !== "object") {
    return DEFAULT_DAPP_SETTINGS;
  }

  const settings = value as Record<string, unknown>;

  return {
    defaultBoardName: decodeSetting(Schema.String, settings.defaultBoardName, DEFAULT_DAPP_SETTINGS.defaultBoardName),
    showCompletedTasks: decodeSetting(Schema.Boolean, settings.showCompletedTasks, DEFAULT_DAPP_SETTINGS.showCompletedTasks),
    taskDensity: decodeSetting(TaskDensitySchema, settings.taskDensity, DEFAULT_DAPP_SETTINGS.taskDensity),
  };
}

function decodeSetting<A, I>(schema: Schema.Schema<A, I, never>, value: unknown, fallback: A): A {
  const decoded = Schema.decodeUnknownEither(schema)(value);
  return Either.isRight(decoded) ? decoded.right : fallback;
}

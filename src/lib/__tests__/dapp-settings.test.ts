import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_DAPP_SETTINGS,
  readDappSettings,
  type DappSettings,
} from "../dapp-settings";

const STORAGE_KEY = "enbox-focus-board:dapp-settings";

describe("dapp settings", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns defaults when no settings are persisted", () => {
    expect(readDappSettings()).toEqual(DEFAULT_DAPP_SETTINGS);
  });

  it("decodes persisted settings", () => {
    const settings: DappSettings = {
      defaultBoardName: "Planning",
      showCompletedTasks: false,
      taskDensity: "compact",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));

    expect(readDappSettings()).toEqual(settings);
  });

  it("falls back to defaults when persisted JSON is invalid", () => {
    localStorage.setItem(STORAGE_KEY, "{invalid");

    expect(readDappSettings()).toEqual(DEFAULT_DAPP_SETTINGS);
  });

  it("recovers valid fields from mixed legacy settings", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      defaultBoardName: "Roadmap",
      showCompletedTasks: "yes",
      taskDensity: "dense",
    }));

    expect(readDappSettings()).toEqual({
      defaultBoardName: "Roadmap",
      showCompletedTasks: DEFAULT_DAPP_SETTINGS.showCompletedTasks,
      taskDensity: DEFAULT_DAPP_SETTINGS.taskDensity,
    });
  });
});

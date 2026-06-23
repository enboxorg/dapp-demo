import { Layer } from "effect";

import { BrowserEnvironmentLive } from "@/lib/browser-effects";
import { EnboxConfigLive } from "../config";
import { NetworkPolicyLive } from "./network-policy";

export const AppLayer = Layer.mergeAll(
  BrowserEnvironmentLive,
  EnboxConfigLive,
  NetworkPolicyLive,
);

export type AppServices = Layer.Layer.Success<typeof AppLayer>;

import type { AuthSession } from "@enbox/browser";

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthManager, Enbox } from "@enbox/browser";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VAULT_PASSWORD_STORAGE_KEY } from "../config";
import { EnboxProvider } from "../EnboxProvider";
import { useEnbox } from "../use-enbox";

vi.mock("../protocols", async () => {
  const { Effect } = await import("effect");
  return { ensureProtocolsReadyEffect: () => Effect.succeed(true) };
});

function DisconnectProbe() {
  const { disconnect, isConnected, isDisconnecting } = useEnbox();
  const [error, setError] = useState("");

  return (
    <>
      <div data-testid="state">
        {isConnected ? "connected" : "disconnected"}:{isDisconnecting ? "pending" : "idle"}
      </div>
      <div data-testid="error">{error}</div>
      <button
        type="button"
        onClick={() => {
          void disconnect({ clearStorage: false }).catch((cause: unknown) => {
            setError(cause instanceof Error ? cause.message : String(cause));
          });
        }}
      >
        Disconnect
      </button>
    </>
  );
}

describe("EnboxProvider disconnect", () => {
  const session = {
    did         : "did:example:alice",
    delegateDid : "did:example:delegate",
  } as AuthSession;

  let authDisconnect: ReturnType<typeof vi.fn>;
  let enboxDisconnect: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.setItem(VAULT_PASSWORD_STORAGE_KEY, "password");
    delete window.enbox;
    authDisconnect = vi.fn();
    enboxDisconnect = vi.fn();
    vi.spyOn(AuthManager, "create").mockResolvedValue({
      disconnect     : authDisconnect,
      restoreSession : vi.fn().mockResolvedValue(session),
    } as unknown as AuthManager);
    vi.spyOn(Enbox, "fromSession").mockReturnValue({ disconnect: enboxDisconnect } as unknown as Enbox);
  });

  afterEach(cleanup);

  it("disconnects through AuthManager and publishes pending state immediately", async () => {
    let finishDisconnect!: () => void;
    authDisconnect.mockReturnValue(new Promise<void>((resolve) => {
      finishDisconnect = resolve;
    }));
    render(<EnboxProvider><DisconnectProbe /></EnboxProvider>);
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("connected:idle"));

    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("disconnected:pending"));
    expect(authDisconnect).toHaveBeenCalledWith({ clearStorage: false });
    expect(enboxDisconnect).not.toHaveBeenCalled();
    expect(window.enbox).toBeUndefined();

    await act(async () => { finishDisconnect(); });
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("disconnected:idle"));
  });

  it("keeps the session hidden and exposes disconnect failures", async () => {
    authDisconnect.mockRejectedValue(new Error("session markers could not be cleared"));
    render(<EnboxProvider><DisconnectProbe /></EnboxProvider>);
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("connected:idle"));

    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("disconnected:idle"));
    expect(screen.getByTestId("error")).toHaveTextContent("session markers could not be cleared");
    expect(enboxDisconnect).not.toHaveBeenCalled();
  });
});

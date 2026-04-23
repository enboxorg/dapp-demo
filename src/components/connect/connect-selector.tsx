import { useEffect, useRef, useState } from "react";
import { Loader2Icon, LockIcon, User2Icon, Wallet2Icon, XIcon } from "lucide-react";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Typography } from "../ui/typography";
import { useEnbox } from "@/enbox";
import ConnectQR from "./connect-qr";
import ConnectPin from "./connect-pin";
import { toastError } from "@/lib/utils";
import { ListsDefinition, ProfileDefinition, SocialGraphDefinition } from '@enbox/protocols';
import type { ConnectPermissionRequest } from '@enbox/auth';

type PermissionScope = ConnectPermissionRequest['permissionScopes'][number];

/** Minimum password length enforced by the demo UI (matches VAL-DEMO-002). */
export const MIN_PASSWORD_LENGTH = 12;

/**
 * Build a full {@link ConnectPermissionRequest} from a protocol definition,
 * requesting standard record-level permissions (read, write, delete, query,
 * subscribe) plus protocol query and message read (for sync).
 */
function permissionsFor(protocolDefinition: ConnectPermissionRequest['protocolDefinition']): ConnectPermissionRequest {
  const protocol = protocolDefinition.protocol;
  return {
    protocolDefinition,
    permissionScopes: [
      { protocol, interface: 'Protocols', method: 'Query' },
      { protocol, interface: 'Messages',  method: 'Read' },
      { protocol, interface: 'Records',   method: 'Read' },
      { protocol, interface: 'Records',   method: 'Write' },
      { protocol, interface: 'Records',   method: 'Delete' },
      { protocol, interface: 'Records',   method: 'Query' },
      { protocol, interface: 'Records',   method: 'Subscribe' },
    ] as PermissionScope[],
  };
}

interface ConnectSelectorProps {
  close: () => void;
}

type ConnectState =
  | 'init'
  | 'passwordEntry'    // first-launch (create DID) — collect a strong password
  | 'unlockEntry'      // existing vault — collect password to unlock
  | 'showQR'
  | 'showPin'
  | 'loading'
  | 'done';

const ConnectSelector: React.FC<ConnectSelectorProps> = ({ close }) => {
  const { connect, walletConnect, previouslyConnected } = useEnbox();

  const [state, setState] = useState<ConnectState>('loading');
  const [qrCode, setQrCode] = useState('');
  const [pin, setPin] = useState('');

  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (qrCode.length > 0) {
      setState('showQR');
    }
  }, [qrCode]);

  useEffect(() => {
    if (state === 'done') {
      setTimeout(close, 500);
    }
  }, [state, close]);

  useEffect(() => {
    if (connect !== undefined && walletConnect !== undefined) {
      setState('init');
    }
  }, [connect, walletConnect]);

  useEffect(() => {
    if (state === 'passwordEntry' || state === 'unlockEntry') {
      passwordInputRef.current?.focus();
    }
  }, [state]);

  const clearPassword = (): void => {
    setPassword('');
    setPasswordConfirm('');
    setPasswordError(undefined);
  };

  const handleCreateOrUnlock = async (): Promise<void> => {
    if (!connect) { return; }

    // Validate password length on BOTH paths so testers can't slip through
    // with a short password on an existing vault.
    if (password.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    // On the create path, also require confirmation.
    if (state === 'passwordEntry' && password !== passwordConfirm) {
      setPasswordError('Passwords do not match.');
      return;
    }

    // Guard against the INSECURE_DEFAULT_PASSWORD literal so we fail loudly
    // if a tester pastes the historical default (VAL-DEMO-002).
    if (password === 'insecure-static-phrase') {
      setPasswordError('That is the INSECURE_DEFAULT_PASSWORD from earlier releases — pick a real password.');
      return;
    }

    setState('loading');
    setPasswordError(undefined);

    try {
      await connect(password);
      // Connect succeeded — clear the password from memory.
      clearPassword();
      setState('done');
    } catch (error) {
      toastError('Connect failed', error);
      setPasswordError(error instanceof Error ? error.message : String(error));
      setState(previouslyConnected ? 'unlockEntry' : 'passwordEntry');
    }
  };

  const submitPin = (): void => {
    if (pin.length === 0) {
      return;
    }
    setState('loading');
    postMessage({ type: 'pinSubmitted', pin }, window.parent.origin);
  };

  const handleConnect = async (): Promise<void> => {
    if (!walletConnect) {
      throw new Error('Wallet connect not available');
    }
    setState('loading');

    try {
      console.log('Starting wallet connection...');
      const result = await walletConnect({
        connectServerUrl  : "https://enbox-dwn.fly.dev/connect",
        walletUri         : "enbox://connect",
        displayName       : "Enbox DApp Demo",
        permissionRequests: [
          permissionsFor(SocialGraphDefinition),
          permissionsFor(ProfileDefinition),
          permissionsFor(ListsDefinition),
        ],
        onWalletUriReady: (text: string) => {
          console.log('Wallet URI ready:', text);
          const url = new URL(text);
          url.protocol = 'web+dwn';
          setQrCode(url.toString());
          setState('showQR');
        },
        validatePin: async () => {
          setState('showPin');
          return new Promise<string>((resolve) => {
            const listener = (event: MessageEvent): void => {
              if (event.data?.type === 'pinSubmitted') {
                removeEventListener('message', listener);
                resolve(event.data.pin);
              }
            };
            addEventListener('message', listener);
          });
        },
      });
      console.log('Wallet connection result:', result);
    } catch (error) {
      console.error('Error in handleConnect:', error);
      toastError('Error connecting to wallet', error);
    } finally {
      setState('done');
    }
  };

  const renderPasswordFields = (mode: 'create' | 'unlock'): JSX.Element => (
    <div className="space-y-3">
      <div>
        <Label htmlFor="connect-password">
          {mode === 'create' ? 'Set a vault password (≥12 characters)' : 'Enter your vault password'}
        </Label>
        <Input
          ref={passwordInputRef}
          id="connect-password"
          name="connect-password"
          type="password"
          autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
          placeholder="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordError(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              void handleCreateOrUnlock();
            }
          }}
        />
      </div>
      {mode === 'create' && (
        <div>
          <Label htmlFor="connect-password-confirm">Confirm password</Label>
          <Input
            id="connect-password-confirm"
            name="connect-password-confirm"
            type="password"
            autoComplete="new-password"
            placeholder="confirm password"
            value={passwordConfirm}
            onChange={(e) => {
              setPasswordConfirm(e.target.value);
              setPasswordError(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                void handleCreateOrUnlock();
              }
            }}
          />
        </div>
      )}
      {passwordError && (
        <Typography variant="small" className="text-destructive" data-testid="connect-password-error">
          {passwordError}
        </Typography>
      )}
      <div className="flex flex-col space-y-2">
        <Button onClick={handleCreateOrUnlock} data-testid="connect-password-submit">
          <LockIcon className="mr-2 h-4 w-4" />
          {mode === 'create' ? 'Create identity' : 'Unlock'}
        </Button>
        <Button variant="outline" onClick={() => { clearPassword(); setState('init'); }}>
          Back
        </Button>
      </div>
    </div>
  );

  return (
    <div className="bg-secondary text-primary p-6 rounded-lg min-w-[320px] max-w-md">
      {state === 'loading' && (
        <div className="flex justify-center p-6">
          <Loader2Icon className="animate-spin h-12 w-12 text-primary" />
        </div>
      )}
      {state === 'init' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <Typography variant="h3">Connect</Typography>
          </div>
          <div className="flex flex-col space-y-4">
            <Button
              onClick={() => setState(previouslyConnected ? 'unlockEntry' : 'passwordEntry')}
              data-testid="connect-create-did"
            >
              {previouslyConnected ? 'Unlock this device' : 'Create a new identity'}
              <User2Icon className="ml-2 h-4 w-4" />
            </Button>
            <Button onClick={handleConnect}>
              Connect to a wallet
              <Wallet2Icon className="ml-2 h-4 w-4" />
            </Button>
            <Button variant="outline" onClick={close}>
              Cancel
              <XIcon className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
      {state === 'passwordEntry' && renderPasswordFields('create')}
      {state === 'unlockEntry' && renderPasswordFields('unlock')}
      {state === 'showQR' && <ConnectQR value={qrCode} close={close} />}
      {state === 'showPin' && (
        <ConnectPin
          value={pin}
          onChange={setPin}
          close={close}
          submit={submitPin}
        />
      )}
      {state === 'done' && <div>Done</div>}
    </div>
  );
};

export default ConnectSelector;

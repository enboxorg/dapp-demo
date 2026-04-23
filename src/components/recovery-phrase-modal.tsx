import { useState } from "react";
import { CheckIcon, EyeIcon, EyeOffIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Typography } from "@/components/ui/typography";
import { toastSuccess } from "@/lib/utils";

interface RecoveryPhraseModalProps {
  recoveryPhrase: string;
  onAcknowledge: () => void;
}

/**
 * Modal displayed after a successful first-launch connect so the tester
 * can capture their 12-word BIP-39 recovery phrase.
 *
 * The phrase is hidden by default (behind a click-to-reveal) and the
 * "I saved my phrase" acknowledgement gates progression — matches
 * VAL-DEMO-003 (recovery phrase surfaced during first connect).
 */
export const RecoveryPhraseModal: React.FC<RecoveryPhraseModalProps> = ({
  recoveryPhrase,
  onAcknowledge,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const words = recoveryPhrase.split(/\s+/).filter(Boolean);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(recoveryPhrase);
      toastSuccess('Recovery phrase copied', 'Save it somewhere safe now.');
    } catch {
      // Some browsers block clipboard in insecure contexts. Fail quietly.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      data-testid="recovery-phrase-modal"
    >
      <div className="bg-secondary text-primary p-6 rounded-lg w-full max-w-lg space-y-4">
        <Typography variant="h3">Save your recovery phrase</Typography>
        <Typography variant="p">
          This 12-word BIP-39 phrase is the ONLY way to recover your identity
          if you lose this device. Write it down offline — screenshots are not
          recommended.
        </Typography>
        <div className="relative rounded border border-border bg-muted p-4">
          <div
            className="grid grid-cols-3 gap-2 text-sm font-mono leading-6"
            data-testid="recovery-phrase-words"
            data-words-count={words.length}
          >
            {words.map((word, i) => (
              <div key={`${i}-${word}`} className="flex gap-2">
                <span className="text-muted-foreground w-6 text-right select-none">
                  {i + 1}.
                </span>
                <span>{revealed ? word : '•••••'}</span>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="absolute right-2 top-2"
            onClick={() => setRevealed(!revealed)}
            data-testid="recovery-phrase-reveal"
          >
            {revealed ? (
              <>
                <EyeOffIcon className="mr-1 h-4 w-4" /> Hide
              </>
            ) : (
              <>
                <EyeIcon className="mr-1 h-4 w-4" /> Reveal
              </>
            )}
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <input
            id="recovery-phrase-ack"
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            data-testid="recovery-phrase-ack"
          />
          <label htmlFor="recovery-phrase-ack" className="text-sm">
            I wrote this phrase down and stored it somewhere safe.
          </label>
        </div>
        <div className="flex justify-between gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={handleCopy}
            disabled={!revealed}
            data-testid="recovery-phrase-copy"
          >
            Copy to clipboard
          </Button>
          <Button
            onClick={onAcknowledge}
            disabled={!confirmed}
            data-testid="recovery-phrase-continue"
          >
            <CheckIcon className="mr-1 h-4 w-4" /> Continue
          </Button>
        </div>
      </div>
    </div>
  );
};

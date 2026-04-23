import { AlertTriangleIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

interface ErrorBannerProps {
  message: string;
  onDismiss?: () => void;
}

/**
 * Persistent top-of-app error banner used for connect / sync / registration
 * failures so they never become silent 401s (VAL-DEMO-013).
 */
export const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onDismiss }) => {
  return (
    <div
      className="flex items-start gap-2 rounded-md border border-destructive bg-destructive/10 p-3 mb-4"
      role="alert"
      data-testid="enbox-error-banner"
    >
      <AlertTriangleIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-destructive" />
      <div className="flex-1 text-sm" data-testid="enbox-error-banner-message">
        {message}
      </div>
      {onDismiss && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onDismiss}
          className="h-6 w-6 p-0"
          aria-label="Dismiss error"
          data-testid="enbox-error-banner-dismiss"
        >
          <XIcon className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
};

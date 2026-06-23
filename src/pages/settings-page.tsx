import { DappSettingsPanel } from "@/components/dapp-settings-panel";
import { ProfileSettings } from "@/components/profile-settings";
import { Typography } from "@/components/ui/typography";

/**
 * Settings page: manages the user's settings
 */
export const SettingsPage = () => {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <Typography variant="h1">Settings</Typography>
        <p className="mt-2 text-sm text-muted-foreground">
          Identity details and local preferences for Focus Boards.
        </p>
      </div>
      <ProfileSettings />
      <DappSettingsPanel />
    </div>
  );
};

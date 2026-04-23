import { ProfileSettings } from "@/components/profile-settings";
import { VersionPanel } from "@/components/version-panel";
import { Typography } from "@/components/ui/typography";
import { useEnbox } from "@/enbox";

/**
 * Settings page: profile editing + build info surface.
 *
 * The `VersionPanel` here satisfies the mission requirement to surface
 * the installed `@enbox/api` (and sibling) versions in a
 * settings/about panel.
 */
export const SettingsPage: React.FC = () => {
  const { did } = useEnbox();

  return (
    <div className="space-y-6 max-w-2xl" data-testid="settings-page">
      <Typography variant="h1">Settings</Typography>
      {did && (
        <div className="text-xs font-mono break-all rounded bg-muted p-2"
             data-testid="settings-connected-did">
          Connected DID: {did}
        </div>
      )}
      <ProfileSettings />
      <VersionPanel />
    </div>
  );
};

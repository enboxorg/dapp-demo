import { Typography } from "@/components/ui/typography";
import { DEFAULT_DWN_ENDPOINT, DEFAULT_SYNC_INTERVAL } from "@/enbox/EnboxProvider";
import { enboxVersions } from "@/enbox/versions";

/**
 * Visible version / endpoint disclosure panel.
 *
 * Renders the exact published `@enbox/*` package versions the demo
 * bundles against, the configured hosted DWN endpoint, and the sync
 * interval. This is the authoritative surface a tester hits to verify
 * they are running the research-preview build that was validated by
 * the mission.
 *
 * Test ids (for `agent-browser` assertions):
 * - `version-app`        — dapp-demo app version
 * - `version-enbox-api`  — running @enbox/api version
 * - `version-dwn-endpoint` — configured hosted DWN endpoint
 */
export const VersionPanel: React.FC = () => {
  const rows: Array<[string, string, string | undefined]> = [
    ['dapp-demo',       enboxVersions.app,                 'version-app'],
    ['@enbox/api',      enboxVersions['@enbox/api'],       'version-enbox-api'],
    ['@enbox/auth',     enboxVersions['@enbox/auth'],      'version-enbox-auth'],
    ['@enbox/agent',    enboxVersions['@enbox/agent'],     'version-enbox-agent'],
    ['@enbox/browser',  enboxVersions['@enbox/browser'],   'version-enbox-browser'],
    ['@enbox/common',   enboxVersions['@enbox/common'],    'version-enbox-common'],
    ['@enbox/protocols', enboxVersions['@enbox/protocols'], 'version-enbox-protocols'],
    ['@enbox/dwn-sdk-js', enboxVersions['@enbox/dwn-sdk-js'], 'version-enbox-dwn-sdk'],
  ];

  return (
    <div className="space-y-2 border rounded p-4" data-testid="version-panel">
      <Typography variant="h3">Build information</Typography>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="text-left font-semibold pr-4">Package</th>
            <th className="text-left font-semibold">Version</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, version, testid]) => (
            <tr key={name}>
              <td className="pr-4 font-mono">{name}</td>
              <td className="font-mono" {...(testid ? { 'data-testid': testid } : {})}>
                {version}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pt-2 text-sm">
        <div>
          <strong>Default hosted DWN:</strong>{' '}
          <span data-testid="version-dwn-endpoint" className="font-mono">
            {DEFAULT_DWN_ENDPOINT}
          </span>
        </div>
        <div>
          <strong>Sync interval:</strong>{' '}
          <span className="font-mono">{DEFAULT_SYNC_INTERVAL}</span>
        </div>
      </div>
    </div>
  );
};

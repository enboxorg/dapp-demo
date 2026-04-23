import { Typography } from "@/components/ui/typography";
import { VersionPanel } from "@/components/version-panel";

/**
 * About page — positioning + build/version disclosure.
 *
 * Split into:
 *   - overview (what the app is)
 *   - known limitations (references the #110 multi-party silent-failure
 *     disclosure from the README so testers can find it without opening
 *     the source tree)
 *   - version panel (authoritative @enbox/* versions)
 */
export const AboutPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-2xl">
      <Typography variant="h1">About the Enbox DApp Demo</Typography>
      <Typography variant="p">
        This is a decentralized web app (DWA) built on the Enbox SDK stack.
        It exercises the full research-preview surface: password-based
        local identity, provider-auth-v0 registration against the hosted
        Fly DWN, typed protocols, cross-protocol composition via{' '}
        <code>$ref</code>, and grant-based delegation.
      </Typography>

      <section className="space-y-2" data-testid="about-scenarios">
        <Typography variant="h2">What you can try</Typography>
        <ul className="list-disc ml-6 space-y-1 text-sm">
          <li>
            <strong>Home</strong> — classic todos backed by the
            <code> Lists </code> protocol with DWN sync.
          </li>
          <li>
            <strong>Notes + Tags</strong> — cross-protocol composition
            demo (<code>demo-notes</code> + <code>demo-tags</code> linked
            by <code>$ref</code>). Exercises the{' '}
            <a
              className="underline"
              href="https://github.com/enboxorg/enbox/issues/298"
              target="_blank"
              rel="noreferrer"
            >
              issue #298
            </a>{' '}
            prune cascade fix.
          </li>
          <li>
            <strong>Grants</strong> — generate a delegate identity, issue
            a <code>PermissionsGrant</code>, exercise a delegated write,
            revoke, and observe the revocation take effect.
          </li>
        </ul>
      </section>

      <section className="space-y-2" data-testid="about-limitations">
        <Typography variant="h2">Known limitations</Typography>
        <Typography variant="p">
          <strong>Multi-party encrypted contexts may silently fail.</strong>{' '}
          Context-key delivery to peers uses a fire-and-forget path that only
          logs a warning on failure, which means a peer may never be able
          to decrypt records in an encrypted context while the app appears
          successful. This demo does not rely on multi-recipient encrypted
          flows; see{' '}
          <a
            className="underline"
            href="https://github.com/enboxorg/enbox/issues/110"
            target="_blank"
            rel="noreferrer"
          >
            enbox/enbox#110
          </a>{' '}
          for status.
        </Typography>
      </section>

      <VersionPanel />
    </div>
  );
};

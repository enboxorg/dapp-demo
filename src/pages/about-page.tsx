import { Typography } from "@/components/ui/typography";

/**
 * About page, sections copied from the README file
 */
export const AboutPage = () => {
  return (
    <div className="space-y-4">
      <Typography variant="h1">Enbox Focus Boards</Typography>
      <Typography variant="p">
        A decentralized task board that uses Enbox for connection, profile reads,
        social graph reads, and DWN-backed sharing.
      </Typography>
      <Typography variant="h2">Why PWA?</Typography>
      <Typography variant="p">
        PWAs pair well with Enbox DWNs because the app can keep working locally
        while the user's records sync through their DWN.
      </Typography>
      <Typography variant="p">
        This app also demonstrates DRLs for profile images and typed protocols
        for task boards, shares, and imported shared board records.
      </Typography>
    </div>
  );
};

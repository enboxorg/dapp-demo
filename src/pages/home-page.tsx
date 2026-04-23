import workplaceImage from "../assets/workplace.svg";
import { Link } from "react-router-dom";

import { EnboxConnection } from "@/enbox/EnboxConnection";
import { useEnbox } from "@/enbox";
import { Typography } from "@/components/ui/typography";
import { TodoList } from "@/components/todo-list";

/**
 * Home page: landing page when not connected; shows primary CRUD demo
 * (todo list) + quick links to the cross-protocol + grants demos when
 * connected.
 *
 * Note: unlike prior versions, we do NOT auto-invoke `connect()` on load.
 * Connecting requires a user-supplied password — silently hitting
 * `auth.connect()` with no password would either use the insecure
 * default (removed by F3) or produce a confusing failure. The tester
 * must click Connect.
 */
export const HomePage: React.FC = () => {
  const { isConnected, protocolsInitialized } = useEnbox();

  return (
    <div className="w-full">
      {isConnected ? (
        protocolsInitialized ? (
          <div className="space-y-8">
            <TodoList />
            <div className="border rounded p-4 space-y-2" data-testid="home-scenarios">
              <Typography variant="h3">Scenarios to try</Typography>
              <ul className="list-disc ml-6 text-sm space-y-1">
                <li>
                  <Link to="/notes-tags" className="underline" data-testid="home-notes-tags-link">
                    Notes + Tags (cross-protocol)
                  </Link>
                </li>
                <li>
                  <Link to="/grants" className="underline" data-testid="home-grants-link">
                    Grants + delegated writes
                  </Link>
                </li>
                <li>
                  <Link to="/settings" className="underline">
                    Settings / profile / build info
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="text-center space-y-8" data-testid="home-protocols-setup">
            <Typography variant="p">Setting up protocols…</Typography>
          </div>
        )
      ) : (
        <div className="text-center space-y-8" data-testid="home-landing">
          <Typography variant="h1">Enbox DApp Demo</Typography>
          <div className="flex justify-center">
            <img src={workplaceImage} className="max-h-72 mx-auto" alt="Enbox DWA" />
          </div>
          <EnboxConnection />
          <Typography variant="p">
            Connect to register a tenant on the hosted Enbox DWN and try the
            cross-protocol and grants demos.
          </Typography>
        </div>
      )}
    </div>
  );
};

import workplaceImage from "../assets/workplace.svg";

import { EnboxConnection } from "@/enbox/EnboxConnection";
import { useEnbox } from "@/enbox";
import { Typography } from "@/components/ui/typography";
import { TodoList } from "@/components/todo-list";
import { useEffect } from "react";

/**
 * Home page: landing page with invitation to connect
 */
export const HomePage = () => {
  const { isConnected, previouslyConnected, connect, isConnecting, protocolsInitialized } = useEnbox();

  useEffect(() => {
    if (connect && !isConnecting && !isConnected && previouslyConnected === true) {
      connect().catch(() => {
        // Clear flag on connection failure to prevent infinite retry loop.
        localStorage.setItem('previouslyConnected', 'false');
      });
    }
  }, [ previouslyConnected, connect, isConnected, isConnecting ]);

  return (
    <div className="w-full">
      {isConnected ? (
        protocolsInitialized ? (
          <TodoList />
        ) : (
          <div className="text-center space-y-8">
            <Typography variant="p">Setting up protocols...</Typography>
          </div>
        )
      ) : (
        <div className="text-center space-y-8">
          <h1 className="text-4xl font-bold">DWA Starter</h1>
          <div className="flex justify-center">
            <img src={workplaceImage} className="max-h-72 mx-auto" alt="DWA" />
          </div>
          <EnboxConnection />
          <Typography variant="p">Connect your DWA to get started</Typography>
        </div>
      )}
    </div>
  );
};

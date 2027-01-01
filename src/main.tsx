import { prepareBrowser } from '@enbox/browser';
import { EnboxProvider } from '@enbox/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App.js';
import { getApplication } from './app/application.js';
import workerPath from './sw.ts?worker&url';
import './style.css';

const root = document.getElementById('root');
if (root) {
  void prepareBrowser(workerPath, {
    registrationOptions: { type: 'module', scope: import.meta.env.BASE_URL },
  }).then(() => {
    createRoot(root).render(
      <StrictMode>
        <EnboxProvider application={getApplication()}>
          <App />
        </EnboxProvider>
      </StrictMode>,
    );
  }).catch((cause: unknown) => {
    root.textContent = cause instanceof Error ? cause.message : 'Could not start the application.';
  });
}

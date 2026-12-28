import React from 'react';
import { createRoot } from 'react-dom/client';

import { DesktopShell } from './navigation/DesktopShell';
import './styles.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <DesktopShell />
    </React.StrictMode>,
  );
}

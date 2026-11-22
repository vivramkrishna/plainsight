// Inspect hidden content (§11.2).
import React from 'react';
import ForgeReconciler from '@forge/react';
import { Pad } from '../shared/components';
import { InspectPanel } from '../shared/inspect-panel';

function App() {
  return (
    <Pad>
      <InspectPanel />
    </Pad>
  );
}

ForgeReconciler.render(<App />);

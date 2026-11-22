// Admin console (§11.3): seven tabs. confluence:globalSettings is admin-only by product design.
import React from 'react';
import ForgeReconciler, { Heading, Stack, Tab, TabList, TabPanel, Tabs } from '@forge/react';
import { Pad } from '../shared/components';
import { OverviewTab } from './overview';
import { QueueTab } from './queue';
import { SpacesTab } from './spaces';
import { BenchmarkTab } from './benchmark';
import { AuditTab } from './audit';
import { SettingsTab } from './settings';
import { HelpTab } from './help';

const TABS: [string, () => React.JSX.Element][] = [
  ['Overview', OverviewTab], ['Queue', QueueTab], ['Spaces', SpacesTab], ['Benchmark', BenchmarkTab], ['Audit log', AuditTab], ['Settings', SettingsTab], ['Help', HelpTab],
];

function App() {
  return (
    <Pad>
      <Stack space="space.200">
        <Heading size="large">Plainsight</Heading>
        <Tabs id="plainsight-console">
          <TabList>
            {TABS.map(([name]) => <Tab key={name}>{name}</Tab>)}
          </TabList>
          {TABS.map(([name, C]) => (
            <TabPanel key={name}>
              <Pad>
                <C />
              </Pad>
            </TabPanel>
          ))}
        </Tabs>
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);

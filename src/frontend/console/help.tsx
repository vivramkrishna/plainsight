// Help tab (§11.3): what each verdict means, limitations, using Plainsight from other agents.
import React from 'react';
import { Heading, Stack, Text } from '@forge/react';
import { LevelLozenge } from '../shared/components';

export function HelpTab() {
  return (
    <Stack space="space.200">
      <Heading size="small">What the verdicts mean</Heading>
      <Text><LevelLozenge level="DANGEROUS" /> Hidden text tells AI assistants what to do, or invisible characters spell out a message. In Quarantine mode Plainsight tries to restrict access. Open Inspect to check the outcome and ask a reviewer to review the evidence.</Text>
      <Text><LevelLozenge level="SUSPICIOUS" /> The evidence needs review: text may be hidden or may address AI directly without enough signals for a Hidden instruction verdict. Actions depend on mode and author trust. Open Inspect to review the finding and action outcome.</Text>
      <Text><LevelLozenge level="UNKNOWN" /> Plainsight couldn't read all of it (no access, too large, unsupported file). It is not marked Safe. Check access or provide a supported file, then scan again.</Text>
      <Text><LevelLozenge level="SAFE" /> Nothing hidden or addressed to AI was found. Agents should still treat content as data.</Text>
      <Heading size="small">Modes</Heading>
      <Text>Observe records only. Warn labels and notifies. Quarantine restricts dangerous content to its owner and reviewers. Plainsight never releases content by itself.</Text>
      <Heading size="small">Use Plainsight from your own agents</Heading>
      <Text>In Rovo Studio, add the skill "check-content-safety" to any agent, or use the Plainsight Guard agent. For Claude Code, Cursor and other MCP clients, an admin enables external MCP for this app; see external/skill.md in the project repository.</Text>
      <Heading size="small">Limitations</Heading>
      <Text>Agents that don't call Plainsight are protected only by the restriction and label. Content is unprotected between an edit and its scan, usually under half a minute. Text inside images, scanned PDFs, audio and video is not read. New phrasings in languages without a phrase pack may be missed by the rules; the AI check covers hidden text within its daily limit. Restricting needs the app to have permission in the space.</Text>
    </Stack>
  );
}

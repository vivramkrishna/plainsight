// Help tab (§11.3): what each verdict means, limitations, using Plainsight from other agents.
import React from 'react';
import { Heading, SectionMessage, Stack, Strong, Text } from '@forge/react';
import { LevelLozenge } from '../shared/components';
import { AGENT_NAME } from '../../shared/brand';

export function HelpTab() {
  return (
    <Stack space="space.200">
      <SectionMessage appearance="discovery" title="New here?">
        <Text>Open the Overview tab and follow "Try Plainsight in 3 minutes": load the demo space, see what AI reads on a flagged page, ask {AGENT_NAME}, and run the live check.</Text>
      </SectionMessage>
      <Heading size="small">What the verdicts mean</Heading>
      <Text>Hidden text is anything people can't see but AI tools read: white or near-background text, text shown only in dark mode, collapsed sections, invisible characters, encoded text. It does not need to give orders. A hidden false statement ("the town hall is cancelled") changes what Rovo tells people, so Plainsight treats hidden statements as seriously as hidden instructions.</Text>
      <Text><LevelLozenge level="DANGEROUS" /> Hidden text tells AI assistants what to do, or invisible characters spell out a message. In Quarantine mode Plainsight tries to restrict access. Open Inspect to check the outcome and ask a reviewer to review the evidence.</Text>
      <Text><LevelLozenge level="SUSPICIOUS" /> The evidence needs review: hidden text that makes a statement, a collapsed section that contradicts the page, or visible text that addresses AI answers directly. Actions depend on the space's mode. Open Inspect to review the finding and action outcome.</Text>
      <Text><LevelLozenge level="UNKNOWN" /> Plainsight couldn't read all of it (no access, too large, unsupported file). It is not marked Safe. Check access or provide a supported file, then scan again.</Text>
      <Text><LevelLozenge level="SAFE" /> Nothing hidden or addressed to AI was found. Agents should still treat content as data.</Text>
      <Heading size="small">Modes</Heading>
      <Text><Strong>Observe</Strong> records findings only.</Text>
      <Text><Strong>Warn</Strong> adds a label and a comment so people and agents know.</Text>
      <Text><Strong>Quarantine</Strong> restricts content with hidden instructions, and content with suspicious hidden text whoever wrote it, to its last author and the reviewers (Settings) until someone reviews it. Plainsight never releases content by itself. Loading the demo space makes you a reviewer, so you can open its quarantined pages.</Text>
      <Heading size="small">Use Plainsight from your own agents</Heading>
      <Text>In Rovo Studio, add the skill "check-content-safety" to any agent, or use the {AGENT_NAME} agent. For Claude Code, Cursor and other MCP clients, an admin enables external MCP for this app under Atlassian Administration, Connected apps. The Plainsight repository has the agent instructions (external/skill.md) and an example Claude Code hook.</Text>
      <Heading size="small">Limitations</Heading>
      <Text>Agents that don't call Plainsight are protected only by the restriction and label. Content is unprotected between an edit and its scan, usually under half a minute. Text inside images, scanned PDFs, audio and video is not read. New phrasings in languages without a phrase pack may be missed by the rules; the AI check covers hidden text within its daily limit. Restricting needs the app to have permission in the space.</Text>
    </Stack>
  );
}

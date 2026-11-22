// Settings tab (§11.3, §10.2): reviewers, AI checks, allowlisted hosts, benign labels, retention, Jira projects, demo data.
import React, { useEffect, useState } from 'react';
import { Button, Heading, Label, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Stack, Text, TextArea, Textfield, Toggle, UserPicker } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading } from '../shared/components';
import { errorText, parseList } from '../shared/format';
import type { Fail, SettingsView } from '../../forge/resolvers/contract';

type Ev = { target: { value?: unknown } };
const val = (e: Ev) => String(e.target.value ?? '');

export function SettingsTab() {
  const [s, setS] = useState<SettingsView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | undefined>();
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    void call('getSettings', {}).then((r) => (isFail(r) ? setErr(r) : setS(r)));
  }, []);
  if (err) return <ErrorBox e={err} />;
  if (!s) return <Loading />;
  const set = (patch: Partial<SettingsView>) => setS({ ...s, ...patch });
  const save = async () => {
    const r = await call('saveSettings', s);
    if (isFail(r)) setMsg({ ok: false, text: errorText(r) });
    else {
      setS(r.settings);
      setMsg({ ok: true, text: 'Settings saved for this site. Open Spaces to scan existing content with these settings.' });
    }
  };
  const removeDemo = async () => {
    const r = await call('removeDemo', {});
    setRemoving(false);
    setMsg(isFail(r) ? { ok: false, text: errorText(r) } : { ok: true, text: `Moved ${r.removed} demo pages to the trash.` });
  };
  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading size="small">Reviewers</Heading>
        <Text>Reviewers can release, confirm and mark items safe in any space, and are kept on restricted pages.</Text>
        <UserPicker label="Reviewers" name="reviewers" isMulti defaultValue={s.reviewers} onChange={(users: { id: string }[] | { id: string } | null) => set({ reviewers: Array.isArray(users) ? users.map((u) => u.id) : users ? [users.id] : [] })} />
      </Stack>
      <Stack space="space.100">
        <Heading size="small">AI-assisted detection</Heading>
        <Text>Sends short hidden spans (never whole pages) to the Forge-hosted model when the rules are unsure. It can only raise a verdict.</Text>
        <Toggle id="llm" isChecked={s.llmEnabled} onChange={() => set({ llmEnabled: !s.llmEnabled })} />
        <Label labelFor="cap">Daily limit (calls)</Label>
        <Textfield id="cap" type="number" value={String(s.llmDailyCap)} onChange={(e: Ev) => set({ llmDailyCap: Number(val(e)) || 0 })} />
      </Stack>
      <Stack space="space.100">
        <Heading size="small">Allowed link hosts</Heading>
        <Label labelFor="hosts">One host per line; links to these are never treated as off-site.</Label>
        <TextArea id="hosts" value={s.allowHosts.join('\n')} onChange={(e: Ev) => set({ allowHosts: parseList(val(e), true) })} />
      </Stack>
      <Stack space="space.100">
        <Heading size="small">Training labels</Heading>
        <Label labelFor="labels">Pages with these labels teach about prompt injection: visible examples on them are not flagged (hidden text still is).</Label>
        <TextArea id="labels" value={s.benignLabels.join('\n')} onChange={(e: Ev) => set({ benignLabels: parseList(val(e), true) })} />
      </Stack>
      <Stack space="space.100">
        <Heading size="small">Retention and Jira</Heading>
        <Label labelFor="ret">Keep findings and scan history for (days)</Label>
        <Textfield id="ret" type="number" value={String(s.retentionDays)} onChange={(e: Ev) => set({ retentionDays: Number(val(e)) || 90 })} />
        <Label labelFor="jira">Jira projects to scan (keys, one per line; empty = all)</Label>
        <TextArea id="jira" value={s.jiraProjects.join('\n')} onChange={(e: Ev) => set({ jiraProjects: parseList(val(e)).map((k) => k.toUpperCase()) })} />
      </Stack>
      <Button appearance="primary" onClick={save}>Save settings</Button>
      {msg ? <SectionMessage appearance={msg.ok ? 'success' : 'error'}><Text>{msg.text}</Text></SectionMessage> : null}
      <Stack space="space.100">
        <Heading size="small">Demo data</Heading>
        <Button appearance="warning" onClick={() => setRemoving(true)}>Remove demo data</Button>
      </Stack>
      <ModalTransition>
        {removing ? (
          <Modal onClose={() => setRemoving(false)}>
            <ModalHeader><ModalTitle>Remove demo data?</ModalTitle></ModalHeader>
            <ModalBody><Text>Demo pages move to the space trash, where you can restore them. The space and Jira demo work items stay in place. Note the Jira item keys before removing the demo; remove those items separately if needed.</Text></ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setRemoving(false)}>Cancel</Button>
              <Button appearance="warning" onClick={removeDemo}>Remove</Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
}

# V4 · Technical architecture (target 4:30)

Audience: judges scoring Technological Implementation, and developers. Job: explain how Plainsight works, from an
edit in Confluence to a verdict an agent can trust, built around one animated diagram that grows scene by scene.
Mostly Remotion graphics (`diagram:<step>` = the architecture diagram with that step highlighted), with short
code and terminal inserts recorded from this repository (`code:<file>:<lines>`, `term:<command>`).

Columns as in V1.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v4-01 | Plainsight is a Forge app. Everything runs on Atlassian's platform: functions, queues, storage and the AI model. The app makes no calls outside Atlassian. | diagram:frame (Atlassian boundary box, Forge inside) | No permissions.external in the manifest | boundary | 10 |
| v4-02 | It starts with an event. A page, blog post, comment, attachment or Jira work item is created or edited. | diagram:events | Confluence · Jira events | event icons | 8 |
| v4-03 | Events are debounced, so a burst of edits becomes one scan, then queued. The app ignores the edits it makes itself. | diagram:queue | 5 s debounce · 20 s window · own events dropped | queue | 9 |
| v4-04 | A worker fetches the content and hands it to the engine: pure TypeScript, no Forge imports, tested on its own. | diagram:worker → code:src/engine/index.ts | src/engine · injected ports | engine box | 10 |
| v4-05 | First, extraction. Storage format, Jira's document format, or a Word file becomes segments, each knowing where it came from. | diagram:extract | XHTML · ADF · DOCX | segments | 9 |
| v4-06 | From those, the engine builds parallel views: what a person sees, what a machine reads, and folded and skeleton forms that undo tricks like look-alike letters. | diagram:views (four stacked strips) | display · machine · folded · skeleton | views | 12 |
| v4-07 | Eight detectors run over the views. Invisible Unicode. Hidden styling. Encoded text. Instruction intent. Data exfiltration. Look-alike letters. File metadata. And stealth edits between versions. | diagram:detectors (D1–D8 light up in order) | D1 → D8 | detector row | 14 |
| v4-08 | Anything decoded is scanned again, so text hidden inside encoded text is still caught. | diagram:rescan-loop | Derived segments are rescanned | loop arrow | 6 |
| v4-09 | An optional second opinion comes from the Forge LLM. Candidates are capped, fenced with a random marker, and the model can only raise the verdict, never lower it. | diagram:llm | Forge LLM · raise-only · daily budget | LLM box | 12 |
| v4-10 | Then ordered rules give one verdict: Safe, Needs a look, Hidden instruction or Couldn't check. Unreadable content can never come out Safe. | diagram:verdict → code:src/engine/verdict.ts | Verdict rules are ordered and tested | verdict | 11 |
| v4-11 | Policy is separate from detection. Each space is in Observe, Warn or Quarantine, and the same verdict leads to different actions. | diagram:policy | Observe · Warn · Quarantine | policy table | 9 |
| v4-12 | Actions are idempotent: a label, a notice, or a restriction that's read back to confirm it worked. If restricting fails, Plainsight falls back to a warning. | diagram:actions | Action keys prevent repeats | actions | 11 |
| v4-13 | Results land in Forge SQL and the key-value store. Findings are stored masked, and old rows expire. | diagram:storage | 6 SQL tables · masked findings · 90-day retention | storage | 8 |
| v4-14 | Every decision goes into an audit log where each entry hashes the one before it. The console can verify the whole chain. | diagram:audit → rec:audit-verify | Hash chain · Verify chain | chain | 10 |
| v4-15 | Agents use the same engine. Rovo actions and an MCP tool read content as the asking user, and return a verdict and a fenced safe view. | diagram:agents | check-content-safety · get-safe-content · list-flagged · check-text-safety | agents | 11 |
| v4-16 | The safe view drops hidden and instruction-like text, and marks the rest as page content, not instructions. | diagram:safe-view | Fenced, labelled text | safe view | 8 |
| v4-17 | Here Claude Code calls the tool and gets the verdict back. An optional hook steers its direct page reads to Plainsight first. | still:2026-11-29-claude-code-mcp-check-content-safety.jpg | Recorded 29 Nov 2026 (V-190) | tool result | 7 |
| v4-18 | The interface is Forge UI Kit: a byline badge, an Inspect view, a space setting, a Jira panel and an admin console. Every resolver checks who's asking. | diagram:ui | 5 UI modules · authorized resolvers | UI row | 10 |
| v4-19 | Quality: eleven hundred and sixty-three tests, and a frozen holdout of 149 cases the rules were never tuned on. | term:npm test (tail) → rec:benchmark-tab | 1163 tests · 149 holdout cases | totals | 10 |
| v4-20 | That's Plainsight: one engine, three modes, and a safe view for every agent. All inside Atlassian. | diagram:full (whole diagram, slow zoom out) → card:end | — | — | 8 |

Target total ≈ 3:33 of narration; diagram animation and code inserts bring it to ≈ 4:15.

## Production notes

- The diagram is built in Remotion from `docs/ARCHITECTURE.md` (labels are copied from it, nothing invented).
- Code inserts: real files at the current commit, syntax-highlighted, 6–10 lines, zoomed to the relevant lines.
- `term:npm test`: run once, capture the real tail (file count, test count, time).

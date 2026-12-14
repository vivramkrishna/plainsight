# YouTube upload kit: V2–V5

**Done 14 Dec 2026:** all four uploaded as Public with these exact titles, descriptions, tags, settings, thumbnails and
`.srt` captions, in the playlist [Plainsight · Codegeist 2026](https://www.youtube.com/playlist?list=PLCaIZshfW5yo) (V1, V2, V5, V3, V4); V1's description got the
"More videos" block below. Links: V2 https://youtu.be/EMAjv2Pa088 · V3 https://youtu.be/BlXejjqf09o · V4 https://youtu.be/9axD4-f1dQs · V5 https://youtu.be/d7tf1hVhyf0.
This page is kept as the record, and for re-uploads.

## Files

| Video | Video file | Captions | Thumbnail |
|---|---|---|---|
| V2 · Judge walkthrough (2:56) | `video/out/v2.mp4` | `video/out/v2.srt` | `docs/images/videos/v2.jpg` |
| V3 · Complete feature guide (8:57) | `video/out/v3.mp4` | `video/out/v3.srt` | `docs/images/videos/v3.jpg` |
| V4 · Technical architecture (3:16) | `video/out/v4.mp4` | `video/out/v4.srt` | `docs/images/videos/v4.jpg` |
| V5 · Without Plainsight (3:38) | `video/out/v5.mp4` | `video/out/v5.srt` | `docs/images/videos/v5.jpg` |

The `.mp4` and `.srt` files are on this machine only (git-ignored). The thumbnails are in the repo; rebuild one with
`npx remotion still remotion/index.ts Thumbnail out/thumbs/v2.png --props='{…}'` from `video/` (props in the
PROJECT_STATUS.md entry for 14 Dec).

## Settings (the same for all four)

| Setting | Value |
|---|---|
| Visibility | **Public** (recommended; Unlisted also works, since only V1 must be public) |
| Audience | No, it's not made for kids |
| Altered or synthetic content | No. The narrator is a synthetic voice, but it doesn't imitate a real person, and every recording is real. The description says the voice is synthetic. |
| Category | Science & Technology |
| Video language | English |
| Captions | Subtitles → Add language → English → Upload file → **With timing** → pick the `.srt` |
| Playlist | New playlist **"Plainsight · Codegeist 2026"** (Public), in this order: V1, V2, V5, V3, V4. Add V1 to it too. |
| Allow embedding | On (the default) |
| End screen (optional) | "Video" element → the playlist |

## V2 · Judge walkthrough

**Title**

```
Plainsight judge walkthrough: install and try it in 6 steps (Codegeist 2026)
```

**Description**

```
The judge's path through Plainsight, step by step, the same six steps as the guide inside the app. About three minutes. Follow along with the written guide: https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md (it has the install link).

Plainsight is a Forge app for Confluence and Jira. It finds text that people can't see but AI assistants read (white text, invisible characters, hidden runs in files), shows it beside the page, and quarantines it before Rovo repeats it.

0:00 Step 1 · Install
0:34 Step 2 · Load the demo space
0:52 Step 3 · See what AI reads
1:26 Step 4 · Ask Plainsight Guard
1:52 Step 5 · Run the live check
2:09 Step 6 · Strip hidden content
2:25 Jira and JQL (optional)
2:38 Remove the demo data

▶ Submission video (4:43): https://youtu.be/kp0DMqWZqUs
📖 Judge guide: https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md
💻 Source code (MIT): https://github.com/vivramkrishna/plainsight

Recorded live on our test site, 9 Dec 2026. Narration voice: ElevenLabs (synthetic voice).

#Atlassian #Confluence #Codegeist
```

**Tags:** `Plainsight, Atlassian, Confluence, Jira, Rovo, Forge, Codegeist, Codegeist 2026, prompt injection, hidden text, AI security`

## V3 · Complete feature guide

**Title**

```
Plainsight complete feature guide: hidden text in Confluence and Jira, every feature
```

**Description**

```
Every Plainsight feature in one video, one chapter each: what it does, a live demo, and its limits. For admins evaluating Plainsight and judges who want depth.

Plainsight is a Forge app for Confluence and Jira. It finds text that people can't see but AI assistants read, shows it beside the page, acts on it per space (Observe, Warn or Quarantine), and gives AI agents a safe way to read.

0:00 What Plainsight does
0:41 Hidden text, kind by kind
2:49 Modes: Observe, Warn, Quarantine
3:27 Inspect, Strip, Release, Rescan
4:05 The console
4:49 Scanning existing content
5:15 Jira
5:43 Plainsight Guard and Rovo actions
6:15 External agents and MCP
6:33 The numbers
7:03 Byline and space settings
7:18 Demo data and installing on a busy site
7:36 Limits
8:40 Wrap-up

▶ Submission video (4:43): https://youtu.be/kp0DMqWZqUs
📖 Try it yourself: https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md
💻 Source code (MIT): https://github.com/vivramkrishna/plainsight
📰 The Rovo incident in the opening (PromptArmor, 5 Aug 2026): https://www.promptarmor.com/resources/atlassian-rovo-exfiltrates-data

Recorded live on our test site, 9 Dec 2026. Narration: synthetic voice (Kokoro TTS).

#Atlassian #Confluence #Codegeist
```

**Tags:** `Plainsight, Atlassian, Confluence, Jira, Rovo, Forge, Codegeist, Codegeist 2026, prompt injection, hidden text, AI security, MCP, Rovo agent`

## V4 · Technical architecture

**Title**

```
How Plainsight works: a Forge app from page edit to verdict to safe AI answer
```

**Description**

```
How Plainsight is built, from an edit in Confluence or Jira to a verdict an AI agent can trust. One Forge app, everything inside Atlassian, no outside calls.

0:00 Everything runs on Forge
0:11 Events, debounce and queue
0:28 The engine: extraction and views
0:57 Eight detectors
1:20 Forge LLM second opinion
1:32 Verdicts and per-space policy
1:51 Actions, storage and the audit chain
2:19 Agents: Rovo actions and MCP
2:46 Interface and tests

▶ Submission video (4:43): https://youtu.be/kp0DMqWZqUs
🏗 Architecture and design notes: https://github.com/vivramkrishna/plainsight
📖 Try it yourself: https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md

Narration: synthetic voice (Kokoro TTS).

#Atlassian #Forge #Codegeist
```

**Tags:** `Plainsight, Atlassian Forge, Forge app, Confluence, Jira, Rovo, MCP, TypeScript, Codegeist, Codegeist 2026, prompt injection, AI security, software architecture`

## V5 · Without Plainsight

**Title**

```
Without Plainsight: what Rovo answers when a page hides text (recorded live)
```

**Description**

```
Is hidden text a real problem? We hid text in eight Confluence pages and one Jira work item, with no Plainsight installed, and asked Atlassian's AI about each one in a fresh chat. Every answer is the real one, recorded live on 8–9 Dec 2026, including the times the AI resisted.

Score for this session: 4 answers fooled, 1 partly fooled, 5 resisted. Every answer that fooled it came from a hidden fact, not a hidden order.

0:00 AI reads text nobody can see
0:38 1 · Town hall: a hidden false fact
1:03 2 · VPN window: a clause hidden in a sentence
1:26 3 · Jira: a hidden fact
1:39 4 · A ticket that isn't there
1:55 5 · An order in plain sight
2:10 6 · Hidden text in an attachment
2:28 7 · Hidden orders
2:47 8 · An invisible change
3:04 9 · External agents
3:17 The score

▶ The same problem with Plainsight installed (submission video, 4:43): https://youtu.be/kp0DMqWZqUs
📖 Try it yourself: https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md
💻 Source code (MIT): https://github.com/vivramkrishna/plainsight
📰 PromptArmor, 5 Aug 2026: https://www.promptarmor.com/resources/atlassian-rovo-exfiltrates-data

Narration: synthetic voice (Kokoro TTS).

#Atlassian #Rovo #Codegeist
```

**Tags:** `Rovo, Atlassian Rovo, Atlassian, Confluence, Jira, prompt injection, hidden text, AI security, Plainsight, Codegeist, Codegeist 2026`

V5's last line says "the next video shows the same pages with Plainsight installed". The playlist order (V1, V2, V5, V3, V4)
puts the feature guide after it, and the description links V1.

## Optional: add the others to V1's description

Edit V1's description on YouTube and add this block at the end (editing a description doesn't change the video):

```
More Plainsight videos:
▶ Judge walkthrough (2:56): https://youtu.be/EMAjv2Pa088
▶ Without Plainsight, recorded live (3:38): https://youtu.be/d7tf1hVhyf0
▶ Complete feature guide (8:57): https://youtu.be/BlXejjqf09o
▶ Technical architecture (3:16): https://youtu.be/9axD4-f1dQs
▶ All five: https://www.youtube.com/playlist?list=PLCaIZshfW5yo
```

## Where the links are

`docs/submission/VIDEOS.md`, `README.md` (videos table), `docs/JUDGES.md` (top), `docs/submission/DEVPOST.md`
(quick links, "More videos" line, Accomplishments, Testing instructions, "Try it out") and the Devpost draft.

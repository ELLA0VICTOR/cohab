<div align="center">

<img src="public/cohab.svg" width="96" height="96" alt="Cohab" />

# Cohab

<p>
  <img alt="Node.js 22+" src="https://img.shields.io/badge/NODE.JS-22%2B-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white&labelColor=24292f" />
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TYPESCRIPT-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white&labelColor=24292f" />
  <img alt="React 19" src="https://img.shields.io/badge/REACT-19-61DAFB?style=for-the-badge&logo=react&logoColor=61DAFB&labelColor=24292f" />
  <img alt="Vite 8" src="https://img.shields.io/badge/VITE-8-646CFF?style=for-the-badge&logo=vite&logoColor=white&labelColor=24292f" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/TAILWIND_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4&labelColor=24292f" />
</p>
<p>
  <img alt="OpenRouter" src="https://img.shields.io/badge/OPENROUTER-FREE_MODELS-94A3B8?style=for-the-badge&logo=openrouter&logoColor=white&labelColor=24292f" />
  <img alt="Anthropic" src="https://img.shields.io/badge/ANTHROPIC-MESSAGES_API-D97757?style=for-the-badge&logo=claude&logoColor=D97757&labelColor=24292f" />
  <img alt="OpenAI-compatible" src="https://img.shields.io/badge/OPENAI--COMPATIBLE-ANY_PROVIDER-F7F7F8?style=for-the-badge&labelColor=24292f" />
  <img alt="NVIDIA Nemotron" src="https://img.shields.io/badge/NVIDIA-NEMOTRON-76B900?style=for-the-badge&logo=nvidia&logoColor=76B900&labelColor=24292f" />
  <img alt="Local CLIs" src="https://img.shields.io/badge/CODEX_%C2%B7_CLAUDE_%C2%B7_GROK-CLI_RELAY-8A8A93?style=for-the-badge&labelColor=24292f" />
  <img alt="Python 3" src="https://img.shields.io/badge/PYTHON-3-3776AB?style=for-the-badge&logo=python&logoColor=white&labelColor=24292f" />
  <img alt="No key needed" src="https://img.shields.io/badge/TRY_IT-NO_KEY_NEEDED-F7F7F8?style=for-the-badge&labelColor=24292f" />
</p>

**AI models that must agree before you act.**

A panel of models from different providers researches your question alone, cross-examines each other and votes in secret.<br />
A decision is recorded only when the votes pass your rule with no blocker. When they split, you see why, and you make the call.

**[Live app](https://trycohab.vercel.app)** · [Try it](#try-it) · [How it works](#how-it-works) · [Workflow canvas](#the-workflow-canvas) · [Architecture](#architecture) · [Agreement rule](#the-agreement-rule) · [Models](#models) · [Run it](#run-it)

<img src="docs/assets/workflow.png" alt="Cohab workflow canvas after a unanimous decision" width="100%" />

</div>

---

## Contents

- [What Cohab is](#what-cohab-is)
- [Try it](#try-it)
- [How it works](#how-it-works)
- [The workflow canvas](#the-workflow-canvas)
- [Architecture](#architecture)
- [The agreement rule](#the-agreement-rule)
- [Failures and resume](#failures-and-resume)
- [Models](#models)
- [Run it](#run-it)
- [Repository structure](#repository-structure)
- [Built before and during AI OpenBuild](#built-before-and-during-ai-openbuild)
- [Design decisions and limits](#design-decisions-and-limits)
- [Testing](#testing)
- [Privacy and security](#privacy-and-security)

---

## What Cohab is

Built for **AI OpenBuild** on Devpost.

Ask one model "what should I build?" and you get one confident answer with nothing to check it against. Ask three and you get three answers to judge yourself. Cohab turns that into a process with a rule:

| Problem with one model | What Cohab does |
| --- | --- |
| One confident answer, no second opinion | Several models from different vendors research **blind**, so they don't copy each other |
| Weak claims go unchallenged | Each model must **cross-examine** every peer's pitch and name a claim it doubts |
| A persuasive summary can fake consensus | Votes are **secret JSON ballots**, and plain code decides whether they agree |
| Disagreement gets averaged away | A split is shown as a split: the claim they disagree on, the cheapest check, and **your call** |

It started as a tool for one recurring, high-stakes choice: which project to build for a hackathon. The brief is a question plus pasted context, so it works for any decision you can give it material for.

| Who | What they get |
| --- | --- |
| Builders and teams | A decision they can trust because it survived disagreement, with every reply on record |
| Anyone comparing models | Models from different vendors side by side, on one question, under one set of rules |
| Developers | A small engine with no framework (`src/engine/`, about 700 lines) that runs any OpenAI-compatible or Anthropic model |

---

## Try it

**Fastest path, no keys:** open **[trycohab.vercel.app](https://trycohab.vercel.app)**. It starts on a recorded session of real replies from Codex, Claude and Grok, played back like a video. Nothing to install.

1. **Watch.** The recording plays by itself. Use the speed button or the timeline, or skip to the end.
2. **Inspect.** Click any node on the canvas to read exactly what that model said. *Show prompts* in the transcript shows what each model was asked.
3. **Read the decision.** The *Decision* tab has the votes, every candidate and the full decision record. *Sources* lists every claim, marked as checked or inference.
4. **Build your own.** Press **Build your own panel**:
   - click the **Brief** node and paste the question and material (event rules, criteria, anything);
   - click each model node and choose a provider, a model ID and your key;
   - press **Run panel**.

**Run it live, still with no key:** the default panel (Nemotron, Mistral Large and Kimi) runs on Cohab's own free NVIDIA key. Press **Run panel** and watch them work. NVIDIA's free tier is slow, so a full live run takes roughly 10 to 15 minutes; if a model is busy, press *Resume* and finished replies are kept. With your own key (OpenRouter, OpenAI, Anthropic and others) it runs at that provider's speed.

---

## How it works

```mermaid
flowchart LR
    Q([Your question<br/>+ pasted context]):::input --> B[Brief<br/>chair writes criteria,<br/>weights, unknowns]:::chair
    B -->|conflicts found| R0{{You settle them<br/>or stop}}:::you
    B --> RS[Research<br/>every model, in parallel,<br/>blind to the others]:::model
    R0 --> RS
    RS --> X[Cross-examine<br/>steelman one pitch,<br/>challenge each peer]:::model
    X --> P{{Review pause<br/>optional steering}}:::you
    P --> V[Secret ballot<br/>choice, backup, scores,<br/>optional blocker]:::model
    V --> RULE{Agreement rule<br/>plain code}:::rule
    RULE -->|passes| D[(Decision record<br/>written by the chair)]:::done
    RULE -->|split, re-vote on| V2[Second ballot<br/>after seeing the split]:::model
    V2 --> RULE2{Rule again}:::rule
    RULE2 -->|passes| D
    RULE2 -->|still split| S[Split summary<br/>decisive disagreement,<br/>cheapest check]:::chair
    RULE -->|split, re-vote off| S
    S --> YOU{{Your call}}:::you --> D

    classDef input fill:#16191d,stroke:#a3a9b2,color:#e6e8eb
    classDef chair fill:#111316,stroke:#d97757,color:#e6e8eb
    classDef model fill:#111316,stroke:#8ab4f8,color:#e6e8eb
    classDef you fill:#111316,stroke:#efb85a,color:#e6e8eb
    classDef rule fill:#16191d,stroke:#e6e8eb,color:#e6e8eb
    classDef done fill:#16191d,stroke:#737a85,color:#e6e8eb
```

| Stage | Who | What happens |
| --- | --- | --- |
| Brief | Chair | Turns the question and context into a brief: criteria, weights, hard requirements, deadlines, unknowns. Conflicts it can't settle pause the run for you. |
| Research | Every model, in parallel, blind | Each researches through its own lens and pitches one or two candidates, each with evidence, the closest alternative, a smallest version, a first test and a 30-second demo opener. |
| Cross-examine | Every model | Reads every pitch, steelmans one, challenges a claim from each peer, and ends with `LEANING:` and `CHECK:` lines. One or two rounds. |
| Review pause | You | Optional. Your steering ("rule out anything that needs patron data") goes into every later prompt. |
| Ballot | Every model, in secret | JSON: choice, backup, reason, rubric scores, an optional blocker. On a split everyone sees the ballots and votes once more, changing only for evidence. |
| Decision | Chair, or you | Agreement produces a decision record. A split produces a summary of the disagreement, and you choose. |

<img src="docs/assets/debate.png" alt="Replay mid-session: ballots arriving on the canvas, transcript on the right" width="100%" />

---

## The workflow canvas

The panel is a workflow you build node by node, in the style of n8n. Click a node to configure it in the side panel.

| Node | What you set |
| --- | --- |
| **Brief** | Title, question, context (rules, criteria, prizes), constraints |
| **Model**, one per panelist | Provider, model ID, key, base URL for custom servers, research lens (with presets), colour, chair. *Test connection* checks it before a run |
| **+ Add a model** | Adds a panelist from any provider |
| **Cross-exam** | One or two debate rounds |
| **Ballot** | Re-vote on a split, on or off |
| **Decision** | Agreement rule (unanimous or majority), chair, pitches per model, the review pause |

During a run the same canvas is the live view. Wires light up in each model's colour as replies arrive, every node shows its state (waiting, running, done, failed), and clicking a node opens what that model received and said. The canvas pans and zooms, with a fit-to-view button.

<img src="docs/assets/builder.png" alt="Building a panel: the brief inspector open on the right" width="100%" />

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser[Browser: the whole app]
      direction TB
      UI[Interface<br/>canvas, transcript,<br/>inspector, decision views]
      ST[store.ts<br/>drafts, sessions, keys]
      subgraph Engine[src/engine]
        direction TB
        RUN[run.ts<br/>PanelRun: stages,<br/>checkpoints, verdict]
        PR[prompts.ts<br/>prompts and JSON decoders]
        PV[providers.ts<br/>streaming connectors]
      end
    end
    subgraph APIs[Model providers, called directly]
      direction TB
      OR[OpenRouter]
      OA[OpenAI, Gemini, xAI,<br/>Groq, Mistral, DeepSeek,<br/>NVIDIA, any compatible URL]
      AN[Anthropic Messages API]
      OL[Ollama or LM Studio<br/>on your machine]
    end
    subgraph Local[Only under npm run dev]
      direction TB
      RL[server/cohab.ts<br/>Vite plugin relay]
      PY[hackathon-relay/complete.py]
      CL[Codex, Claude Code,<br/>Grok CLIs]
    end
    UI --> RUN
    UI --> ST
    RUN --> PR
    RUN --> PV
    PV -->|SSE stream| OR
    PV -->|SSE stream| OA
    PV -->|SSE stream| AN
    PV --> OL
    PV -->|NDJSON stream| RL
    RL --> PY --> CL
```

One reply, end to end:

```mermaid
sequenceDiagram
    autonumber
    participant UI as Canvas and transcript
    participant Run as PanelRun
    participant P as providers.ts
    participant M as Model API
    Run->>Run: already answered under this key? reuse it
    Run->>UI: event "request" (the exact prompt)
    Run->>P: complete(member, prompt)
    P->>M: POST, stream: true
    M-->>P: tokens
    P-->>UI: live text on the node and in the transcript
    P-->>Run: full reply
    Run->>Run: decode JSON (one repair request if malformed)
    Run->>UI: event "response" with a stable key
```

The hosted build is static files plus one small function for the no-key demo panel. With your own key, the browser calls the provider directly.

---

## The agreement rule

The models argue; code counts. From [`src/engine/run.ts`](src/engine/run.ts):

```ts
private verdict(ballots: Record<string, Ballot>) {
  const list = Object.values(ballots)
  const tally = new Map<string, Ballot[]>()
  for (const ballot of list) tally.set(ballot.choice, [...(tally.get(ballot.choice) ?? []), ballot])
  const [top, backers] = [...tally.entries()].sort((a, b) => b[1].length - a[1].length)[0]
  if (backers.some((ballot) => ballot.blocker)) return null
  if (this.panel.rule === 'unanimous') return backers.length === list.length ? top : null
  return backers.length * 2 > list.length ? top : null
}
```

| Rule | Passes when | A blocker on a winning ballot |
| --- | --- | --- |
| Unanimous | Every ballot names the same candidate | Makes it a split |
| Majority | More than half name the same candidate | Makes it a split |

Ballots must name an exact candidate ID (`codex-1`, `claude-2`…), so a vote can't drift into a new idea. Every research claim is labelled **checked** (with a URL), **assumption**, **inference** or **unknown**, and the *Sources* tab lists them all.

<img src="docs/assets/decision.png" alt="Decision tab: votes, candidates and the decision record" width="100%" />

---

## Failures and resume

```mermaid
stateDiagram-v2
    [*] --> running
    running --> paused: review pause or Pause
    paused --> running: Continue, with optional steering
    running --> blocked: a model failed
    blocked --> running: fix the model, Resume
    running --> stopped: Stop
    stopped --> running: Resume
    running --> agreed: rule passes
    running --> split: rule fails
    split --> decided: your call
    agreed --> [*]
    decided --> [*]
```

Every reply is stored as an event with a stable key (`research:codex`, `ballot:1:grok`…). When a model fails (a bad key, a rate limit, a malformed reply), the session stops with every finished reply saved. Change that model's provider, ID or key in the inspector and press *Resume*: finished replies are reused and only the unfinished calls run again.

---

## Models

| Provider | How | Notes |
| --- | --- | --- |
| Cohab demo | Server function (`api/demo`) to NVIDIA | **Default.** No key needed; three models, shared and rate-limited |
| OpenRouter | OpenAI-compatible, streamed | One free key covers every model; IDs ending in `:free` cost nothing but are rate-limited |
| OpenAI, Google Gemini, xAI Grok, Groq, Mistral, DeepSeek | OpenAI-compatible, streamed | Called from the browser with your key |
| NVIDIA NIM | OpenAI-compatible, streamed | `nvapi-` keys from build.nvidia.com. NVIDIA may refuse browser calls; then use Nemotron through OpenRouter |
| Anthropic | Messages API, streamed | Uses Anthropic's browser-access header |
| Ollama, LM Studio, vLLM, any OpenAI-compatible URL | Custom base URL | Local servers must allow this page's origin (CORS) |
| Codex, Claude Code and Grok CLIs | Local relay, `npm run dev` only | Uses your saved CLI sign-ins and can search the web |

The default panel runs with no key, on Cohab's demo key for three NVIDIA-hosted models from three vendors (provider *Cohab demo*). The key stays on the server, and the server function accepts only these models:

| Role | Model |
| --- | --- |
| Chair | `nvidia/nemotron-3-ultra-550b-a55b` (NVIDIA) |
| Panelist | `mistralai/mistral-large-4-1t-a52b` (Mistral) |
| Panelist | `moonshotai/kimi-k3.1-pro` (Moonshot) |

Model IDs are free text because providers rename models often.

---

## Run it

Requires Node.js 22 or later. Python 3 is needed only for the local CLI relay.

```bash
git clone https://github.com/ELLA0VICTOR/cohab.git
cd cohab
npm install
npm run dev                      # http://127.0.0.1:5173
```

On Windows PowerShell, use `npm.cmd`.

| Command | What it does |
| --- | --- |
| `npm run dev` | The app, plus the local relay for signed-in Codex, Claude and Grok CLIs |
| `npm run build` | Type-check, then a static site in `dist/` for any static host |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Oxlint |
| `python scripts/make-replay.py <run-dir> public/replays/<name>.json --title "…"` | Turn a recorded session into a public replay |

| Variable | Purpose |
| --- | --- |
| `HACKATHON_CODEX_BIN`, `HACKATHON_CLAUDE_BIN`, `HACKATHON_GROK_BIN` | Override where the relay finds each CLI |
| `COHAB_PYTHON` | Override the Python the relay uses |

A replay contains every prompt and reply verbatim; read it before publishing.

---

## Repository structure

```
cohab/
├── src/
│   ├── engine/                 Panel engine, no UI
│   │   ├── run.ts              PanelRun: stages, parallel calls, checkpoints, resume, verdict
│   │   ├── prompts.ts          Every prompt, plus JSON decoders
│   │   ├── providers.ts        Provider presets and streaming connectors
│   │   └── types.ts            Panelists, panel, events, ballots, snapshots
│   ├── ui/
│   │   ├── Canvas.tsx          The workflow canvas: nodes, wires, pan and zoom
│   │   ├── Inspector.tsx       Side panel for the selected node: configure, read, fix
│   │   ├── Feed.tsx            The transcript thread
│   │   ├── Views.tsx           Decision and Sources documents
│   │   └── Marks.tsx           Official model logos and Cohab's own icons
│   ├── App.tsx                 Shell: top bar, tabs, replay player, run controls
│   ├── store.ts                Default panel, drafts, saved sessions, keys
│   ├── App.css, index.css      Styles and design tokens
│   └── main.tsx
├── server/cohab.ts             Vite plugin: the local relay (/api/health, /api/complete)
├── hackathon-relay/
│   ├── complete.py             One-shot bridge from the relay to a CLI
│   └── relay.py                CLI launcher, from Cohab v1
├── scripts/make-replay.py      Recorded session to public replay
├── public/
│   ├── replays/                The recorded demo session
│   └── cohab.svg
├── docs/assets/                README screenshots
└── SUBMISSION.md               Devpost submission text
```

---

## Built before and during AI OpenBuild

| Existed before the event | Built during AI OpenBuild |
| --- | --- |
| Cohab v1: a local dashboard that ran three fixed CLIs (Codex, Claude, Grok) through a Python orchestrator | A new engine that runs in the browser, so the panel needs no server (`src/engine/`) |
| The CLI launcher (`hackathon-relay/relay.py`) | Streaming connectors for any OpenAI-compatible API, Anthropic and NVIDIA |
| The recorded demo session (8 Dec 2026) | The buildable workflow canvas and inspector: add, remove and configure models, chair, lens, rule, rounds, re-vote |
| | Majority or unanimous rules, re-vote on a split, debate rounds, blockers |
| | The replay player, JSON import and export, Markdown transcript export |
| | Fixing a failed model and resuming only what's unfinished |
| | The one-shot CLI bridge (`complete.py`) that makes the old CLIs ordinary panel members |
| | The whole interface |

Built with Claude Code as a coding assistant.

---

## Design decisions and limits

- **Code decides agreement, not a model.** A chair summarising the debate could declare consensus that isn't there, so the rule is a few lines of code over the ballots.
- **Blind research first.** Models see each other only after committing their own pitches, so the panel starts from independent ideas.
- **Blockers veto.** A model that votes for a candidate but flags a blocker stops it passing, so "yes, but this breaks the rules" never counts as a clean yes.
- **No agent framework.** The protocol is about 250 lines in `run.ts`, easy to read and change.
- **API models cannot browse.** Only CLI members search the web. Otherwise the panel knows what you paste, and its claims show as inference.
- **Small models can break the JSON format.** Cohab sends one repair request quoting the problem. If that fails too, the run stops and you can switch the model and resume.
- **Some providers block browser calls (CORS).** The error says so; OpenRouter or a CLI member is the workaround.
- **Agreement is not proof.** Models can share blind spots. Mixed vendors, distinct lenses and the blocker rule reduce this but don't remove it.

---

## Testing

- The full engine was run against a local mock OpenAI-compatible server on four paths:
  1. Three models split on the first ballot, then agree on the re-vote.
  2. A panel splits and the user's call is recorded.
  3. A model's endpoint fails; the run stops, the model is fixed in the inspector, and Resume re-runs only that model's research before finishing with a majority.
  4. Steering at the review pause reaches the ballots.
- A real three-provider session (Codex, Claude, Grok) was recorded and ships as the demo replay.
- `npm run build` (type-check and production build) and `npm run lint` pass.

---

## Privacy and security

- **One tiny server function.** The hosted build is static files plus `api/demo`, which holds the demo key and forwards only the three demo models to NVIDIA.
- **Keys stay in your browser:** session storage, or local storage if you tick *Remember keys on this device*. Each key is sent only to the provider it belongs to.
- **Sessions are saved in your browser.** Export one as JSON to replay anywhere, or as a Markdown transcript.
- **The local relay** exists only under `npm run dev` on your own machine, and runs only the three known CLIs.

---

<div align="center">

Built by **Kole** for AI OpenBuild.

</div>

# Cohab: AI models that must agree before you act

**Try it:** https://trycohab.vercel.app (opens on a recorded session; press Build your own panel, then Run panel, for a live run with no key) · **Code:** https://github.com/ELLA0VICTOR/cohab · **Video:** `<video URL>`

## The idea

**Who it's for:** people who have to make a costly choice from messy information, and who would otherwise trust whatever one chatbot says. My own case is choosing what to build for a hackathon. That means reading the rules, finding a real problem, checking rivals and picking the idea with the best chance, under time pressure. One model gives one confident answer. Asking several by hand gives a pile of tabs and no way to tell where they actually disagree.

**What Cohab does:** it seats a panel of models from different providers around one question and runs a structured process:

1. **Brief.** A chair model turns the question and pasted material into a brief with the criteria that matter.
2. **Blind research.** Every model researches through its own lens and pitches candidates without seeing the others.
3. **Cross-examination.** Every model reads every pitch, steelmans one, challenges the weak claims and states a lean.
4. **Secret ballot.** Every model votes and may raise a blocker. On a split, they read each other's reasons and vote once more, changing only for evidence.
5. **Decision.** Agreement is recorded only under the rule you set (unanimous or majority) with no blocker. If they still split, the chair names the disagreement and the cheapest check that would settle it, and you make the call.

**Main features**

- **Buildable panel canvas.** Add up to eight models and give each a provider, model ID, research lens and colour. Pick the chair, the agreement rule, the debate rounds and re-voting.
- **Any model.** OpenRouter, OpenAI, Anthropic, Gemini, xAI Grok, Groq, Mistral, DeepSeek, Ollama or any OpenAI-compatible URL, all called from the browser. With the local relay, signed-in Codex, Claude Code and Grok CLIs that can search the web.
- **Live streaming.** Each node shows its model writing. A review pause lets you steer before the vote.
- **Fail and resume.** If one model fails, finished replies are kept. Fix that model in the inspector, and Resume retries only what's unfinished.
- **Replay and export.** Every session exports as JSON that replays anywhere, or as a Markdown transcript.

## The AI

- **Models.** Any chat model, from any provider the user picks. The recorded demo session used OpenAI Codex, Anthropic Claude and xAI Grok through their official CLIs.
- **Method.** A multi-agent protocol: independent generation, adversarial critique, then structured voting with a deterministic agreement rule. The models do the research, pitching, critique and voting. The code decides whether agreement happened, so a persuasive summary cannot invent consensus.
- **Structured output.** Research and ballots come back as JSON (claims with URLs, pitches with fixed fields, a choice, a backup, scores and a blocker). That makes the votes countable and the sources traceable.

**Representative input and output** (the recorded demo, real replies):

- *Input:* "Which project should the team build to win this hackathon?" with a fictional brief: one weekend, a small public library, equally weighted criteria of accessibility, usefulness and a live demo, a sample catalog and no patron records.
- *Candidates:*
  - Codex: Catalog Search Recovery
  - Claude: ReadyShelf, a screen-reader-first catalog overlay
  - Grok: Plain Shelf, a keyboard-first finder
- *Review:* during the pause, I steered towards screen-reader patrons and no patron records.
- *Ballots:* all three chose `codex-1`, with ReadyShelf as backup and no blockers. Claude's ballot says it changed its earlier lean: "My earlier lean toward claude-1 weighed usefulness and breadth; given the steering and demo risk, I now accept that codex-1 is the stronger fit."
- *Output:* a decision record with the build scope, the demo opener, and every claim labelled as an assumption, inference or unknown, because web research was off for this fictional event.

## Build

- **Stack.**
  - Frontend: React 19, TypeScript, Vite, Tailwind CSS 4, react-markdown, react-icons, Geist and IBM Plex Mono.
  - Local relay: Node (a Vite plugin) plus Python 3.
- **Model providers.** Chosen by the user. Nothing is bundled and there are no shared keys.
- **Datasets.** None. The panel works from what the user pastes (and from web search for CLI members).
- **Open-source components.** The npm packages above. No agent framework: the protocol is written by hand in `src/engine/run.ts`.
- **AI assistance.** Built with Claude Code as a coding assistant. The original Cohab was built with Claude Code and Codex.

**Before this event vs during it**

| Existed before | Built during AI OpenBuild |
|---|---|
| Cohab v1: a local dashboard that ran three fixed CLIs (Codex, Claude, Grok) through a Python orchestrator | A new engine in the browser, so the panel runs with no server (`src/engine/`) |
| The CLI launcher (`hackathon-relay/relay.py`) | Connectors for any OpenAI-compatible API and for Anthropic, with streaming |
| The recorded demo session (8 Dec 2026) | The buildable canvas and inspector (`src/ui/`): add, remove and configure models, chair, rule, rounds, re-vote |
| | Configurable rules: majority or unanimous, re-vote on split, debate rounds |
| | Replay mode, JSON import and export, fixing a failed model and resuming |
| | The one-shot CLI bridge (`complete.py`) that turns the old CLIs into ordinary panel members |
| | The whole new interface |

## Limitations and testing

**Failure cases I found**

- **Small models break the JSON format.** Ballots must name an exact candidate ID. When a reply can't be parsed, Cohab sends one repair request quoting the problem. If that also fails, the session stops with the finished replies saved, and you can switch that model and resume.
- **API models cannot browse.** Only CLI members search the web. Otherwise the panel knows only what you paste, and its claims show as *inference* in the Sources tab.
- **Browser calls can be blocked.** Some providers refuse requests from a web page (CORS). The error says so, and OpenRouter or a CLI member is the workaround.
- **Agreement is not proof.** Models can share blind spots. Mixed providers, distinct lenses and the blocker rule reduce this but don't remove it.

**How I tested the main feature**

- I ran the full engine against a local mock OpenAI-compatible server on four paths:
  1. Three models split on the first ballot, then agree on the re-vote.
  2. A unanimous panel splits and the user's call is recorded.
  3. A model's endpoint fails; the session stops, I fix the model in the inspector, and Resume re-runs only that model's research before finishing with a majority agreement.
  4. The review pause carries steering into the ballots.
- I recorded a real three-provider session (the demo replay).
- Type-check, lint and production build all pass.

## Team

- **Kole**: solo builder (product, design, engineering).

# Cohab

**Put several AI models on one decision and make them earn agreement.**

Ask one model "what should I build?" and you get one confident answer. Cohab makes a panel of models from different providers research the question alone, cross-examine each other's pitches, and vote in secret. A decision is recorded only when the ballots agree under your rule and none of them raises a blocker. When they split, the chair names the claim they disagree on and the cheapest check that would settle it, and you make the call.

It started as a tool for one recurring, high-stakes choice: which project to build for a hackathon. The brief is just a question plus context, so it works for any decision you can paste the material for.

**Live demo:** `<hosted URL>`. It opens on a recorded session of real replies from Codex, Claude and Grok, so it needs no key and no setup.

## Try it

1. **Watch.** The demo replays a recorded panel. Use the speed button, or the gavel to skip to the verdict.
2. **Inspect.** Click any node to read exactly what that model said. Tick *Show prompts* in the activity feed to see the prompts it received.
3. **Build your own.** Press *Build your own*.
   - Click the Brief node and paste the event rules (or any material).
   - Click each model node and pick a provider, a model ID and your key.
   - Press *Run panel*.

## How a session runs

| Stage | Who | What happens |
|---|---|---|
| Brief | Chair | Turns the question and pasted context into a brief: criteria, weights, hard requirements, deadlines, unknowns. Raises blockers that need your decision first. |
| Research | Every model, in parallel, blind | Each investigates through its own lens and pitches candidates with evidence, the closest alternative, a smallest version, a first test and a 30-second demo opener. |
| Cross-examine | Every model | Reads every pitch, steelmans one, challenges a claim from each peer, and ends with `LEANING:` and `CHECK:` lines. |
| Review pause | You | Optional. Add steering ("rule out anything that needs patron data"). It reaches every later prompt. |
| Ballot | Every model, in secret | Choice, backup, reason, rubric scores and an optional blocker. On a split, everyone sees the ballots and votes once more, changing only for evidence. |
| Decision | Chair | Agreement under your rule (unanimous or majority) with no blocker produces a decision record. Otherwise you see the split, the decisive disagreement and the cheapest check, and you choose. |

Every reply is stored as an event with a stable key. If a model fails (a bad key, a rate limit, a malformed reply), the session stops with the finished replies saved. You can change that model's provider, ID or key and press *Resume*. Only the unfinished calls run again.

## Models

| Provider | How | Notes |
|---|---|---|
| OpenRouter, OpenAI, Google Gemini, xAI Grok, Groq, Mistral, DeepSeek | OpenAI-compatible `/chat/completions`, streamed | Called directly from the browser with your key |
| Anthropic | Messages API, streamed | Uses Anthropic's browser-access header |
| Ollama, LM Studio, vLLM, or any OpenAI-compatible URL | Custom base URL | Local models must allow this page's origin (CORS) |
| Codex, Claude Code and Grok CLIs | Local relay (`npm run dev`) | Uses your saved CLI sign-ins and can search the web |

The default panel uses three free OpenRouter models from different vendors: `nvidia/nemotron-3-ultra-550b-a55b:free` (chair), `google/gemma-4-31b-it:free` and `meta/muse-ember-1.1:free`. A free OpenRouter key is enough to run it. Free models are rate-limited per key, so a session can pause on a 429. Wait, then Resume. Model IDs are free text because providers rename models often. Each model node has a *Test connection* button.

## Privacy

- **No server of its own.** The hosted build is static files only.
- **Keys.** API keys stay in this browser: session storage, or local storage if you tick *Remember*. They go only to the provider they belong to.
- **Sessions.** Saved in your browser. Export one as JSON to replay it anywhere (*Replay an exported session*), or as a Markdown transcript.

## Run locally

```bash
npm install
npm run dev            # http://127.0.0.1:5173
```

On Windows PowerShell use `npm.cmd`.

Under `npm run dev`, the local relay is active. It finds installed `codex`, `claude` and `grok` CLIs, and each panel member set to "CLI (signed in)" runs through `hackathon-relay/complete.py`. Python 3 is required for that path only.

- Set `HACKATHON_CODEX_BIN`, `HACKATHON_CLAUDE_BIN` or `HACKATHON_GROK_BIN` to override CLI discovery.
- Set `COHAB_PYTHON` to override the Python path.

```bash
npm run build          # static site in dist/, deploy anywhere (Vercel, Netlify, Cloudflare Pages)
npm run lint
```

To make a public replay from a session recorded with the original relay:

```bash
python scripts/make-replay.py <dashboard-run-dir> public/replays/<name>.json --title "..." --question "..." --context-file brief.txt
```

Read the output before publishing it: it contains every prompt and reply verbatim.

## Project layout

```
src/engine/       panel engine: providers, prompts, the run (no UI)
src/ui/           canvas, inspector, feed, decision and sources views
src/App.tsx       sessions, replay player, controls
server/cohab.ts   local-only relay to signed-in CLIs (absent from the hosted build)
hackathon-relay/  CLI launcher (relay.py) and one-shot bridge (complete.py)
public/replays/   recorded sessions shown in the demo
```

## Limitations

- **API models cannot browse.** Only CLI members search the web, so with API models the panel is only as good as the context you paste. Unsourced claims are marked as inference in *Sources*.
- **Some providers block browser requests (CORS).** If that happens, use OpenRouter, which reaches most models, or a CLI member.
- **Small models sometimes return malformed JSON.** Cohab sends one repair request, then stops the session with a clear error that can be resumed.
- **Agreement is not proof.** Models from the same family can share blind spots. Mixing providers, giving each model a different lens and using the blocker rule reduce this but do not remove it.
- **Cost grows with panel size.** One session makes about 3N + 2 calls for N models, plus N more when a split triggers a re-vote.
- **Limited storage.** Browser storage holds roughly ten sessions with full prompts. Export the ones you want to keep.

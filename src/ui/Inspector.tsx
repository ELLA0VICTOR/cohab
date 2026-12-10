import { useState } from 'react'
import type { ReactNode } from 'react'
import { LuCheck, LuEye, LuEyeOff, LuFileText, LuKeyRound, LuLoader, LuMessagesSquare, LuPlugZap, LuTrash2, LuTriangleAlert, LuVote, LuX } from 'react-icons/lu'
import { complete, palette, presetFor, presets } from '../engine/providers'
import type { Brief, PanelConfig, Panelist, ProviderId, SessionEvent, Snapshot } from '../engine/types'
import { lenses } from '../store'
import { decisionOf, latestResponse } from './Canvas'
import type { Selection, Streams } from './Canvas'
import { Markdown } from './Feed'
import { MergeGlyph, ModelMark } from './Marks'

type Props = {
  session: Snapshot
  editable: boolean
  fixable: boolean
  setRunPanel: (panel: PanelConfig) => void
  selection: NonNullable<Selection>
  setBrief: (brief: Brief) => void
  setPanel: (panel: PanelConfig) => void
  keys: Record<string, string>
  setKey: (provider: string, key: string) => void
  clis: string[]
  streams: Streams
  open: (event: SessionEvent) => void
  close: () => void
  showDecision: () => void
}

function Head({ icon, title, sub, close }: { icon: ReactNode; title: string; sub: string; close: () => void }) {
  return (
    <div className="inspector-head">
      {icon}
      <div><h2>{title}</h2><p>{sub}</p></div>
      <button className="icon-button" aria-label="Close inspector" onClick={close}><LuX size={14} /></button>
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span className="field-label">{label}{hint && <em>{hint}</em>}</span>{children}</label>
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map(([option, label]) => (
        <button key={String(option)} type="button" role="radio" aria-checked={value === option} onClick={() => onChange(option)}>{label}</button>
      ))}
    </div>
  )
}

function KeyField({ provider, keys, setKey }: { provider: ProviderId; keys: Record<string, string>; setKey: Props['setKey'] }) {
  const [visible, setVisible] = useState(false)
  const preset = presetFor(provider)
  if (!preset.needsKey && provider !== 'custom') return null
  return (
    <Field label={`${preset.short ?? preset.label} API key`} hint={preset.needsKey ? 'Stays in this browser' : 'Optional'}>
      <span className="key-input">
        <LuKeyRound size={13} />
        <input type={visible ? 'text' : 'password'} value={keys[provider] ?? ''} placeholder={preset.keyHint ?? 'Paste key'} autoComplete="off" spellCheck={false}
          onChange={(event) => setKey(provider, event.target.value.trim())} />
        <button type="button" className="bare" aria-label={visible ? 'Hide key' : 'Show key'} onClick={() => setVisible(!visible)}>{visible ? <LuEyeOff size={13} /> : <LuEye size={13} />}</button>
      </span>
    </Field>
  )
}

function TestButton({ member, keys }: { member: Panelist; keys: Record<string, string> }) {
  const [state, setState] = useState<{ status: 'idle' | 'busy' | 'ok' | 'fail'; text: string }>({ status: 'idle', text: '' })
  async function test() {
    setState({ status: 'busy', text: '' })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 90_000)
    try {
      const reply = await complete({
        panelist: member, prompt: 'Reply with exactly: ready', key: keys[member.provider] ?? '', search: false,
        signal: controller.signal, onText: () => undefined, onActivity: () => undefined,
      })
      setState({ status: 'ok', text: reply.trim().slice(0, 60) || 'Connected' })
    } catch (error) {
      setState({ status: 'fail', text: controller.signal.aborted ? 'Timed out after 90 s.' : (error as Error).message })
    } finally {
      clearTimeout(timer)
    }
  }
  return (
    <div className="test-row">
      <button type="button" className="secondary-button small" disabled={state.status === 'busy'} onClick={() => void test()}>
        {state.status === 'busy' ? <LuLoader size={13} className="spin" /> : <LuPlugZap size={13} />} Test connection
      </button>
      {state.status === 'ok' && <span className="test ok"><LuCheck size={12} /> {state.text}</span>}
      {state.status === 'fail' && <span className="test fail">{state.text}</span>}
    </div>
  )
}

function ModelConfig({ member, panel, setPanel, keys, setKey, clis, locked = false }: { member: Panelist } & Pick<Props, 'setPanel' | 'keys' | 'setKey' | 'clis'> & { panel: PanelConfig; locked?: boolean }) {
  const update = (patch: Partial<Panelist>) => setPanel({ ...panel, panelists: panel.panelists.map((item) => item.id === member.id ? { ...item, ...patch } : item) })
  const preset = presetFor(member.provider)
  const showBase = member.provider === 'custom' || member.provider === 'ollama' || !!member.baseUrl
  return (
    <div className="inspector-body">
      <Field label="Display name"><input value={member.name} maxLength={24} onChange={(event) => update({ name: event.target.value })} /></Field>
      <Field label="Provider">
        <select value={member.provider} onChange={(event) => {
          const next = presetFor(event.target.value as ProviderId)
          update({ provider: next.id, model: next.model, baseUrl: undefined })
        }}>
          <optgroup label="API (works anywhere)">
            {presets.filter((item) => item.kind !== 'cli').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </optgroup>
          <optgroup label="Signed-in CLI (local relay)">
            {presets.filter((item) => item.kind === 'cli').map((item) => <option key={item.id} value={item.id} disabled={!clis.includes(item.id.replace('cli-', ''))}>{item.label}{clis.includes(item.id.replace('cli-', '')) ? '' : ' · not detected'}</option>)}
          </optgroup>
        </select>
      </Field>
      {preset.note && <p className="note">{preset.note}</p>}
      <Field label="Model ID" hint={preset.kind === 'cli' ? '"default" uses the CLI setting' : 'Exact ID from the provider'}>
        <input className="mono" value={member.model} spellCheck={false} onChange={(event) => update({ model: event.target.value.trim() })} />
      </Field>
      {showBase && <Field label="Base URL"><input className="mono" value={member.baseUrl ?? preset.baseUrl} spellCheck={false} placeholder="https://…/v1" onChange={(event) => update({ baseUrl: event.target.value.trim() })} /></Field>}
      <KeyField provider={member.provider} keys={keys} setKey={setKey} />
      <TestButton member={member} keys={keys} />
      <Field label="Research lens" hint="What this model investigates">
        <textarea rows={3} value={member.lens} maxLength={400} onChange={(event) => update({ lens: event.target.value })} />
      </Field>
      <div className="lens-presets">{lenses.map((lens) => <button key={lens} type="button" className={member.lens === lens ? 'active' : ''} onClick={() => update({ lens })}>{lens.split(/[:;,.]/)[0]}</button>)}</div>
      <Field label="Colour">
        <div className="swatches">{palette.map((color) => <button key={color} type="button" aria-label={color} aria-pressed={member.color === color} style={{ background: color }} onClick={() => update({ color })} />)}</div>
      </Field>
      {!locked && <div className="inspector-actions">
        <button type="button" className="secondary-button small" disabled={panel.chair === member.id} onClick={() => setPanel({ ...panel, chair: member.id })}>
          {panel.chair === member.id ? 'Chairs the panel' : 'Make chair'}
        </button>
        {panel.panelists.length > 2 && (
          <button type="button" className="ghost-danger small" onClick={() => setPanel({
            ...panel, panelists: panel.panelists.filter((item) => item.id !== member.id),
            chair: panel.chair === member.id ? panel.panelists.find((item) => item.id !== member.id)!.id : panel.chair,
          })}><LuTrash2 size={13} /> Remove</button>
        )}
      </div>}
    </div>
  )
}

function Output({ session, stage, actor, streams, open }: { session: Snapshot; stage: 'brief' | 'research' | 'debate' | 'ballot'; actor: string } & Pick<Props, 'streams' | 'open'>) {
  const response = latestResponse(session, stage, actor)
  const stream = Object.entries(streams).find(([key, value]) => value.actor === actor && value.text && key.startsWith(stage))?.[1]
  const error = session.events.findLast((event) => event.stage === stage && event.actor === actor && event.kind === 'error')
  const failed = error && (!response || error.id > response.id)
  const prompt = session.events.findLast((event) => event.stage === stage && event.actor === actor && event.kind === 'request')
  const rounds = stage === 'debate' ? session.events.filter((event) => event.stage === 'debate' && event.actor === actor && event.kind === 'response') : []
  return (
    <div className="inspector-body">
      {failed && <div className="callout fail"><strong>{error.title}</strong><p>{error.text}</p></div>}
      {stream && <div className="stream-box"><span className="writing">writing</span><pre>{stream.text.slice(-2400)}</pre></div>}
      {rounds.length > 1
        ? rounds.map((round) => <section key={round.id} className="output-section"><h3>{round.title}</h3><Markdown text={round.text} /></section>)
        : response ? <Markdown text={response.text} /> : !stream && !failed && <div className="empty"><strong>No output yet</strong><p>This step runs when the session reaches it.</p></div>}
      {prompt && <button className="text-link" onClick={() => open(prompt)}>View the prompt this model received</button>}
    </div>
  )
}

export function Inspector(props: Props) {
  const { session, editable, selection, setBrief, setPanel, close } = props
  const { panel, brief } = session
  const member = panel.panelists.find((item) => item.id === selection.id)

  if (selection.node === 'brief') {
    const chair = panel.panelists.find((item) => item.id === panel.chair)
    return (
      <aside className="inspector">
        <Head icon={<span className="head-glyph"><LuFileText size={15} /></span>} title="Brief" sub={editable ? 'What the panel decides, and the material it works from' : `Written by ${chair?.name ?? 'the chair'}`} close={close} />
        {editable ? (
          <div className="inspector-body">
            <Field label="Title" hint="Optional"><input value={brief.title} maxLength={120} placeholder="AI OpenBuild 2026" onChange={(event) => setBrief({ ...brief, title: event.target.value })} /></Field>
            <Field label="Question"><textarea rows={2} value={brief.question} maxLength={400} onChange={(event) => setBrief({ ...brief, question: event.target.value })} /></Field>
            <Field label="Context" hint="Paste the rules, criteria, prizes">
              <textarea rows={9} value={brief.context} maxLength={40000} placeholder="Paste the event page, judging criteria, tracks and deadlines. API models cannot browse, so everything they should know goes here." onChange={(event) => setBrief({ ...brief, context: event.target.value })} />
            </Field>
            <Field label="Constraints" hint="Optional"><textarea rows={3} value={brief.constraints} maxLength={4000} placeholder="Team size, stack, hours, budget, what to avoid" onChange={(event) => setBrief({ ...brief, constraints: event.target.value })} /></Field>
            <p className="note">Models on a signed-in CLI also search the web during the brief and research. API models work only from this context.</p>
          </div>
        ) : (
          <>
            <div className="inspector-body brief-input">
              <h3>Question</h3><p>{brief.question}</p>
              {brief.context && <details><summary>Context supplied</summary><pre>{brief.context}</pre></details>}
              {brief.constraints && <details><summary>Constraints</summary><pre>{brief.constraints}</pre></details>}
            </div>
            <Output session={session} stage="brief" actor={panel.chair} streams={props.streams} open={props.open} />
          </>
        )}
      </aside>
    )
  }

  if (selection.node === 'decision') {
    const { result, decision } = decisionOf(session)
    return (
      <aside className="inspector">
        <Head icon={<span className="head-glyph"><MergeGlyph size={14} /></span>} title="Decision" sub={editable ? 'How the panel reaches a verdict' : 'How each model voted'} close={close} />
        {editable ? (
          <div className="inspector-body">
            <Field label="Agreement rule">
              <Segmented value={panel.rule} options={[['unanimous', 'Unanimous'], ['majority', 'Majority']]} onChange={(rule) => setPanel({ ...panel, rule })} />
            </Field>
            <p className="note">{panel.rule === 'unanimous' ? 'Every ballot must pick the same candidate.' : 'More than half the ballots must pick the same candidate.'} Any blocker on the winning ballots prevents a decision.</p>
            <Field label="Chair" hint="Writes the brief and the record">
              <select value={panel.chair} onChange={(event) => setPanel({ ...panel, chair: event.target.value })}>
                {panel.panelists.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label="Candidates per model">
              <Segmented value={panel.ideasEach} options={[[1, 'One'], [2, 'Two']]} onChange={(ideasEach) => setPanel({ ...panel, ideasEach })} />
            </Field>
            <label className="check"><input type="checkbox" checked={panel.review} onChange={(event) => setPanel({ ...panel, review: event.target.checked })} /> Pause for my review before the ballots</label>
          </div>
        ) : (
          <div className="inspector-body">
            {result ? <>
              <p className="verdict-line">{result.status === 'agreed' ? (panel.rule === 'unanimous' ? 'Unanimous' : 'Majority') : result.status === 'decided' ? 'Your call on a split vote' : 'No agreement yet'}</p>
              <p className="verdict-title">{result.status === 'split' ? 'The models split' : result.title}</p>
              <div className="tally">
                {panel.panelists.filter((item) => decision?.ballots[item.id]).map((item) => {
                  const ballot = decision!.ballots[item.id]
                  return (
                    <button key={item.id} className="tally-row" onClick={props.showDecision}>
                      <ModelMark member={item} /><span><strong>{item.name}</strong><small>{decision!.pitches[ballot.choice]?.title ?? ballot.choice}</small></span>
                      {ballot.blocker && <LuTriangleAlert size={13} className="blocker-icon" />}
                    </button>
                  )
                })}
              </div>
              <button className="text-link" onClick={props.showDecision}>Read the full decision</button>
            </> : <div className="empty"><strong>No verdict yet</strong><p>The decision appears once every ballot is in.</p></div>}
          </div>
        )}
      </aside>
    )
  }

  if (!member) return null
  const sub = `${presetFor(member.provider).label} · ${member.model}`
  const icon = selection.node === 'model' ? <ModelMark member={member} size={28} />
    : <span className="head-glyph" style={{ color: member.color }}>{selection.node === 'debate' ? <LuMessagesSquare size={15} /> : <LuVote size={15} />}</span>

  if (selection.node === 'model') {
    return (
      <aside className="inspector">
        <Head icon={icon} title={member.name} sub={editable ? 'Configure this panelist' : sub} close={close} />
        {editable ? <ModelConfig member={member} panel={panel} setPanel={setPanel} keys={props.keys} setKey={props.setKey} clis={props.clis} />
          : <div className="inspector-scroll">
              {props.fixable && (
                <details className="fix" open={session.events.at(-1)?.status === 'blocked' && session.events.some((event) => event.kind === 'error' && event.actor === member.id)}>
                  <summary>Change this model's provider, ID or key, then resume</summary>
                  <ModelConfig member={member} panel={panel} setPanel={props.setRunPanel} keys={props.keys} setKey={props.setKey} clis={props.clis} locked />
                </details>
              )}
              <Output session={session} stage="research" actor={member.id} streams={props.streams} open={props.open} />
            </div>}
      </aside>
    )
  }
  if (selection.node === 'debate') {
    return (
      <aside className="inspector">
        <Head icon={icon} title={`${member.name} · Cross-examination`} sub="Reads every pitch, challenges peers, states a lean" close={close} />
        {editable ? (
          <div className="inspector-body">
            <Field label="Debate rounds" hint="Applies to every model">
              <Segmented value={panel.debateRounds} options={[[1, 'One round'], [2, 'Two rounds']]} onChange={(debateRounds) => setPanel({ ...panel, debateRounds })} />
            </Field>
            <p className="note">In round two each model answers the critiques of its own pitch. Debate turns never search, so the cost stays predictable.</p>
          </div>
        ) : <Output session={session} stage="debate" actor={member.id} streams={props.streams} open={props.open} />}
      </aside>
    )
  }
  return (
    <aside className="inspector">
      <Head icon={icon} title={`${member.name} · Ballot`} sub="Votes independently, may raise a blocker" close={close} />
      {editable ? (
        <div className="inspector-body">
          <label className="check"><input type="checkbox" checked={panel.revote} onChange={(event) => setPanel({ ...panel, revote: event.target.checked })} /> If the vote splits, show everyone the ballots and vote once more</label>
          <p className="note">Models are told to change a vote only for evidence, never just to agree. If they still split, the chair names the disagreement and the cheapest check, and you make the call.</p>
        </div>
      ) : <Output session={session} stage="ballot" actor={member.id} streams={props.streams} open={props.open} />}
    </aside>
  )
}

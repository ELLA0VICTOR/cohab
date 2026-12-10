import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  LuArrowUp, LuChevronDown, LuCirclePlay, LuDownload, LuFileJson, LuFileText, LuHistory, LuPause, LuPlay,
  LuPlus, LuRotateCcw, LuSkipForward, LuTerminal, LuTrash2, LuUpload, LuX,
} from 'react-icons/lu'
import { presetFor } from './engine/providers'
import { PanelRun } from './engine/run'
import type { Brief, PanelConfig, Panelist, SessionEvent, Snapshot, Stage, Status } from './engine/types'
import { stageLabels, stageOrder, statusLabels } from './engine/types'
import { defaultPanel, deleteRun, emptyBrief, loadDraft, loadKeys, loadRuns, makePanelist, rememberingKeys, saveDraft, saveKeys, saveRun } from './store'
import { Canvas, decisionOf } from './ui/Canvas'
import type { Selection, Streams } from './ui/Canvas'
import { ActorMark, actorName, Feed, Markdown } from './ui/Feed'
import { Inspector } from './ui/Inspector'
import { Logo, MergeGlyph } from './ui/Marks'
import { DecisionView, SourcesView } from './ui/Views'
import './App.css'

const REPLAYS = [
  { file: 'civic-access-sprint.json', title: 'Civic Access Sprint', note: 'Codex, Claude and Grok reach agreement' },
]

type Tab = 'workflow' | 'decision' | 'sources'
type Replay = { full: Snapshot; cursor: number; playing: boolean; speed: number }

const draftSnapshot = (brief: Brief, panel: PanelConfig): Snapshot => ({
  id: 'draft', mode: 'live', created: '', brief, panel, status: 'draft', events: [],
})

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} onCancel={onClose} onClick={(event) => { if (event.target === ref.current) onClose() }}>
      <div className="modal-head"><h2>{title}</h2><button className="icon-button" aria-label="Close" onClick={onClose}><LuX size={15} /></button></div>
      <div className="modal-body">{children}</div>
    </dialog>
  )
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const replayDelay = (event: SessionEvent | undefined) =>
  !event ? 0 : event.kind === 'request' ? 380 : event.kind === 'response' ? 1500 : event.kind === 'result' ? 600 : 700

function Progress({ session }: { session: Snapshot }) {
  const current = session.events.at(-1)?.stage ?? 'brief'
  const index = session.status === 'draft' ? -1 : stageOrder.indexOf(current)
  const finished = ['agreed', 'decided'].includes(session.status)
  return (
    <ol className="progress" aria-label="Session stages">
      {stageOrder.map((stage: Stage, position) => (
        <li key={stage} className={finished || position < index ? 'done' : position === index ? 'current' : ''}>
          <span className="progress-bar" /><span className="progress-label">{stageLabels[stage]}</span>
        </li>
      ))}
    </ol>
  )
}

export default function App() {
  const stored = useMemo(() => loadDraft(), [])
  const [clis, setClis] = useState<string[]>([])
  const [relay, setRelay] = useState(false)
  const [brief, setBriefState] = useState<Brief>(stored?.brief ?? emptyBrief)
  const [panel, setPanelState] = useState<PanelConfig>(stored?.panel ?? defaultPanel([]))
  const [keys, setKeys] = useState<Record<string, string>>(loadKeys)
  const [remember, setRemember] = useState(rememberingKeys)
  const [live, setLive] = useState<Snapshot | null>(null)
  const [replay, setReplay] = useState<Replay | null>(null)
  const [runs, setRuns] = useState<Snapshot[]>(loadRuns)
  const [tab, setTab] = useState<Tab>('workflow')
  const [selection, setSelection] = useState<Selection>(null)
  const [streams, setStreams] = useState<Streams>({})
  const [detail, setDetail] = useState<SessionEvent | null>(null)
  const [menu, setMenu] = useState(false)
  const [about, setAbout] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [running, setRunning] = useState(false)
  const engine = useRef<PanelRun | null>(null)
  const saveTimer = useRef<number>(0)
  const fileInput = useRef<HTMLInputElement>(null)

  const setBrief = (value: Brief) => { setBriefState(value); saveDraft({ brief: value, panel }) }
  const setPanel = (value: PanelConfig) => { setPanelState(value); saveDraft({ brief, panel: value }) }
  const setKey = (provider: string, value: string) => {
    const next = { ...keys, [provider]: value }
    if (!value) delete next[provider]
    setKeys(next)
    saveKeys(next, remember)
  }

  const session: Snapshot = useMemo(() => {
    if (replay) {
      const done = replay.cursor >= replay.full.events.length
      return { ...replay.full, events: replay.full.events.slice(0, replay.cursor), status: done ? replay.full.status : 'running' }
    }
    return live ?? draftSnapshot(brief, panel)
  }, [replay, live, brief, panel])
  const editable = session.status === 'draft'

  const openReplay = useCallback(async (file: string) => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}replays/${file}`)
      if (!response.ok) throw new Error()
      const full = await response.json() as Snapshot
      engine.current?.stop()
      setLive(null)
      setReplay({ full, cursor: 0, playing: true, speed: 1 })
      setSelection(null)
      setTab('workflow')
    } catch {
      setError('Could not load the recorded session.')
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetch('/api/health').then((response) => response.ok ? response.json() : Promise.reject(new Error()))
      .then((value: { clis?: string[] }) => {
        if (!alive) return
        setRelay(true)
        setClis(value.clis ?? [])
        if (!stored && (value.clis ?? []).length >= 2) setPanelState(defaultPanel(value.clis ?? []))
      }).catch(() => undefined)
    if (new URLSearchParams(location.search).has('build')) setSelection({ node: 'brief' })
    else void openReplay(REPLAYS[0].file)
    return () => { alive = false }
  }, [openReplay, stored])

  // Replay playback: reveal events one at a time, paced by the kind of event that comes next.
  useEffect(() => {
    if (!replay?.playing) return
    if (replay.cursor >= replay.full.events.length) {
      setReplay((current) => current && { ...current, playing: false })
      return
    }
    const timer = window.setTimeout(() => {
      setReplay((current) => current && { ...current, cursor: current.cursor + 1 })
    }, replayDelay(replay.full.events[replay.cursor]) / replay.speed)
    return () => window.clearTimeout(timer)
  }, [replay])

  useEffect(() => {
    if (!replay || replay.cursor < replay.full.events.length || replay.playing) return
    if (decisionOf(replay.full).result && replay.cursor === replay.full.events.length) setSelection({ node: 'decision' })
  }, [replay])

  const persist = useCallback((snapshot: Snapshot) => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      saveRun(snapshot)
      setRuns(loadRuns())
    }, 400)
  }, [])

  function launch(snapshot: Snapshot) {
    const run = new PanelRun(snapshot, {
      emit: (event) => setLive((current) => {
        if (!current || current.id !== snapshot.id) return current
        const next = { ...current, events: [...current.events, event], status: event.status ?? current.status }
        persist(next)
        return next
      }),
      stream: (key, actor, text) => setStreams((current) => {
        const next = { ...current }
        if (text) next[key] = { actor, text }
        else delete next[key]
        return next
      }),
      keyFor: (member: Panelist) => keys[member.provider] ?? '',
    })
    engine.current = run
    setRunning(true)
    setReplay(null)
    setLive(snapshot)
    void run.run().finally(() => {
      if (engine.current !== run) return
      engine.current = null
      setRunning(false)
      setStreams({})
    })
  }

  function problems(config: PanelConfig, question: string) {
    const list: string[] = []
    if (!question.trim()) list.push('Write the question in the Brief node.')
    if (config.panelists.length < 2) list.push('Add at least two models.')
    for (const member of config.panelists) {
      const preset = presetFor(member.provider)
      if (preset.needsKey && !keys[member.provider]) list.push(`Add a ${preset.label} API key (open ${member.name}).`)
      if (preset.kind === 'cli' && !clis.includes(member.provider.replace('cli-', ''))) list.push(`${member.name} needs the local relay with the ${preset.label}.`)
      if (!member.model) list.push(`Set a model ID for ${member.name}.`)
      if (member.provider === 'custom' && !member.baseUrl) list.push(`Set a base URL for ${member.name}.`)
    }
    return [...new Set(list)]
  }

  function start() {
    const issues = problems(panel, brief.question)
    if (issues.length) return setError(issues.join(' '))
    setError('')
    setSelection(null)
    setTab('workflow')
    launch({ id: crypto.randomUUID(), mode: 'live', created: new Date().toISOString(), brief: { ...brief }, panel: structuredClone(panel), status: 'running', events: [] })
  }

  function resume(extra?: SessionEvent) {
    if (!live) return
    const issues = problems(live.panel, live.brief.question)
    if (issues.length) return setError(issues.join(' '))
    setError('')
    const events = extra ? [...live.events, { ...extra, id: live.events.length + 1 }] : live.events
    launch({ ...live, events, status: 'running' })
  }

  function decide(choice: string, reason: string) {
    setTab('workflow')
    resume({ id: 0, time: new Date().toISOString(), kind: 'note', stage: 'decision', actor: 'you', title: 'Your call', text: reason, choice })
  }

  function stopEngine() {
    const run = engine.current
    engine.current = null
    run?.stop()
    setRunning(false)
    setStreams({})
  }

  function openRun(run: Snapshot) {
    stopEngine()
    const status: Status = ['running', 'pausing', 'paused', 'stopping'].includes(run.status) ? 'stopped' : run.status
    setReplay(null)
    setLive({ ...run, status })
    setSelection(null)
    setTab(decisionOf(run).result ? 'decision' : 'workflow')
    setMenu(false)
  }

  function newSession(from?: Snapshot) {
    stopEngine()
    if (from) {
      const unavailable = from.panel.panelists.some((member) => presetFor(member.provider).kind === 'cli' && !clis.includes(member.provider.replace('cli-', '')))
      const copy = unavailable ? defaultPanel(clis) : structuredClone(from.panel)
      const nextBrief = from.mode === 'replay' ? { ...emptyBrief } : from.brief
      setBriefState(nextBrief)
      setPanelState(copy)
      saveDraft({ brief: nextBrief, panel: copy })
    }
    setReplay(null)
    setLive(null)
    setSelection({ node: 'brief' })
    setTab('workflow')
    setMenu(false)
  }

  function addModel() {
    const names = ['Atlas', 'Brook', 'Cleo', 'Dune', 'Echo', 'Fern', 'Gale', 'Halo']
    const name = names.find((item) => !panel.panelists.some((member) => member.name === item)) ?? `Model ${panel.panelists.length + 1}`
    const template = panel.panelists.findLast((member) => presetFor(member.provider).kind !== 'cli')
    const member = makePanelist(template?.provider ?? 'openrouter', template?.model ?? presetFor('openrouter').model, name, panel.panelists.length)
    if (template?.baseUrl) member.baseUrl = template.baseUrl
    const used = new Set(panel.panelists.map((item) => item.color))
    member.color = ['#5cc8b6', '#ee9775', '#a79bf2', '#ddbe63', '#6db2f0', '#eb8fb8', '#a8cf6a', '#9aa6b8'].find((color) => !used.has(color)) ?? member.color
    setPanel({ ...panel, panelists: [...panel.panelists, member] })
    setSelection({ node: 'model', id: member.id })
  }

  function removeModel(id: string) {
    const panelists = panel.panelists.filter((member) => member.id !== id)
    setPanel({ ...panel, panelists, chair: panel.chair === id ? panelists[0].id : panel.chair })
    if (selection?.id === id) setSelection(null)
  }

  async function importFile(file: File) {
    try {
      const value = JSON.parse(await file.text()) as Snapshot
      if (!Array.isArray(value.events) || !value.panel?.panelists) throw new Error()
      stopEngine()
      setLive(null)
      setReplay({ full: { ...value, mode: 'replay', source: value.source ?? `Imported from ${file.name}.` }, cursor: 0, playing: true, speed: 3 })
      setSelection(null)
      setMenu(false)
    } catch {
      setError('That file is not a Cohab session export.')
    }
  }

  function exportRun(kind: 'json' | 'md') {
    const full = replay?.full ?? session
    const name = `cohab-${(full.brief.title || 'session').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
    if (kind === 'json') return download(`${name}.json`, JSON.stringify(full), 'application/json')
    const members = full.panel.panelists
    const body = full.events.filter((event) => !['request', 'status', 'activity'].includes(event.kind))
      .map((event) => `## ${actorName(event.actor, members)} · ${stageLabels[event.stage]} · ${event.title}\n\n${event.text}`).join('\n\n')
    download(`${name}.md`, `# ${full.brief.title || 'Cohab session'}\n\n**Question:** ${full.brief.question}\n\n**Panel:** ${members.map((member) => `${member.name} (${presetFor(member.provider).label}, ${member.model})`).join(', ')}\n\n${body}\n`, 'text/markdown')
  }

  const status = session.status
  const members = session.panel.panelists
  const pausedEvent = running && status === 'paused' ? session.events.findLast((event) => event.status === 'paused') : undefined
  const blockedEvent = !running && status === 'blocked' ? session.events.findLast((event) => event.kind === 'error') ?? session.events.findLast((event) => event.status === 'blocked') : undefined
  const heading = (session.brief.title || (editable ? 'New panel' : session.brief.question) || 'Untitled session').replace(/ \(.*\)$/, '')
  const context = session.mode === 'replay' ? '' : editable ? 'Draft' : statusLabels[status]
  const total = replay?.full.events.length ?? 0
  const replaying = !!replay && replay.cursor < total
  const marks = replay ? stageOrder.map((stage) => ({ stage, at: replay.full.events.findIndex((event) => event.stage === stage) })).filter((mark) => mark.at >= 0) : []

  const composer = pausedEvent ? (
    <form className="composer" onSubmit={(event) => { event.preventDefault(); engine.current?.resume(note.trim()); setNote('') }}>
      <p className="composer-title">{pausedEvent.title}</p>
      <textarea rows={2} value={note} maxLength={3000} placeholder="Steer the panel, or leave empty and continue" onChange={(event) => setNote(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} />
      <button className="send" aria-label="Continue"><LuArrowUp size={15} /></button>
    </form>
  ) : null

  return (
    <div className="shell">
      <header className="topbar">
        <button className="brand" onClick={() => setAbout(true)} aria-label="About Cohab"><Logo size={20} /><strong>Cohab</strong></button>
        <span className="slash">/</span>
        <div className="session-menu">
          <button className="session-button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="menu">
            <span className="session-name">{heading}</span>
            {context && <span className="session-context">{context}</span>}
            <LuChevronDown size={13} />
          </button>
          {menu && (
            <div className="menu" role="menu">
              <button className="menu-item" role="menuitem" onClick={() => newSession()}><LuPlus size={14} /><span>New panel</span></button>
              <button className="menu-item" role="menuitem" onClick={() => fileInput.current?.click()}><LuUpload size={14} /><span>Open an exported session</span></button>
              <div className="menu-label">Recorded</div>
              {REPLAYS.map((item) => <button key={item.file} role="menuitem" className="menu-item" onClick={() => { setMenu(false); void openReplay(item.file) }}><LuCirclePlay size={14} /><span>{item.title}<small>{item.note}</small></span></button>)}
              {runs.length > 0 && <div className="menu-label">Your sessions</div>}
              {runs.map((run) => (
                <div key={run.id} className="menu-row">
                  <button className="menu-item" role="menuitem" onClick={() => openRun(run)}><LuHistory size={14} /><span>{run.brief.title || run.brief.question}<small>{statusLabels[run.status]} · {new Date(run.created).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small></span></button>
                  <button className="icon-button" aria-label="Delete session" onClick={() => { deleteRun(run.id); setRuns(loadRuns()) }}><LuTrash2 size={13} /></button>
                </div>
              ))}
            </div>
          )}
          <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = '' }} />
        </div>

        <div className="topbar-actions">
          {relay && <span className="relay" title={`Local relay online. CLIs found: ${clis.join(', ') || 'none'}`}><LuTerminal size={12} />Local CLIs</span>}
          {!editable && session.events.length > 0 && !running && <>
            <button className="icon-button" aria-label="Export as replayable JSON" title="Export as replayable JSON" onClick={() => exportRun('json')}><LuFileJson size={15} /></button>
            <button className="icon-button" aria-label="Download transcript" title="Download transcript (Markdown)" onClick={() => exportRun('md')}><LuDownload size={15} /></button>
          </>}
          {!replay && !editable && !running && <button className="secondary-button" onClick={() => newSession(session)}>New from this</button>}
          {running && status !== 'paused' && <>
            <button className="secondary-button" disabled={status !== 'running'} onClick={() => { engine.current?.requestPause(); setLive((current) => current && { ...current, status: 'pausing' }) }}>{status === 'pausing' ? 'Pause queued' : 'Pause'}</button>
            <button className="secondary-button" onClick={() => engine.current?.stop()}>Stop</button>
          </>}
          {!replay && !editable && !running && ['stopped', 'blocked'].includes(status) && <button className="primary-button" onClick={() => resume()}><LuRotateCcw size={13} /> Resume</button>}
          {replay && <button className="primary-button" onClick={() => newSession(replay.full)}>Build your own panel</button>}
          {editable && <button className="primary-button" onClick={start}><LuPlay size={12} /> Run panel</button>}
        </div>
      </header>

      <main className="main">
        <section className="stage">
          <div className="stage-head">
            <div className="tabs" role="tablist">
              {([['workflow', 'Workflow'], ['decision', 'Decision'], ['sources', 'Sources']] as const).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
            <Progress session={session} />
          </div>

          {error && <div className="notice" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss" onClick={() => setError('')}><LuX size={13} /></button></div>}
          {blockedEvent && <div className="notice"><span><strong>{blockedEvent.title}.</strong> {blockedEvent.text}</span></div>}

          <div className="stage-body">
            {tab === 'workflow' && (
              <>
                <Canvas session={session} editable={editable} selection={selection} onSelect={setSelection} onAdd={addModel} onRemove={removeModel} streams={streams} />
                {replay && (
                  <div className="player" onPointerDown={(event) => event.stopPropagation()}>
                    <button className="player-button" aria-label={replay.playing ? 'Pause' : 'Play'} onClick={() => setReplay({ ...replay, playing: !replay.playing, cursor: replay.cursor >= total ? 0 : replay.cursor })}>
                      {replay.playing ? <LuPause size={14} /> : replay.cursor >= total ? <LuRotateCcw size={13} /> : <LuPlay size={14} />}
                    </button>
                    <div className="scrub">
                      <input type="range" min={0} max={total} value={replay.cursor} aria-label="Replay position" style={{ ['--p' as string]: `${(replay.cursor / Math.max(total, 1)) * 100}%` }}
                        onChange={(event) => setReplay({ ...replay, cursor: Number(event.target.value), playing: false })} />
                      <div className="scrub-marks">{marks.map((mark) => <button key={mark.stage} style={{ left: `${(mark.at / total) * 100}%` }} className={replay.cursor > mark.at ? 'passed' : ''} onClick={() => setReplay({ ...replay, cursor: mark.at + 1, playing: false })}>{stageLabels[mark.stage]}</button>)}</div>
                    </div>
                    <button className="player-speed" onClick={() => setReplay({ ...replay, speed: replay.speed === 1 ? 3 : replay.speed === 3 ? 8 : 1 })} title="Playback speed">{replay.speed}×</button>
                    <button className="player-button" aria-label="Skip to the end" title="Skip to the decision" onClick={() => setReplay({ ...replay, cursor: total, playing: false })}><LuSkipForward size={14} /></button>
                  </div>
                )}
              </>
            )}
            {tab === 'decision' && <div className="scroll"><DecisionView session={session} decide={decide} busy={running} /></div>}
            {tab === 'sources' && <div className="scroll"><SourcesView session={session} open={setDetail} /></div>}
          </div>
        </section>

        <aside className="side">
          {selection ? (
            <Inspector session={session} editable={editable} selection={selection} setBrief={setBrief} setPanel={setPanel} keys={keys} setKey={setKey}
              fixable={!!live && !replay && !running && ['stopped', 'blocked'].includes(status)}
              setRunPanel={(value) => setLive((current) => { if (!current) return current; const next = { ...current, panel: value }; saveRun(next); setRuns(loadRuns()); return next })}
              clis={clis} streams={streams} open={setDetail} close={() => setSelection(null)} showDecision={() => setTab('decision')} />
          ) : editable ? (
            <div className="setup">
              <div className="side-head"><h2>Panel</h2><p>Each model researches alone, challenges the others, then votes in secret.</p></div>
              <div className="setup-list">
                <button className="setup-row" onClick={() => setSelection({ node: 'brief' })}>
                  <span className="mark"><LuFileText size={11} /></span><span><strong>Brief</strong><small>{brief.context ? `${brief.context.length.toLocaleString()} characters of context` : 'Add the question and paste the rules'}</small></span>
                  {!(brief.question && brief.context) && <span className="needs">To do</span>}
                </button>
                {panel.panelists.map((member) => {
                  const preset = presetFor(member.provider)
                  const missing = (preset.needsKey && !keys[member.provider]) || (preset.kind === 'cli' && !clis.includes(member.provider.replace('cli-', '')))
                  return (
                    <button key={member.id} className="setup-row" onClick={() => setSelection({ node: 'model', id: member.id })}>
                      <ActorMark actor={member.id} members={panel.panelists} /><span><strong>{member.name}{member.id === panel.chair && <em className="chair">Chair</em>}</strong><small className="mono">{member.model}</small></span>
                      {missing && <span className="needs">{preset.kind === 'cli' ? 'No relay' : 'Needs key'}</span>}
                    </button>
                  )
                })}
                <button className="setup-row add" onClick={addModel} disabled={panel.panelists.length >= 8}><span className="mark"><LuPlus size={11} /></span><span><strong>Add a model</strong></span></button>
                <button className="setup-row" onClick={() => setSelection({ node: 'decision' })}>
                  <span className="mark"><MergeGlyph size={11} /></span><span><strong>Rules</strong><small>{panel.rule === 'unanimous' ? 'Unanimous' : 'Majority'} · {panel.debateRounds} debate round{panel.debateRounds > 1 ? 's' : ''}{panel.revote ? ' · re-vote on split' : ''}</small></span>
                </button>
              </div>
              <div className="setup-foot">
                <label className="check"><input type="checkbox" checked={remember} onChange={(event) => { setRemember(event.target.checked); saveKeys(keys, event.target.checked) }} /> Remember keys on this device</label>
                <p className="fine">Keys go straight from this browser to the provider. Cohab has no server.</p>
              </div>
            </div>
          ) : (
            <div className="activity">
              <div className="side-head split"><h2>Transcript</h2>{(replaying || running) && <span className="live-dot">{replaying ? 'Replaying' : statusLabels[status]}</span>}</div>
              <Feed events={session.events} members={members} open={setDetail} streams={Object.values(streams)} composer={composer} />
            </div>
          )}
        </aside>
      </main>

      {detail && (
        <Modal title={detail.kind === 'request' ? `Prompt to ${actorName(detail.actor, members)}` : detail.title} onClose={() => setDetail(null)} wide>
          <div className="detail-meta"><ActorMark actor={detail.actor} members={members} /><strong>{actorName(detail.actor, members)}</strong><span>{stageLabels[detail.stage]}</span><time>{new Date(detail.time).toLocaleTimeString()}</time></div>
          {detail.kind === 'request' ? <pre className="prompt">{detail.text}</pre> : <Markdown text={detail.text || '(no text)'} />}
        </Modal>
      )}
      {about && (
        <Modal title="How Cohab works" onClose={() => setAbout(false)}>
          <div className="about">
            <p>One model gives you one confident answer. Cohab puts several models from different companies on the same question and makes them earn agreement.</p>
            <ol>
              <li><strong>Brief.</strong> The chair turns your question and material into the criteria that matter.</li>
              <li><strong>Research.</strong> Each model works alone and pitches candidates.</li>
              <li><strong>Cross-examine.</strong> Each model reads every pitch and attacks the weak claims.</li>
              <li><strong>Ballot.</strong> Each model votes in secret and can block. A split triggers one more vote.</li>
              <li><strong>Decision.</strong> Recorded only if the vote passes your rule. Otherwise you see why they disagree, and you decide.</li>
            </ol>
          </div>
        </Modal>
      )}
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
    </div>
  )
}

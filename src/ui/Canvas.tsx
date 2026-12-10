import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { LuCheck, LuFileText, LuMaximize, LuMessagesSquare, LuMinus, LuPlus, LuTriangleAlert, LuVote, LuX } from 'react-icons/lu'
import { shortLabel } from '../engine/providers'
import type { Ballot, Decision, SessionEvent, Snapshot, Stage } from '../engine/types'
import { stageLabels } from '../engine/types'
import { MergeGlyph, ModelMark } from './Marks'

export type Selection = { node: 'brief' | 'model' | 'debate' | 'ballot' | 'decision'; id?: string } | null
export type StepState = 'idle' | 'running' | 'done' | 'failed'
export type Streams = Record<string, { actor: string; text: string }>

const COL = { brief: 0, model: 236, debate: 524, ballot: 718, decision: 976 }
const WIDTH = { brief: 180, model: 228, debate: 150, ballot: 196, decision: 224 }
const TOP = 46
const LANE = 82
const NODE_H = 58
const CHIP_H = 46
const GRAPH_W = COL.decision + WIDTH.decision

export function stepState(session: Snapshot, stage: Stage, actor?: string): StepState {
  const latest = session.events.findLast((event) =>
    event.stage === stage && (!actor || event.actor === actor) && ['request', 'response', 'error', 'result'].includes(event.kind))
  if (!latest) return 'idle'
  if (latest.kind === 'error') return 'failed'
  if (latest.kind === 'request') return ['running', 'pausing', 'paused', 'stopping'].includes(session.status) ? 'running' : 'idle'
  return 'done'
}

export function latestResponse(session: Snapshot, stage: Stage, actor: string): SessionEvent | undefined {
  return session.events.findLast((event) => event.stage === stage && event.actor === actor && event.kind === 'response')
}

export function decisionOf(session: Snapshot) {
  const result = session.events.findLast((event) => event.kind === 'result')
  return { result, decision: result?.data as Decision | undefined }
}

function leanOf(text: string) {
  return [...text.matchAll(/^\W*LEANING\W*:\W*([\w.-]+)/gim)].at(-1)?.[1] ?? ''
}

function StateDot({ state }: { state: StepState }) {
  return (
    <span className={`state-dot ${state}`} aria-label={state}>
      {state === 'done' && <LuCheck size={9} strokeWidth={3.4} />}
      {state === 'failed' && <LuX size={9} strokeWidth={3.4} />}
    </span>
  )
}

function curve(x1: number, y1: number, x2: number, y2: number) {
  const mid = (x2 - x1) * 0.5
  return `M${x1} ${y1} C${x1 + mid} ${y1} ${x2 - mid} ${y2} ${x2} ${y2}`
}

export function Canvas({ session, editable, selection, onSelect, onAdd, onRemove, streams }: {
  session: Snapshot
  editable: boolean
  selection: Selection
  onSelect: (selection: Selection) => void
  onAdd: () => void
  onRemove: (id: string) => void
  streams: Streams
}) {
  const { panelists, chair, rule } = session.panel
  const lanes = panelists.length + (editable && panelists.length < 8 ? 1 : 0)
  const height = TOP + lanes * LANE + 10
  const center = TOP + (panelists.length * LANE) / 2 - 2
  const laneY = (index: number) => TOP + index * LANE + (LANE - NODE_H) / 2
  const chipY = (index: number) => TOP + index * LANE + (LANE - CHIP_H) / 2

  const viewport = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ x: 0, y: 0, k: 1 })
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null)

  const fit = useCallback(() => {
    const element = viewport.current
    if (!element) return
    const { width, height: h } = element.getBoundingClientRect()
    const k = Math.min((width - 48) / GRAPH_W, (h - 40) / height, 1.15)
    setView({ k, x: (width - GRAPH_W * k) / 2, y: Math.max(16, (h - height * k) / 2) })
  }, [height])

  useLayoutEffect(() => { fit() }, [fit])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const observer = new ResizeObserver(() => fit())
    observer.observe(element)
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const box = element.getBoundingClientRect()
      const px = event.clientX - box.left
      const py = event.clientY - box.top
      setView((current) => {
        if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY)) return { ...current, x: current.x - event.deltaX }
        const k = Math.min(1.8, Math.max(0.4, current.k * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0016))))
        return { k, x: px - ((px - current.x) * k) / current.k, y: py - ((py - current.y) * k) / current.k }
      })
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', wheel)
    }
  }, [fit])

  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return
    drag.current = { x: event.clientX, y: event.clientY, vx: view.x, vy: view.y, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true
    setView((current) => ({ ...current, x: start.vx + dx, y: start.vy + dy }))
  }
  function up() {
    if (drag.current && !drag.current.moved) onSelect(null)
    drag.current = null
  }

  const briefState = stepState(session, 'brief')
  const { result, decision } = decisionOf(session)
  const decisionState: StepState = result ? 'done' : session.status === 'blocked' && session.events.at(-1)?.stage === 'decision' ? 'failed'
    : stepState(session, 'decision') === 'running' ? 'running' : 'idle'
  const isSelected = (node: NonNullable<Selection>['node'], id?: string) => selection?.node === node && selection.id === id
  const streamFor = (actor: string, stage: Stage) => Object.entries(streams).find(([key, value]) => value.actor === actor && value.text && key.startsWith(stage === 'ballot' ? 'ballot' : stage === 'brief' ? 'brief' : stage))?.[1].text ?? ''
  const pitchTitle = (id: string) => decision?.pitches[id]?.title ?? id
  const authorOf = (id: string) => panelists.find((member) => id.startsWith(`${member.id}-`))

  const wire = (d: string, from: StepState, to: StepState, color: string, key: string) => (
    <g key={key}>
      <path d={d} className="wire-base" />
      <path d={d} className={`wire ${from === 'done' ? 'lit' : ''} ${to === 'running' ? 'flowing' : ''}`} style={{ stroke: color }} />
    </g>
  )

  return (
    <div className="canvas" ref={viewport} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="graph" style={{ width: GRAPH_W, height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {(['brief', 'model', 'debate', 'ballot', 'decision'] as const).map((column) => (
          <div key={column} className="column-label" style={{ left: COL[column], width: WIDTH[column] }}>
            {column === 'model' ? 'Research' : stageLabels[column === 'brief' ? 'brief' : column]}
          </div>
        ))}
        <div className="debate-table" style={{ left: COL.debate - 14, top: TOP + 4, width: WIDTH.debate + 28, height: panelists.length * LANE - 8 }}>
          <span>Shared table</span>
        </div>
        <svg className="wires" width={GRAPH_W} height={height} aria-hidden="true">
          {panelists.map((member, index) => {
            const mid = laneY(index) + NODE_H / 2
            const research = stepState(session, 'research', member.id)
            const debate = stepState(session, 'debate', member.id)
            const ballot = stepState(session, 'ballot', member.id)
            return [
              wire(curve(COL.brief + WIDTH.brief, center + NODE_H / 2 - 4, COL.model, mid), briefState, research, member.color, `a${member.id}`),
              wire(`M${COL.model + WIDTH.model} ${mid} H${COL.debate}`, research, debate, member.color, `b${member.id}`),
              wire(`M${COL.debate + WIDTH.debate} ${mid} H${COL.ballot}`, debate, ballot, member.color, `c${member.id}`),
              wire(curve(COL.ballot + WIDTH.ballot, mid, COL.decision, center + NODE_H / 2 - 4), ballot, decisionState, member.color, `d${member.id}`),
            ]
          })}
          {panelists.length > 1 && <path className="table-spine" d={`M${COL.debate + WIDTH.debate / 2} ${chipY(0) + CHIP_H} V${chipY(panelists.length - 1)}`} />}
        </svg>

        <button className={`node brief-node ${briefState} ${isSelected('brief') ? 'selected' : ''}`} style={{ left: COL.brief, top: center - 4, width: WIDTH.brief }} onClick={() => onSelect({ node: 'brief' })}>
          <span className="node-glyph"><LuFileText size={14} /></span>
          <span className="node-text"><strong>Brief</strong><small>{session.brief.title || session.brief.question || 'Add the question'}</small></span>
          <StateDot state={briefState} />
          <span className="port out" />
        </button>

        {panelists.map((member, index) => {
          const research = stepState(session, 'research', member.id)
          const debate = stepState(session, 'debate', member.id)
          const ballot = stepState(session, 'ballot', member.id)
          const live = streamFor(member.id, 'research') || streamFor(member.id, 'debate') || streamFor(member.id, 'ballot') || streamFor(member.id, 'brief')
          const lean = leanOf(latestResponse(session, 'debate', member.id)?.text ?? '')
          const vote = latestResponse(session, 'ballot', member.id)?.data as Ballot | undefined
          const voteAuthor = vote ? authorOf(vote.choice) : undefined
          return (
            <div key={member.id} className="lane">
              <button className={`node model-node ${research} ${isSelected('model', member.id) ? 'selected' : ''}`} style={{ left: COL.model, top: laneY(index), width: WIDTH.model, ['--lane' as string]: member.color }} onClick={() => onSelect({ node: 'model', id: member.id })}>
                <span className="port in" />
                <ModelMark member={member} size={26} />
                <span className="node-text">
                  <strong>{member.name}{member.id === chair && <em className="chair">Chair</em>}</strong>
                  <small className="mono">{live ? `writing · ${live.length.toLocaleString()} chars` : `${shortLabel(member.provider)} · ${member.model}`}</small>
                </span>
                <StateDot state={research} />
                <span className="port out" />
                {editable && panelists.length > 2 && (
                  <span role="button" tabIndex={0} className="node-remove" aria-label={`Remove ${member.name}`} title="Remove"
                    onClick={(event) => { event.stopPropagation(); onRemove(member.id) }}
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.stopPropagation(); onRemove(member.id) } }}><LuX size={11} /></span>
                )}
              </button>
              <button className={`node chip ${debate} ${isSelected('debate', member.id) ? 'selected' : ''}`} style={{ left: COL.debate, top: chipY(index), width: WIDTH.debate, ['--lane' as string]: member.color }} onClick={() => onSelect({ node: 'debate', id: member.id })}>
                <span className="port in" />
                <LuMessagesSquare size={13} className="chip-icon" />
                <span className="node-text"><strong>Cross-exam</strong><small className="mono">{lean ? `leans ${lean}` : debate === 'running' ? 'reading every pitch' : debate === 'done' ? 'challenged peers' : 'after research'}</small></span>
                <StateDot state={debate} />
                <span className="port out" />
              </button>
              <button className={`node chip ballot-chip ${ballot} ${vote?.blocker ? 'blocked' : ''} ${isSelected('ballot', member.id) ? 'selected' : ''}`} style={{ left: COL.ballot, top: chipY(index), width: WIDTH.ballot, ['--lane' as string]: member.color }} onClick={() => onSelect({ node: 'ballot', id: member.id })}>
                <span className="port in" />
                <LuVote size={13} className="chip-icon" />
                <span className="node-text"><strong>{vote ? pitchTitle(vote.choice) : 'Ballot'}</strong>
                  <small className="mono">{vote ? <>{voteAuthor && <i className="vote-dot" style={{ background: voteAuthor.color }} />}{vote.choice}{vote.blocker && ' · blocker'}</> : 'secret until cast'}</small></span>
                {vote?.blocker ? <LuTriangleAlert size={13} className="blocker-icon" /> : <StateDot state={ballot} />}
                <span className="port out" />
              </button>
            </div>
          )
        })}

        {editable && panelists.length < 8 && (
          <button className="node add-node" style={{ left: COL.model, top: laneY(panelists.length) + 6, width: WIDTH.model }} onClick={onAdd}>
            <LuPlus size={14} /> Add a model
          </button>
        )}

        <button className={`node decision-node ${decisionState} ${result?.status ?? ''} ${isSelected('decision') ? 'selected' : ''}`} style={{ left: COL.decision, top: center - 4, width: WIDTH.decision }} onClick={() => onSelect({ node: 'decision' })}>
          <span className="port in" />
          <span className="node-glyph"><MergeGlyph size={14} /></span>
          <span className="node-text">
            <strong>{result ? (result.status === 'split' ? 'Split vote' : result.title) : 'Decision'}</strong>
            <small>{result ? (result.status === 'agreed' ? `${rule === 'unanimous' ? 'Unanimous' : 'Majority'} vote` : result.status === 'decided' ? 'Your call' : 'Needs your call') : `${rule === 'unanimous' ? 'Unanimous' : 'Majority'} · no blockers`}</small>
          </span>
          <StateDot state={decisionState} />
        </button>
      </div>

      <div className="canvas-tools" onPointerDown={(event) => event.stopPropagation()}>
        <button aria-label="Zoom out" title="Zoom out" onClick={() => setView((v) => ({ ...v, k: Math.max(0.4, v.k / 1.15) }))}><LuMinus size={13} /></button>
        <span>{Math.round(view.k * 100)}%</span>
        <button aria-label="Zoom in" title="Zoom in" onClick={() => setView((v) => ({ ...v, k: Math.min(1.8, v.k * 1.15) }))}><LuPlus size={13} /></button>
        <button aria-label="Fit to view" title="Fit to view" onClick={fit}><LuMaximize size={13} /></button>
      </div>
    </div>
  )
}

import { Fragment, useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Panelist, SessionEvent } from '../engine/types'
import { stageLabels } from '../engine/types'
import { ModelMark, PanelMark, YouMark } from './Marks'

export function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => {
        if (!href || !/^https?:\/\//i.test(href)) return <span>{children}</span>
        return <a href={href} target="_blank" rel="noreferrer">{children}</a>
      } }}>{text}</ReactMarkdown>
    </div>
  )
}

export function ActorMark({ actor, members, size = 20 }: { actor: string; members: Panelist[]; size?: number }) {
  if (actor === 'you') return <YouMark size={size} />
  const member = members.find((item) => item.id === actor)
  return member ? <ModelMark member={member} size={size} /> : <PanelMark size={size} />
}

export const actorName = (actor: string, members: Panelist[]) =>
  actor === 'you' ? 'You' : members.find((item) => item.id === actor)?.name ?? 'Cohab'

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })

function plain(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[#*_`>|]/g, '').replace(/\s+/g, ' ').trim()
}

function Message({ event, members, expanded, toggle, open }: {
  event: SessionEvent; members: Panelist[]; expanded: boolean; toggle: () => void; open: (event: SessionEvent) => void
}) {
  const isPrompt = event.kind === 'request'
  const label = event.kind === 'activity' ? event.title : isPrompt ? 'Prompt' : event.title
  return (
    <div className={`msg ${event.kind} ${expanded ? 'expanded' : ''}`}>
      <ActorMark actor={event.actor} members={members} />
      <div className="msg-main">
        <div className="msg-head">
          <strong>{actorName(event.actor, members)}</strong>
          <span>{label}</span>
          <time dateTime={event.time}>{clock.format(new Date(event.time))}</time>
        </div>
        {expanded && !isPrompt
          ? <div className="msg-full"><Markdown text={event.text} /></div>
          : <button className="msg-body" onClick={isPrompt ? () => open(event) : toggle}>{plain(event.text) || 'No text'}</button>}
        {expanded && <button className="msg-less" onClick={toggle}>Show less</button>}
      </div>
    </div>
  )
}

/** The session as one readable thread, oldest first, grouped by stage. */
export function Feed({ events, members, open, streams, composer }: {
  events: SessionEvent[]
  members: Panelist[]
  open: (event: SessionEvent) => void
  streams: { actor: string; text: string }[]
  composer?: React.ReactNode
}) {
  const [prompts, setPrompts] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const shown = events.filter((event) =>
    (prompts || event.kind !== 'request') && event.kind !== 'stream' &&
    (event.kind !== 'status' || (!!event.text && event.status !== 'running')))
  const live = streams.filter((stream) => stream.text)

  useEffect(() => {
    const element = list.current
    if (element && pinned.current) element.scrollTop = element.scrollHeight
  }, [shown.length, live.map((stream) => stream.text.length).join()])

  return (
    <div className="thread">
      <div className="thread-list" ref={list} onScroll={(event) => {
        const element = event.currentTarget
        pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60
      }}>
        {shown.map((event, index) => (
          <Fragment key={event.id}>
            {(index === 0 || shown[index - 1].stage !== event.stage) && <div className="thread-stage">{stageLabels[event.stage]}</div>}
            {event.kind === 'status' || event.kind === 'error'
              ? <div className={`thread-note ${event.kind}`}><span>{event.kind === 'error' ? `${actorName(event.actor, members)}: ` : ''}{event.kind === 'error' ? event.text : event.title}</span></div>
              : <Message event={event} members={members} expanded={expanded === event.id} toggle={() => setExpanded(expanded === event.id ? null : event.id)} open={open} />}
          </Fragment>
        ))}
        {live.map((stream) => (
          <div key={stream.actor} className="msg live">
            <ActorMark actor={stream.actor} members={members} />
            <div className="msg-main">
              <div className="msg-head"><strong>{actorName(stream.actor, members)}</strong><span className="typing"><i /><i /><i /></span></div>
              <p className="msg-stream">{stream.text.slice(-320)}</p>
            </div>
          </div>
        ))}
        {!shown.length && !live.length && <p className="thread-empty">Replies will appear here as each model answers.</p>}
      </div>
      {composer}
      <div className="thread-foot">
        <button className={prompts ? 'on' : ''} onClick={() => setPrompts(!prompts)}>{prompts ? 'Hide prompts' : 'Show prompts'}</button>
      </div>
    </div>
  )
}

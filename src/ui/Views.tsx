import { useMemo, useState } from 'react'
import { LuArrowUpRight, LuChevronRight, LuLink } from 'react-icons/lu'
import type { Claim, SessionEvent, Snapshot } from '../engine/types'
import { decisionOf } from './Canvas'
import { ActorMark, actorName, Markdown } from './Feed'
import { MergeGlyph, ModelMark } from './Marks'

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function DecisionView({ session, decide, busy }: { session: Snapshot; decide: (choice: string, reason: string) => void; busy: boolean }) {
  const { result, decision } = decisionOf(session)
  const members = session.panel.panelists
  const candidates = useMemo(() => {
    if (!decision) return []
    return Object.entries(decision.pitches).map(([id, pitch]) => ({
      id, pitch, votes: members.filter((member) => decision.ballots[member.id]?.choice === id),
      author: members.find((member) => pitch.author === member.id || id.startsWith(`${member.id}-`)),
    })).sort((a, b) => b.votes.length - a.votes.length)
  }, [decision, members])
  const [choice, setChoice] = useState('')
  const [reason, setReason] = useState('')
  const [openVote, setOpenVote] = useState<string | null>(null)

  if (!result || !decision) {
    return <div className="view-empty"><MergeGlyph size={18} /><h2>No decision yet</h2><p>It appears here once every model has voted.</p></div>
  }
  const voters = members.filter((member) => decision.ballots[member.id])
  const winner = decision.choice ? candidates.find((item) => item.id === decision.choice) : undefined
  const blockers = voters.filter((member) => decision.ballots[member.id].blocker).length
  const summary = result.status === 'split'
    ? `${count(voters.length, 'model')} voted, and no candidate reached the ${session.panel.rule === 'unanimous' ? 'unanimous' : 'majority'} rule.`
    : result.status === 'decided'
      ? `Your call after a split vote. ${winner ? `${count(winner.votes.length, 'model')} of ${voters.length} had voted for it.` : ''}`
      : `${winner?.votes.length ?? voters.length} of ${voters.length} models voted for this${blockers ? '' : ', with no blockers'}.`
  const canDecide = session.mode === 'live' && result.status === 'split' && session.status === 'split'

  return (
    <article className="doc">
      <header className="doc-head">
        <p className="eyebrow">Decision</p>
        <h1>{result.status === 'split' ? 'The models did not agree' : result.title}</h1>
        <p className="doc-sub">{summary}</p>
      </header>

      <section className="doc-section">
        <h2>Votes</h2>
        <div className="rows">
          {voters.map((member) => {
            const ballot = decision.ballots[member.id]
            const isOpen = openVote === member.id
            return (
              <div key={member.id} className={`row-item ${isOpen ? 'open' : ''}`}>
                <button className="row" onClick={() => setOpenVote(isOpen ? null : member.id)} aria-expanded={isOpen}>
                  <ModelMark member={member} />
                  <span className="row-name">{member.name}</span>
                  <span className="row-main">{decision.pitches[ballot.choice]?.title ?? ballot.choice}</span>
                  {ballot.blocker && <span className="row-flag">blocker</span>}
                  <LuChevronRight size={14} className="row-chevron" />
                </button>
                {isOpen && (
                  <div className="row-detail">
                    <p>{ballot.reason}</p>
                    {ballot.blocker && <p><strong>Blocker.</strong> {ballot.blocker}</p>}
                    {ballot.backup && <p className="muted">Second choice: {decision.pitches[ballot.backup]?.title ?? ballot.backup}</p>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {canDecide && (
        <section className="doc-section">
          <h2>Your call</h2>
          <form className="call" onSubmit={(event) => { event.preventDefault(); if (choice) decide(choice, reason) }}>
            {candidates.map(({ id, pitch, votes }) => (
              <label key={id} className={`call-option ${choice === id ? 'active' : ''}`}>
                <input type="radio" name="call" value={id} checked={choice === id} onChange={() => setChoice(id)} />
                <span>{pitch.title}</span>
                <small>{count(votes.length, 'vote')}</small>
              </label>
            ))}
            <textarea rows={2} maxLength={2000} placeholder="Why (optional)" value={reason} onChange={(event) => setReason(event.target.value)} />
            <button className="primary-button" disabled={!choice || busy}>Record my call</button>
          </form>
        </section>
      )}

      <section className="doc-section">
        <h2>Candidates</h2>
        <div className="rows">
          {candidates.map(({ id, pitch, votes, author }) => (
            <details key={id} className="row-item">
              <summary className="row">
                {author ? <ModelMark member={author} /> : <span className="mark" />}
                <span className="row-main">{pitch.title}</span>
                <span className="row-meta">{count(votes.length, 'vote')}</span>
                <LuChevronRight size={14} className="row-chevron" />
              </summary>
              <div className="row-detail"><p className="muted">Proposed by {author?.name ?? 'a panelist'}</p><Markdown text={pitch.pitch} /></div>
            </details>
          ))}
        </div>
      </section>

      <section className="doc-section">
        <h2>{result.status === 'split' ? 'Where they disagree' : 'Decision record'}</h2>
        <Markdown text={result.text} />
      </section>
    </article>
  )
}

function claimsOf(event: SessionEvent): Claim[] {
  const claims = (event.data as { claims?: unknown } | undefined)?.claims
  return Array.isArray(claims) ? claims.filter((item): item is Claim => !!item && typeof item === 'object' && typeof (item as Claim).claim === 'string') : []
}

export function SourcesView({ session, open }: { session: Snapshot; open: (event: SessionEvent) => void }) {
  const members = session.panel.panelists
  const { sources, inferences } = useMemo(() => {
    const found = new Map<string, { url: string; event: SessionEvent; claims: { claim: Claim; event: SessionEvent }[] }>()
    const loose: { claim: Claim; event: SessionEvent }[] = []
    const add = (raw: string, event: SessionEvent) => {
      const url = raw.trim().replace(/[.,;:!?)]+$/, '')
      try { if (!new URL(url).host) return null } catch { return null }
      if (!found.has(url)) found.set(url, { url, event, claims: [] })
      return found.get(url)!
    }
    for (const event of session.events) {
      if (event.kind !== 'response') continue
      for (const claim of claimsOf(event)) {
        const entry = claim.url ? add(claim.url, event) : null
        if (entry) entry.claims.push({ claim, event })
        else loose.push({ claim, event })
      }
    }
    for (const event of session.events) {
      if (event.kind !== 'response' && event.kind !== 'activity') continue
      for (const match of event.text.matchAll(/https?:\/\/[^\s<>()[\]"`]+/g)) add(match[0], event)
    }
    return { sources: [...found.values()].sort((a, b) => b.claims.length - a.claims.length), inferences: loose }
  }, [session.events])

  if (!sources.length && !inferences.length) {
    return <div className="view-empty"><LuLink size={18} /><h2>No sources yet</h2><p>{session.mode === 'replay' ? 'This recorded run had web research turned off.' : 'Links appear here as models cite them.'}</p></div>
  }
  const claim = ({ claim, event }: { claim: Claim; event: SessionEvent }, index: number) => (
    <button key={index} className="claim" onClick={() => open(event)}>
      <span className="claim-text">{claim.claim}</span>
      <span className="claim-meta">{claim.kind === 'verified' ? 'Checked' : 'Inference'} · {actorName(event.actor, members)}</span>
    </button>
  )
  return (
    <article className="doc">
      <header className="doc-head"><p className="eyebrow">Sources</p><h1>{count(sources.length, 'link')} cited</h1><p className="doc-sub">Claims marked Inference had no source the model actually opened.</p></header>
      <div className="rows">
        {sources.map(({ url, event, claims }) => (
          <div key={url} className="row-item">
            <a className="row" href={url} target="_blank" rel="noreferrer">
              <ActorMark actor={event.actor} members={members} />
              <span className="row-main">{new URL(url).hostname}<small>{url}</small></span>
              <LuArrowUpRight size={14} className="row-chevron" />
            </a>
            {claims.length > 0 && <div className="row-detail claims">{claims.map(claim)}</div>}
          </div>
        ))}
      </div>
      {inferences.length > 0 && <section className="doc-section"><h2>Inferences</h2><div className="claims">{inferences.map(claim)}</div></section>}
    </article>
  )
}

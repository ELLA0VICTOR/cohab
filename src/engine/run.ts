import { complete, presetFor } from './providers'
import {
  ballotPrompt, ballotText, briefPrompt, debatePrompt, decodeBallot, decodeResearch, groundRules, json, leaning,
  parseObject, recordPrompt, researchPrompt, researchText,
} from './prompts'
import type { Research } from './prompts'
import type { Ballot, Panelist, Pitch, SessionEvent, Snapshot, Stage, Status } from './types'

export type RunHooks = {
  emit: (event: SessionEvent) => void
  stream: (key: string, actor: string, text: string) => void
  keyFor: (member: Panelist) => string
}

class RoundFailed extends Error {}
class Stopped extends Error {}

type AskOptions<T> = {
  search?: boolean
  decode?: (raw: string) => T
  display?: (value: T) => string
}

/**
 * Runs one panel session in the browser. Every reply is stored as an event with a stable key,
 * so resuming a stopped or failed session replays finished replies and retries only the rest.
 */
export class PanelRun {
  private events: SessionEvent[]
  private replies = new Map<string, SessionEvent>()
  private abort = new AbortController()
  private pauseRequested = false
  private release: ((note: string) => void) | null = null
  private snapshot: Snapshot
  private hooks: RunHooks

  constructor(snapshot: Snapshot, hooks: RunHooks) {
    this.snapshot = snapshot
    this.hooks = hooks
    this.events = [...snapshot.events]
    for (const event of this.events) if (event.kind === 'response' && event.key) this.replies.set(event.key, event)
  }

  requestPause() { this.pauseRequested = true }
  stop() {
    this.abort.abort()
    this.release?.('')
  }
  resume(note: string) {
    this.release?.(note)
  }

  private get panel() { return this.snapshot.panel }
  private member(id: string) { return this.panel.panelists.find((member) => member.id === id)! }
  private get chair() { return this.member(this.panel.chair) ?? this.panel.panelists[0] }

  private emit(kind: SessionEvent['kind'], stage: Stage, title: string, fields: Partial<SessionEvent> = {}) {
    const event: SessionEvent = { id: this.events.length + 1, time: new Date().toISOString(), kind, stage, actor: 'panel', title, text: '', ...fields }
    this.events.push(event)
    this.hooks.emit(event)
    return event
  }

  private status(stage: Stage, title: string, status: Status, text = '', checkpoint?: string) {
    this.emit('status', stage, title, { status, text, checkpoint })
  }

  private steering() {
    return this.events.filter((event) => event.kind === 'note' && event.text && !event.choice).map((event) => event.text).join('\n')
  }

  private async checkpoint(stage: Stage, key: string, title: string, { required = false, text = 'Add a constraint or challenge a claim, then continue.' } = {}) {
    if (this.abort.signal.aborted) throw new Stopped()
    const approved = this.events.some((event) => event.kind === 'note' && event.checkpoint === key)
    if (!this.pauseRequested && (!required || approved)) return
    this.pauseRequested = false
    this.status(stage, title, 'paused', text, key)
    const note = await new Promise<string>((resolve) => { this.release = resolve })
    this.release = null
    if (this.abort.signal.aborted) throw new Stopped()
    this.emit('note', stage, note ? 'Steering added' : 'Continued', { actor: 'you', text: note, checkpoint: key })
    this.status(stage, 'Panel is running', 'running')
  }

  private async ask<T = string>(key: string, stage: Stage, member: Panelist, title: string, prompt: string, options: AskOptions<T> = {}): Promise<T> {
    const cached = this.replies.get(key)
    if (cached) return cached.data as T
    if (this.abort.signal.aborted) throw new Stopped()
    const preset = presetFor(member.provider)
    const search = !!options.search && preset.kind === 'cli'
    this.emit('request', stage, title, { actor: member.id, text: prompt, key })
    const call = (text: string) => complete({
      panelist: member, prompt: text, key: this.hooks.keyFor(member), search, signal: this.abort.signal,
      onText: (total) => this.hooks.stream(key, member.id, total),
      onActivity: (label, detail) => this.emit('activity', stage, label, { actor: member.id, text: detail, key }),
    })
    let raw = ''
    let data: T
    try {
      raw = await call(prompt)
      if (options.decode) {
        try {
          data = options.decode(raw)
        } catch (problem) {
          const repair = `${prompt}\n\nYour previous reply could not be used (${(problem as Error).message}). It follows. Return only the requested JSON object with every required key and exact candidate IDs.\n${raw.slice(0, 12000)}`
          this.emit('request', stage, 'Repair reply format', { actor: member.id, text: repair, key })
          raw = await call(repair)
          data = options.decode(raw)
        }
      } else {
        data = raw.trim() as T
        if (!raw.trim()) throw new Error('The model returned an empty reply.')
      }
    } catch (error) {
      this.hooks.stream(key, member.id, '')
      if (this.abort.signal.aborted) throw new Stopped()
      this.emit('error', stage, `${member.name} could not finish`, { actor: member.id, key, text: (error as Error).message })
      throw new RoundFailed()
    }
    this.hooks.stream(key, member.id, '')
    const event = this.emit('response', stage, title, {
      actor: member.id, key, data, text: options.display ? options.display(data) : String(data),
    })
    this.replies.set(key, event)
    return data
  }

  private async parallel<T>(job: (member: Panelist) => Promise<T>) {
    const members = this.panel.panelists
    const settled = await Promise.allSettled(members.map(job))
    if (this.abort.signal.aborted) throw new Stopped()
    const failed = settled.find((result) => result.status === 'rejected')
    if (failed) throw (failed as PromiseRejectedResult).reason
    return Object.fromEntries(members.map((member, index) => [member.id, (settled[index] as PromiseFulfilledResult<T>).value])) as Record<string, T>
  }

  async run() {
    try {
      this.status(this.events.at(-1)?.stage ?? 'brief', 'Panel is running', 'running')
      await this.session()
    } catch (error) {
      if (error instanceof Stopped || this.abort.signal.aborted) this.status(this.events.at(-1)?.stage ?? 'brief', 'Session stopped', 'stopped')
      else if (error instanceof RoundFailed) this.status(this.events.at(-1)?.stage ?? 'brief', 'A model needs attention', 'blocked', 'Finished replies are saved. Fix the model or key, then resume to retry only the unfinished calls.')
      else this.status(this.events.at(-1)?.stage ?? 'brief', 'The session hit an error', 'blocked', (error as Error).message)
    }
  }

  private async session() {
    const { panel, brief } = this.snapshot
    const rules = groundRules(brief, panel)
    const chair = this.chair

    const intake = await this.ask('brief', 'brief', chair, 'Session brief', briefPrompt(rules, chair, panel, true), {
      search: true,
      decode: (raw) => {
        const value = parseObject(raw)
        if (typeof value.brief !== 'string' || !value.brief.trim()) throw new Error('brief is required')
        return { brief: value.brief, blockers: Array.isArray(value.blockers) ? value.blockers.map(String).filter(Boolean) : [] }
      },
      display: (value) => value.blockers.length ? `${value.brief}\n\n**Needs your decision**\n${value.blockers.map((item) => `- ${item}`).join('\n')}` : value.brief,
    })
    if (intake.blockers.length) {
      await this.checkpoint('brief', 'after-brief', 'The brief found conflicts', { required: true, text: `Settle these before research, or stop:\n${intake.blockers.map((item) => `- ${item}`).join('\n')}` })
    } else await this.checkpoint('brief', 'after-brief', 'Paused after the brief')

    const count = panel.ideasEach
    const research = await this.parallel((member) => this.ask<Research>(`research:${member.id}`, 'research', member, 'Independent research and pitches',
      researchPrompt(rules, intake.brief, member, count, this.steering(), presetFor(member.provider).kind === 'cli'),
      { search: true, decode: (raw) => decodeResearch(raw, count), display: researchText }))
    const pitches: Record<string, Pitch> = {}
    for (const member of panel.panelists) {
      research[member.id].ideas.forEach((idea, index) => { pitches[`${member.id}-${index + 1}`] = { ...idea, author: member.id } })
    }
    const ids = Object.keys(pitches)
    await this.checkpoint('research', 'after-research', 'Paused after research')

    const evidence = Object.fromEntries(panel.panelists.map((member) => [member.name, research[member.id].summary +
      (research[member.id].claims.length ? '\nClaims:\n' + research[member.id].claims.map((item) => `- [${item.kind}] ${item.claim}${item.url ? ` (${item.url})` : ''}`).join('\n') : '')]))
    const slate = `${rules}\n\nChair's brief:\n${intake.brief}\n\nResearch findings:\n${json(evidence)}\n\nCandidates (ID: pitch):\n${json(pitches)}`

    let critiques: Record<string, string> = {}
    for (let round = 1; round <= panel.debateRounds; round++) {
      const earlier = round > 1 ? json(Object.fromEntries(panel.panelists.map((member) => [member.name, critiques[member.id]]))) : ''
      const steering = this.steering()
      critiques = await this.parallel((member) => this.ask(`debate:${round}:${member.id}`, 'debate', member,
        panel.debateRounds > 1 ? `Cross-examination, round ${round}` : 'Cross-examination',
        debatePrompt(slate, member, ids, steering, earlier)))
    }
    const leans = Object.fromEntries(panel.panelists.map((member) => [member.id, leaning(critiques[member.id], ids)]))
    if (!this.replies.has('leans')) this.emit('response', 'debate', 'Where the panel leans', {
      key: 'leans', data: leans,
      text: panel.panelists.map((member) => `- **${member.name}:** ${leans[member.id] ? `${pitches[leans[member.id]].title} (\`${leans[member.id]}\`)` : 'no clear lean'}`).join('\n'),
    })
    await this.checkpoint('debate', 'before-ballot', 'Ready for your review', { required: panel.review, text: 'Every panelist has cross-examined the shortlist. Steer the vote or continue.' })

    const debate = `${slate}\n\nCross-examination:\n${json(Object.fromEntries(panel.panelists.map((member) => [member.name, critiques[member.id]])))}`
    const context = () => `${debate}\n\nUser steering: ${this.steering() || 'None'}`
    let ballots: Record<string, Ballot> = {}
    let previous = ''
    const rounds = panel.revote ? 2 : 1
    let verdict: string | null = null
    for (let round = 1; round <= rounds; round++) {
      const ctx = context()
      ballots = await this.parallel((member) => this.ask(`ballot:${round}:${member.id}`, 'ballot', member,
        round > 1 ? 'Ballot after seeing the split' : 'Independent ballot',
        ballotPrompt(ctx, member, ids, previous),
        { decode: (raw) => decodeBallot(raw, ids), display: (value) => ballotText(value, pitches) }))
      verdict = this.verdict(ballots)
      if (verdict) break
      previous = json(Object.fromEntries(panel.panelists.map((member) => [member.name, ballots[member.id]])))
      if (round < rounds && !this.events.some((event) => event.key === `split-notice:${round}`)) this.emit('response', 'ballot', 'Split vote, one more round', { key: `split-notice:${round}`, text: 'The ballots split, so every panelist sees the others\' reasons and votes once more. Votes may change only for evidence.' })
    }

    const votes = json(Object.fromEntries(panel.panelists.map((member) => [member.name, ballots[member.id]])))
    if (verdict) {
      await this.checkpoint('decision', 'before-record', 'Paused before the record')
      const record = await this.ask('record', 'decision', chair, 'Decision record', recordPrompt(context(), chair, verdict, votes, 'agreed'))
      this.emit('result', 'decision', pitches[verdict].title, { status: 'agreed', text: record, data: { choice: verdict, ballots, pitches } })
      return
    }
    if (!this.events.some((event) => event.kind === 'result' && event.status === 'split')) {
      let summary = 'Review the separate ballots and blockers, then make the call.'
      try {
        summary = await this.ask('split', 'decision', chair, 'Where the panel disagrees', recordPrompt(context(), chair, '', votes, 'split'))
      } catch (error) {
        if (error instanceof Stopped) throw error
      }
      this.emit('result', 'decision', 'The panel is split', { status: 'split', text: summary, data: { ballots, pitches } })
    }
    const call = this.events.findLast((event) => event.kind === 'note' && event.choice)
    if (!call?.choice || !pitches[call.choice]) return
    const record = await this.ask(`call:${call.choice}`, 'decision', chair, 'Decision record for your call', recordPrompt(context(), chair, call.choice, votes, 'decided', call.text))
    this.emit('result', 'decision', pitches[call.choice].title, { status: 'decided', text: record, data: { choice: call.choice, ballots, pitches, decidedBy: 'you' } })
  }

  private verdict(ballots: Record<string, Ballot>) {
    const list = Object.values(ballots)
    const tally = new Map<string, Ballot[]>()
    for (const ballot of list) tally.set(ballot.choice, [...(tally.get(ballot.choice) ?? []), ballot])
    const [top, backers] = [...tally.entries()].sort((a, b) => b[1].length - a[1].length)[0]
    if (backers.some((ballot) => ballot.blocker)) return null
    if (this.panel.rule === 'unanimous') return backers.length === list.length ? top : null
    return backers.length * 2 > list.length ? top : null
  }
}

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  BrainCircuit,
  Copy,
  Download,
  Globe,
  Layers,
  PlugZap,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Unplug,
  X,
} from 'lucide-react'
import { roleClearance, roleMeta, type TeamRole } from '../data/roles'
import {
  askNexora,
  buildKnowledgePack,
  checkNexoraHealth,
  flushNexoraOutbox,
  getNexoraOutbox,
  type NexoraEvent,
  type NexoraSceneAction,
  publishKnowledgePackToNexora,
  subscribeNexoraOutbox,
  type KnowledgeCitation,
} from '../lib/nexora'
import { useTenant, nexoraUrl, setNexoraUrl } from '../lib/tenant'
import { useProjectStore } from '../store/useProjectStore'

interface ChatMessage {
  id: string
  author: 'user' | 'nexora'
  text: string
  citations?: KnowledgeCitation[]
  source?: 'nexora' | 'local'
  notice?: string
  scene?: NexoraSceneAction
}

const PUBLIC_SUGGESTIONS = [
  'How many shops are left on each floor?',
  'What is the building configuration?',
  'Which office units are publicly available?',
  'What is the price of the 520 sq ft apartment?',
  'What is the latest construction progress?',
  'What is still pending from the developer?',
]

const TEAM_SUGGESTIONS = [
  'How many shops are left on each floor?',
  'How many residences are left on each floor?',
  'Which units are hidden from public view?',
  'What is the sales pipeline summary?',
  'What is the latest construction update?',
  'Which floors are complete?',
]

const EXEC_SUGGESTIONS = [
  'Show the lead register',
  'What is the sales pipeline summary?',
  'Show CRM sync activity',
  'What construction updates are internal only?',
]

function uid() {
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function NexoraModal({ onClose }: { onClose: () => void }) {
  const units = useProjectStore((state) => state.units)
  const leads = useProjectStore((state) => state.leads)
  const syncLog = useProjectStore((state) => state.syncLog)
  const siteUpdates = useProjectStore((state) => state.siteUpdates)
  const floorProgress = useProjectStore((state) => state.floorProgress)
  const teamMode = useProjectStore((state) => state.teamMode)
  const role = useProjectStore((state) => state.role)
  const effectiveRole: TeamRole | 'public' = teamMode ? role : 'public'
  const clearance = roleClearance(effectiveRole)
  const tenant = useTenant()

  const input = useMemo(
    () => ({ units, leads, syncLog, siteUpdates, floorProgress }),
    [units, leads, syncLog, siteUpdates, floorProgress],
  )

  const suggestions =
    clearance === 'executive' ? EXEC_SUGGESTIONS : clearance === 'team' ? TEAM_SUGGESTIONS : PUBLIC_SUGGESTIONS

  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const revealAvailability = useProjectStore((state) => state.revealAvailability)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      author: 'nexora',
      text: 'I answer only from this project’s knowledge pack and cite the section I used. Visitors get public facts; the team gets internal inventory and progress; Director and CEO also get the confidential lead register. If the answer is not in the pack, I say so instead of guessing.',
    },
  ])

  const [urlDraft, setUrlDraft] = useState(nexoraUrl())
  const [online, setOnline] = useState<boolean | null>(null)
  const [packNote, setPackNote] = useState<string | null>(null)
  const [packBusy, setPackBusy] = useState(false)
  const [flushNote, setFlushNote] = useState<string | null>(null)
  const [outbox, setOutbox] = useState<NexoraEvent[]>(() => [...getNexoraOutbox()])
  const chatEndRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, asking])

  useEffect(() => subscribeNexoraOutbox(() => setOutbox([...getNexoraOutbox()])), [])

  useEffect(() => {
    let cancelled = false
    if (!urlDraft) {
      setOnline(null)
      return
    }
    checkNexoraHealth(urlDraft).then((ok) => {
      if (!cancelled) setOnline(ok)
    })
    return () => {
      cancelled = true
    }
  }, [urlDraft])

  const send = async (text: string) => {
    const clean = text.trim()
    if (!clean || asking) return
    setMessages((list) => [...list, { id: uid(), author: 'user', text: clean }])
    setQuestion('')
    setAsking(true)
    const answer = await askNexora({ ...input, role: effectiveRole }, clean, effectiveRole)
    setMessages((list) => [
      ...list,
      {
        id: uid(),
        author: 'nexora',
        text: answer.answer,
        citations: answer.citations,
        source: answer.source,
        notice: answer.notice,
        scene: answer.scene,
      },
    ])
    setAsking(false)
    // Answering a stock question also opens the building: the tower switches to
    // X-ray and the levels holding the stock stay solid with their units lit.
    if (answer.scene?.kind === 'reveal') {
      // Open the building behind the chat: the X-ray and stock board appear at
      // once, so closing the chat lands on the lit tower.
      revealAvailability({
        zone: answer.scene.zone,
        label: answer.scene.label,
        availableOnly: answer.scene.availableOnly,
        floorIds: answer.scene.floorIds,
      })
    }
  }

  const connect = () => {
    const clean = urlDraft.trim().replace(/\/$/, '')
    setNexoraUrl(clean)
    setUrlDraft(clean)
    if (!clean) setOnline(null)
  }

  const publish = async () => {
    if (packBusy) return
    setPackBusy(true)
    setPackNote(null)
    const result = await publishKnowledgePackToNexora(input)
    setPackBusy(false)
    setPackNote(result.message)
    if (result.ok) setOnline(true)
  }

  const downloadPack = () => {
    const markdown = buildKnowledgePack(input)
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `nexora-${tenant.id}-knowledge-pack-${new Date().toISOString().slice(0, 10)}.md`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setPackNote('Knowledge pack downloaded. Drop it into Nexora ingestion or keep it as a portable snapshot.')
  }

  const copyPack = async () => {
    try {
      await navigator.clipboard.writeText(buildKnowledgePack(input))
      setPackNote('Knowledge pack copied to clipboard.')
    } catch {
      setPackNote('Clipboard not available in this browser — use Download instead.')
    }
  }

  const flush = async () => {
    const result = await flushNexoraOutbox()
    setFlushNote(
      result.pending === 0
        ? 'All events delivered to Nexora.'
        : `${result.delivered} delivered · ${result.pending} waiting for a Nexora URL.`,
    )
  }

  return (
    <div
      className="modal-backdrop nexora-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="nexora-card" role="dialog" aria-modal="true" aria-labelledby="nexora-title">
        <header className="nexora-head">
          <div className="nexora-head-title">
            <span className="nexora-mark">
              <BrainCircuit size={20} />
            </span>
            <div>
              <p className="eyebrow eyebrow--gold">
                <Sparkles size={12} /> Nexora Intelligence · Your Company Brain
              </p>
              <h2 id="nexora-title">Ask Nexora</h2>
            </div>
          </div>
          <div className="nexora-head-actions">
            <span className={`nexora-status${urlDraft ? (online ? ' is-online' : ' is-offline') : ''}`}>
              {urlDraft ? online ? <Globe size={12} /> : <Unplug size={12} /> : <PlugZap size={12} />}
              {urlDraft
                ? online
                  ? 'Nexora instance connected'
                  : 'Nexora URL set · not reachable'
                : 'Local grounded mode'}
            </span>
            <span className={`nexora-clearance nexora-clearance--${clearance}`}>
              <ShieldCheck size={12} />
              {teamMode ? roleMeta(role).label : 'Client / public view'} · {clearance} clearance
            </span>
            <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close Ask Nexora">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="nexora-body">
          <section className="nexora-chat" aria-label="Ask Nexora chat">
            <div className="nexora-messages">
              {messages.map((message) => (
                <article key={message.id} className={`nexora-msg nexora-msg--${message.author}`}>
                  {message.author === 'nexora' && (
                    <span className="nexora-msg-avatar" aria-hidden="true">
                      <BrainCircuit size={14} />
                    </span>
                  )}
                  <div className="nexora-msg-bubble">
                    <p>{message.text}</p>
                    {message.notice && <small className="nexora-msg-notice">{message.notice}</small>}
                    {message.author === 'nexora' && message.scene?.kind === 'reveal' && (
                      <div className="nexora-scene-actions">
                        <button
                          type="button"
                          className="btn btn--gold btn--sm"
                          onClick={() => {
                            revealAvailability({
                              zone: message.scene!.zone,
                              label: message.scene!.label,
                              availableOnly: message.scene!.availableOnly,
                              floorIds: message.scene!.floorIds,
                            })
                            onClose()
                          }}
                        >
                          <Box size={13} /> Show me on the tower (X-ray)
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => {
                            revealAvailability({
                              zone: message.scene!.zone,
                              label: `All ${message.scene!.zone === 'shop' ? 'shop levels' : 'residence levels'} · status read-out`,
                              availableOnly: false,
                            })
                            onClose()
                          }}
                        >
                          <Layers size={13} /> Show all statuses
                        </button>
                      </div>
                    )}
                    {message.author === 'nexora' && message.citations && message.citations.length > 0 && (
                      <div className="nexora-citations">
                        {message.citations.map((citation) => (
                          <span key={citation.title} className={`nexora-cite nexora-cite--${citation.access}`}>
                            {citation.title}
                            <em>{citation.access}</em>
                          </span>
                        ))}
                        <span className="nexora-source">
                          {message.source === 'nexora' ? 'Answered by Nexora' : 'Grounded local answer'}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              ))}
              {asking && (
                <article className="nexora-msg nexora-msg--nexora">
                  <span className="nexora-msg-avatar" aria-hidden="true">
                    <BrainCircuit size={14} />
                  </span>
                  <div className="nexora-msg-bubble nexora-msg-bubble--thinking">
                    <p>Searching the knowledge pack within your clearance…</p>
                  </div>
                </article>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="nexora-suggestions">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="nexora-suggestion"
                  onClick={() => void send(suggestion)}
                  disabled={asking}
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <form
              className="nexora-form"
              onSubmit={(event) => {
                event.preventDefault()
                void send(question)
              }}
            >
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask about availability, prices, progress or the sales pipeline…"
                aria-label="Question for Nexora"
              />
              <button type="submit" className="btn btn--gold nexora-send" disabled={asking || !question.trim()}>
                <Send size={14} /> Ask
              </button>
            </form>
          </section>

          <aside className="nexora-side">
            <section className="nexora-side-card">
              <h4>
                <Globe size={13} /> Connect a Nexora instance
              </h4>
              <p>
                Optional. Point this gallery at a running Nexora service to publish knowledge and stream events.
                Leave empty to use the built-in grounded fallback.
              </p>
              <div className="nexora-url-row">
                <input
                  value={urlDraft}
                  onChange={(event) => setUrlDraft(event.target.value)}
                  placeholder="http://127.0.0.1:8000"
                  aria-label="Nexora instance URL"
                  spellCheck={false}
                />
                <button type="button" className="btn btn--ghost btn--small nexora-connect-btn" onClick={connect}>
                  Save
                </button>
              </div>
              <small className="nexora-hint">
                Tip: open the gallery with <code>?nexora=http://127.0.0.1:8000</code> or set{' '}
                <code>nexora.url</code> in <code>public/tenant.json</code>.
              </small>
            </section>

            <section className="nexora-side-card">
              <h4>
                <Download size={13} /> Knowledge pack
              </h4>
              <p>
                Every unit, lead and progress entry is compiled into one Markdown pack with <code>public</code>,{' '}
                <code>team</code> and <code>ceo</code> section tiers — the same contract Nexora ingests.
              </p>
              <div className="nexora-pack-actions">
                <button type="button" className="btn btn--gold btn--small publish-pack-btn" onClick={() => void publish()} disabled={packBusy}>
                  {packBusy ? <RefreshCw size={13} className="is-spinning" /> : <Sparkles size={13} />}
                  {packBusy ? 'Publishing…' : 'Publish to Nexora'}
                </button>
                <button type="button" className="btn btn--ghost btn--small download-pack-btn" onClick={downloadPack}>
                  <Download size={13} /> Download .md
                </button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => void copyPack()}>
                  <Copy size={13} /> Copy
                </button>
              </div>
              {packNote && (
                <p className="nexora-note" role="status">
                  {packNote}
                </p>
              )}
            </section>

            <section className="nexora-side-card nexora-side-card--grow">
              <div className="nexora-outbox-head">
                <h4>
                  <PlugZap size={13} /> Event outbox
                </h4>
                <button type="button" className="btn btn--ghost btn--tiny flush-outbox-btn" onClick={() => void flush()}>
                  <RefreshCw size={11} /> Flush
                </button>
              </div>
              <p>
                Leads, unit changes, progress updates and CRM syncs emit <code>nexora:event</code> messages here.
                {urlDraft ? '' : ' Add a Nexora URL to deliver them.'}
              </p>
              {flushNote && (
                <p className="nexora-note" role="status">
                  {flushNote}
                </p>
              )}
              {outbox.length === 0 ? (
                <p className="nexora-outbox-empty">No events yet — submit an enquiry or log a site update to see one flow.</p>
              ) : (
                <ul className="nexora-outbox">
                  {outbox.slice(0, 8).map((event) => (
                    <li key={event.id}>
                      <span className="nexora-event-dot" aria-hidden="true" />
                      <div>
                        <strong>{event.type}</strong>
                        <small>{new Date(event.at).toLocaleTimeString('en-PK', { hour12: false })}</small>
                      </div>
                      <em>{event.tenant}</em>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>

        <footer className="nexora-foot">
          <span>
            <ShieldCheck size={12} /> Role-aware answers · {tenant.brandName} · no data leaves this browser unless you connect a Nexora URL
          </span>
          <span>See docs/NEXORA-INTEGRATION.md for the shared data contract</span>
        </footer>
      </div>
    </div>
  )
}

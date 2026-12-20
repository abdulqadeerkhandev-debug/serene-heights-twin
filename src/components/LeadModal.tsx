import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  MessageSquareText,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react'
import { FLOORS, PROJECT, ZONES, getFloor, type Floor, type Unit } from '../data/project'
import type { Lead } from '../data/crm'
import { formatArea, formatPkr, useProjectStore } from '../store/useProjectStore'

function autoMessage(floor: Floor | undefined, unit: Unit | undefined): string {
  if (unit && floor) {
    return `I'm interested in unit ${unit.code} (${unit.type}, ${formatArea(unit.areaSqft)}) on ${floor.name}. Please share availability, price and the payment plan.`
  }
  if (floor) {
    return `Please share availability, prices and the payment plan for ${floor.name} at Serene Heights Lahore.`
  }
  return ''
}

export function LeadModal() {
  const leadTarget = useProjectStore((state) => state.leadTarget)
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const closeLead = useProjectStore((state) => state.closeLead)
  const addLead = useProjectStore((state) => state.addLead)
  const openCrm = useProjectStore((state) => state.openCrm)

  const targetFloorId = leadTarget?.floorId ?? ''
  const targetFloor = getFloor(targetFloorId || null)
  const targetUnit =
    leadTarget?.unitId && targetFloorId === leadTarget.floorId
      ? units[leadTarget.unitId]
      : undefined

  const [floorId, setFloorId] = useState(targetFloorId)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [messageTouched, setMessageTouched] = useState(false)
  const [message, setMessage] = useState(() => autoMessage(targetFloor, targetUnit))
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<Lead | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  const floor = getFloor(floorId || null)
  const selectedUnit = targetUnit && floorId === targetFloorId ? targetUnit : undefined

  useEffect(() => {
    nameRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLead()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeLead])

  const changeFloor = (nextFloorId: string) => {
    setFloorId(nextFloorId)
    setError(null)
    if (!messageTouched) {
      const nextFloor = getFloor(nextFloorId || null)
      const nextUnit =
        targetUnit && nextFloorId === targetFloorId ? targetUnit : undefined
      setMessage(autoMessage(nextFloor, nextUnit))
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const digits = phone.replace(/\D/g, '')
    if (name.trim().length < 2) {
      setError('Please enter your full name.')
      nameRef.current?.focus()
      return
    }
    if (digits.length < 10 || digits.length > 15) {
      setError('Enter a valid phone number, e.g. 0300-1234567.')
      return
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address, or leave it blank.')
      return
    }
    if (!consent) {
      setError('Please tick the consent box so the sales team can contact you.')
      return
    }
    const lead = addLead({
      name,
      phone,
      email,
      message,
      floorId: floorId || 'l01',
      unitId: selectedUnit?.id,
    })
    setError(null)
    setSubmitted(lead)
  }

  return (
    <div
      className="modal-backdrop lead-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeLead()
      }}
    >
      <div className="lead-card" role="dialog" aria-modal="true" aria-labelledby="lead-title">
        <button type="button" className="icon-btn pin-close" onClick={closeLead} aria-label="Close enquiry form">
          <X size={17} />
        </button>

        {submitted ? (
          <div className="lead-success">
            <span className="lead-success-icon">
              <CheckCircle2 size={26} />
            </span>
            <p className="eyebrow eyebrow--gold">Enquiry received</p>
            <h2 id="lead-title">Thank you, {submitted.name.split(' ')[0]}.</h2>
            <p className="lead-copy">
              Your enquiry is logged as <strong>{submitted.ref}</strong> for{' '}
              <strong>
                {submitted.unitCode
                  ? `unit ${submitted.unitCode} · ${submitted.floorName}`
                  : `${submitted.floorName} (${submitted.floorLabel})`}
              </strong>
              . A sales consultant will follow up on {submitted.phone}.
            </p>
            <div className="lead-sync-card">
              <div className="lead-sync-row">
                <span>
                  <MessageSquareText size={14} /> Lead captured
                </span>
                <strong>{submitted.ref}</strong>
              </div>
              <div className="lead-sync-row">
                <span>
                  <ArrowRight size={14} /> Pushed to CRM
                </span>
                <strong>Demo sync · routed to {submitted.owner}</strong>
              </div>
              <div className="lead-sync-row">
                <span>
                  <CalendarClock size={14} /> Follow-up SLA
                </span>
                <strong>Respond within 2 hours</strong>
              </div>
            </div>
            <p className="lead-demo-note">
              Prototype mode: nothing leaves this browser. The lead is stored locally and appears in the team’s CRM
              demo panel; once the developer’s CRM API is connected, the same form writes to the live CRM.
            </p>
            <div className="lead-actions">
              {teamMode ? (
                <button
                  type="button"
                  className="btn btn--gold"
                  onClick={() => {
                    closeLead()
                    openCrm('pipeline')
                  }}
                >
                  Open CRM pipeline
                  <ArrowRight size={14} />
                </button>
              ) : null}
              <button type="button" className="btn btn--ghost" onClick={closeLead}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="lead-head">
              <span className="lead-icon">
                <MessageSquareText size={20} />
              </span>
              <div>
                <p className="eyebrow eyebrow--gold">Register your interest</p>
                <h2 id="lead-title">Talk to the sales team.</h2>
                <p className="lead-copy">
                  Tell us where to reach you. Your enquiry is tagged to the exact floor and unit you are viewing and
                  routed straight to the sales CRM.
                </p>
              </div>
            </div>

            <div className="lead-context">
              <span className="lead-context-code">{selectedUnit ? selectedUnit.code : (floor?.code ?? 'ALL')}</span>
              <div>
                <strong>
                  {selectedUnit
                    ? `${selectedUnit.type} · ${formatArea(selectedUnit.areaSqft)}`
                    : (floor?.name ?? 'General enquiry')}
                </strong>
                <small>
                  {selectedUnit && floor
                    ? `${floor.name} · ${ZONES[floor.zone].label} · ${formatPkr(selectedUnit.pricePkr)} indicative`
                    : floor
                      ? `${ZONES[floor.zone].label} · ${floor.name}`
                      : 'No specific floor selected'}
                </small>
              </div>
            </div>

            <form className="lead-form" onSubmit={submit} noValidate>
              <div className="lead-grid">
                <div className="field">
                  <label htmlFor="lead-name">Full name</label>
                  <input
                    ref={nameRef}
                    id="lead-name"
                    type="text"
                    value={name}
                    autoComplete="name"
                    placeholder="e.g. Ahmed Raza"
                    onChange={(event) => {
                      setName(event.target.value)
                      setError(null)
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-phone">Phone / WhatsApp</label>
                  <input
                    id="lead-phone"
                    type="tel"
                    value={phone}
                    autoComplete="tel"
                    placeholder="0300-1234567"
                    onChange={(event) => {
                      setPhone(event.target.value)
                      setError(null)
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-email">
                    Email <span className="field-optional">optional</span>
                  </label>
                  <input
                    id="lead-email"
                    type="email"
                    value={email}
                    autoComplete="email"
                    placeholder="you@example.com"
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-floor">Interested in</label>
                  <select id="lead-floor" value={floorId} onChange={(event) => changeFloor(event.target.value)}>
                    <option value="">General enquiry</option>
                    {FLOORS.slice()
                      .reverse()
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code} · {item.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="lead-message">Message</label>
                <textarea
                  id="lead-message"
                  rows={3}
                  value={message}
                  placeholder="Share your budget, preferred size or any questions."
                  onChange={(event) => {
                    setMessage(event.target.value)
                    setMessageTouched(true)
                  }}
                />
              </div>

              <label className="lead-consent" htmlFor="lead-consent">
                <input
                  id="lead-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => {
                    setConsent(event.target.checked)
                    setError(null)
                  }}
                />
                <span>
                  I agree to be contacted by the Serene Heights sales team about this enquiry. This prototype stores
                  the details locally in my browser only.
                </span>
              </label>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <div className="lead-actions">
                <button type="submit" className="btn btn--gold">
                  <ShieldCheck size={15} />
                  Submit enquiry
                </button>
                <a className="btn btn--ghost" href={`tel:${PROJECT.contact.corporate}`}>
                  <Phone size={15} />
                  {PROJECT.contact.corporate}
                </a>
                <span className="lead-routing">
                  <Building2 size={13} /> Syncs with Zameen CRM, Salesforce, Zoho, HubSpot, Odoo or a custom API
                </span>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

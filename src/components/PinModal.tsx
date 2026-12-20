import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Lock, ShieldCheck, X } from 'lucide-react'
import { DEMO_TEAM_PIN, useProjectStore } from '../store/useProjectStore'

export function PinModal() {
  const closePin = useProjectStore((state) => state.closePin)
  const unlockTeam = useProjectStore((state) => state.unlockTeam)
  const pinError = useProjectStore((state) => state.pinError)
  const [pin, setPin] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePin()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closePin])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const ok = unlockTeam(pin)
    if (!ok) setPin('')
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closePin()}>
      <div className="pin-card" role="dialog" aria-modal="true" aria-labelledby="pin-title">
        <button type="button" className="icon-btn pin-close" onClick={closePin} aria-label="Close">
          <X size={18} />
        </button>
        <div className="pin-icon">
          <Lock size={22} />
        </div>
        <p className="eyebrow">Restricted workspace</p>
        <h2 id="pin-title">Team access</h2>
        <p className="pin-copy">
          Enter the sales-team PIN to manage unit status, buyer holds, internal notes and what the public can see.
        </p>
        <form onSubmit={submit} className="pin-form">
          <label htmlFor="team-pin">Team PIN</label>
          <input
            ref={inputRef}
            id="team-pin"
            name="team-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
            placeholder="••••"
          />
          {pinError && <p className="form-error">{pinError}</p>}
          <button type="submit" className="btn btn--gold btn--wide" disabled={pin.length === 0}>
            <ShieldCheck size={16} />
            Unlock team workspace
          </button>
        </form>
        <div className="pin-demo-note">
          <span>Prototype PIN</span>
          <strong>{DEMO_TEAM_PIN}</strong>
          <small>Demo only — production will use real accounts and roles.</small>
        </div>
      </div>
    </div>
  )
}

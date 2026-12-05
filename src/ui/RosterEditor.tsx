import { useState, useRef } from 'react'
import type { Roster, Member } from '../core/model.js'
import { parseCsv, parseJson, serializeJson } from '../core/roster.js'

interface Props {
  roster: Roster
  onChange: (roster: Roster) => void
  onDone: () => void
}

function generateId(): string {
  return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function blankMember(): Member {
  return { id: generateId(), name: '', phone: '', canCall: true }
}

export default function RosterEditor({ roster, onChange, onDone }: Props) {
  const [csvText, setCsvText] = useState('')
  const [parseError, setParseError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function flash(msg: string) {
    setStatusMsg(msg)
    setTimeout(() => setStatusMsg(null), 3000)
  }

  function updateMember(index: number, patch: Partial<Member>) {
    const updated = roster.map((m, i) => (i === index ? { ...m, ...patch } : m))
    onChange(updated)
  }

  function deleteMember(index: number) {
    onChange(roster.filter((_, i) => i !== index))
  }

  function addMember() {
    onChange([...roster, blankMember()])
  }

  function handleCsvApply() {
    const result = parseCsv(csvText)
    if (result.ok) {
      onChange(result.value)
      setParseError(null)
      setCsvText('')
      flash(`Loaded ${result.value.length} members from CSV.`)
    } else {
      setParseError(errorMessage(result.error))
    }
  }

  async function handleLoadDemo() {
    try {
      const res = await fetch('./demo-rosters/scout-troop.json')
      const json = await res.text()
      const result = parseJson(json)
      if (result.ok) {
        onChange(result.value)
        setParseError(null)
        flash(`Loaded ${result.value.length} demo members.`)
      } else {
        setParseError(errorMessage(result.error))
      }
    } catch (e) {
      setParseError('The demo roster could not be loaded. Check your connection and try again.')
    }
  }

  function handleExport() {
    const blob = new Blob([serializeJson(roster)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'roster.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleImportClick() {
    fileInputRef.current?.click()
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const text = evt.target?.result
      if (typeof text !== 'string') return
      const result = parseJson(text)
      if (result.ok) {
        onChange(result.value)
        setParseError(null)
        flash(`Imported ${result.value.length} members.`)
      } else {
        setParseError(errorMessage(result.error))
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const callerCount = roster.filter(m => m.canCall).length

  return (
    <section>
      <div className="section-head">
        <h2>Roster</h2>
        <p className="lede">
          List everyone who needs the message. Untick "Can call" for anyone who cannot make calls, such as young children or members without a phone line, and they will only ever receive a call.
        </p>
      </div>

      <div className="toolbar">
        <button className={roster.length === 0 ? 'primary' : ''} onClick={handleLoadDemo}>Load demo roster</button>
        <button onClick={addMember}>Add member</button>
        <button onClick={handleImportClick}>Import JSON</button>
        <button onClick={handleExport} disabled={roster.length === 0}>Export JSON</button>
        {roster.length > 0 && callerCount > 0 && (
          <button className="primary push" onClick={onDone}>Build the call tree</button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          hidden
          onChange={handleImportFile}
        />
      </div>

      <div aria-live="polite">
        {statusMsg && <div className="success">{statusMsg}</div>}
        {parseError && <div className="error" role="alert">{parseError}</div>}
      </div>

      {roster.length === 0 ? (
        <div className="empty">
          <h3>Start with your group's roster.</h3>
          <p>
            Add members one by one, paste a CSV, or load the demo roster of 24 fictional scouts and parents to see how it works.
            The roster is saved in this browser only.
          </p>
        </div>
      ) : (
        <>
          <p className="count">{roster.length} members, {callerCount} of whom can make calls.</p>
          <table className="roster">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Can call</th>
                <th scope="col">Note</th>
                <th scope="col"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {roster.map((m, i) => (
                <tr key={m.id}>
                  <td data-label="Name">
                    <input
                      type="text"
                      value={m.name}
                      aria-label={`Name, row ${i + 1}`}
                      onChange={e => updateMember(i, { name: e.target.value })}
                    />
                  </td>
                  <td data-label="Phone">
                    <input
                      type="tel"
                      className="num"
                      value={m.phone}
                      aria-label={`Phone for ${m.name || `row ${i + 1}`}`}
                      onChange={e => updateMember(i, { phone: e.target.value })}
                    />
                  </td>
                  <td data-label="Can call" className="center">
                    <input
                      type="checkbox"
                      checked={m.canCall}
                      aria-label={`${m.name || `Row ${i + 1}`} can make calls`}
                      onChange={e => updateMember(i, { canCall: e.target.checked })}
                    />
                  </td>
                  <td data-label="Note">
                    <input
                      type="text"
                      value={m.note ?? ''}
                      aria-label={`Note for ${m.name || `row ${i + 1}`}`}
                      onChange={e => updateMember(i, { note: e.target.value || undefined })}
                      placeholder="Optional"
                    />
                  </td>
                  <td className="center">
                    <button className="icon" onClick={() => deleteMember(i)} aria-label={`Remove ${m.name || `row ${i + 1}`}`} title="Remove member">
                      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <details className="csv">
        <summary>Paste a CSV instead</summary>
        <p className="hint">
          The first row must name the columns id, name, phone and canCall. A note column is optional.
        </p>
        <textarea
          value={csvText}
          onChange={e => setCsvText(e.target.value)}
          aria-label="CSV text"
          placeholder={'id,name,phone,canCall,note\nm1,Alex T.,555-0100,true,'}
          rows={6}
        />
        <div className="toolbar">
          <button className="primary" onClick={handleCsvApply} disabled={!csvText.trim()}>
            Replace roster with this CSV
          </button>
          <button onClick={() => { setCsvText(''); setParseError(null) }}>
            Clear
          </button>
        </div>
      </details>
    </section>
  )
}

function errorMessage(error: { kind: string; [k: string]: unknown }): string {
  switch (error.kind) {
    case 'ParseError': return `The roster could not be read: ${(error as unknown as { message: string }).message}.`
    case 'DuplicateIdError': return `Two members share the id ${(error as unknown as { id: string }).id}. Give each member a different id.`
    case 'InvalidMemberError': return `Member ${(error as unknown as { id: string }).id} is missing a ${(error as unknown as { field: string }).field}.`
    default: return `The roster could not be loaded (${error.kind}).`
  }
}

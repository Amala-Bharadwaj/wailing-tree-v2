import { useState, useEffect } from 'react'
import type { Roster } from './core/model.js'
import { parseJson, serializeJson } from './core/roster.js'
import RosterEditor from './ui/RosterEditor.js'
import TreeView from './ui/TreeView.js'
import DrillView from './ui/DrillView.js'
import PrintView from './print/PrintView.js'
import './theme.js'
import TextRoll from './ui/bits/TextRoll.js'

type Tab = 'roster' | 'tree' | 'drill' | 'print'

const TABS: { id: Tab; label: string }[] = [
  { id: 'roster', label: 'Roster' },
  { id: 'tree', label: 'Call tree' },
  { id: 'drill', label: 'Drill' },
  { id: 'print', label: 'Call cards' },
]

const STORAGE_KEY = 'wailing-tree-roster'

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('roster')
  const [roster, setRoster] = useState<Roster>([])
  const [k, setK] = useState(3)
  const [chosenRoot, setChosenRoot] = useState('')
  const [autoDrill, setAutoDrill] = useState(false)
  const [chosenDeputy, setChosenDeputy] = useState('')
  const [zoneAware, setZoneAware] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const result = parseJson(saved)
      if (result.ok) setRoster(result.value)
    }
  }, [])

  function handleRosterChange(newRoster: Roster) {
    setRoster(newRoster)
    localStorage.setItem(STORAGE_KEY, serializeJson(newRoster))
  }

  function selectTab(tab: Tab) {
    setActiveTab(tab)
    document.getElementById(`tab-${tab}`)?.focus()
  }

  function handleTabKey(e: React.KeyboardEvent, index: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    selectTab(TABS[(index + step + TABS.length) % TABS.length].id)
  }

  const callers = roster.filter(m => m.canCall)
  const rootId = callers.some(m => m.id === chosenRoot) ? chosenRoot : callers[0]?.id ?? ''
  const deputyId = callers.some(m => m.id === chosenDeputy && m.id !== rootId) ? chosenDeputy : undefined
  const hasZones = roster.some(m => m.zone)
  const plan = { k, rootId, deputyId, zoneAware: hasZones && zoneAware }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <h1 className="topbar-mark"><TreeMark />Wailing Tree</h1>
          <p className="topbar-note">Plan a phone tree, give every caller a backup, and drill the call-out before a storm does. Your roster never leaves this browser.</p>
        </div>
      </header>

      <section className="tool" aria-label="Phone tree planner">
        <div className="tool-head">
          <nav className="tabs" role="tablist" aria-label="Sections">
            {TABS.map((tab, i) => (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                role="tab"
                aria-label={tab.label}
                aria-selected={activeTab === tab.id}
                aria-controls="panel"
                tabIndex={activeTab === tab.id ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={e => handleTabKey(e, i)}
              >
                <span className="tab-index num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <TextRoll>{tab.label}</TextRoll>
              </button>
            ))}
          </nav>
        </div>

        <main id="panel" className="container" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
          {activeTab !== 'roster' && roster.length > 0 && callers.length > 0 && (
            <div className="plan-bar">
              <label htmlFor="plan-k">Each caller makes at most</label>
              <select id="plan-k" value={k} onChange={e => setK(Number(e.target.value))}>
                {[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} calls</option>)}
              </select>
              <label htmlFor="plan-root">and the call-out starts with</label>
              <select id="plan-root" value={rootId} onChange={e => setChosenRoot(e.target.value)}>
                {callers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <span className="plan-line">
                <label htmlFor="plan-deputy">If they cannot be reached,</label>
                <select id="plan-deputy" value={deputyId ?? ''} onChange={e => setChosenDeputy(e.target.value)}>
                  <option value="">nobody</option>
                  {callers.filter(m => m.id !== rootId).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <span className="plan-text">starts it instead.</span>
              </span>
              {hasZones && (
                <label className="plan-check">
                  <input type="checkbox" checked={zoneAware} onChange={e => setZoneAware(e.target.checked)} />
                  Pick each caller's backup from a different zone where possible
                </label>
              )}
            </div>
          )}
          {activeTab === 'roster' && (
            <RosterEditor
              roster={roster}
              onChange={handleRosterChange}
              onDone={() => selectTab('tree')}
              onTryDrill={() => { setAutoDrill(true); setActiveTab('drill') }}
            />
          )}
          {activeTab === 'tree' && <TreeView roster={roster} {...plan} />}
          {activeTab === 'drill' && <DrillView roster={roster} {...plan} autoRun={autoDrill} onAutoRun={() => setAutoDrill(false)} />}
          {activeTab === 'print' && <PrintView roster={roster} {...plan} />}
        </main>
      </section>

      <footer className="footer">
        <p>Wailing Tree never places real calls. It plans and rehearses the call-out; people still make the calls.</p>
      </footer>
    </div>
  )
}

function TreeMark() {
  return (
    <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 46V30L16 22L20 14L12 4M24 30L31 21L28 12L36 3M24 30L33 32L40 26" />
      <circle cx="12" cy="4" r="2.5" />
      <circle cx="36" cy="3" r="2.5" className="ice" />
      <circle cx="40" cy="26" r="2.5" className="flare" />
    </svg>
  )
}

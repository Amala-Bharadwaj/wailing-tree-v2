import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Lightning from '../ui/bits/Lightning.js'
import DecryptedText from '../ui/bits/DecryptedText.js'
import CountUp from '../ui/bits/CountUp.js'
import SpotlightCard from '../ui/bits/SpotlightCard.js'
import Noise from '../ui/bits/Noise.js'
import TreeDiagram, { riskColor } from '../ui/TreeDiagram.js'
import { demoRoster } from '../ui/demo.js'
import LiveDrill from './LiveDrill.js'
import { Glyph, MiniTree } from './Art.js'
import { computeDeck, DRILLS, ZONE, type DeckData } from './data.js'

const W = 1920
const H = 1080
const percent = (r: number) => `${Math.round(r * 100)}%`
const thousands = (n: number) => n.toLocaleString('en-US')

const STEPS = [
  { glyph: 'roster', title: 'Roster', body: 'Type members in, paste a CSV or load the demo roster. Mark anyone who cannot make calls.' },
  { glyph: 'tree', title: 'Call tree', body: 'The shallowest tree where nobody makes more calls than you allow. Non-callers only receive.' },
  { glyph: 'backup', title: 'Backups', body: 'Every caller gets a backup who can call and sits outside their own branch.' },
  { glyph: 'storm', title: 'Drill', body: 'Pretend calls go out wave by wave, some go unanswered, and you see who is missed.' },
  { glyph: 'card', title: 'Call cards', body: 'One printable card per member: who calls you, whom you call, who covers.' },
]

function slides(d: DeckData): { title: string; body: ReactNode }[] {
  return [
    {
      title: 'Title',
      body: (
        <div className="s-title">
          <div className="s-sky"><Lightning color="#8fe9ff" xOffset={0.05} angle={-8} size={1.1} intensity={0.75} glow={1.2} speed={0.6} branches={0.7} fade={0.35} opacity={0.6} mouseInteraction={false} clickStrike={false} /></div>
          <div className="s-title-copy">
            <p className="eyebrow">Wailing Tree</p>
            <h1 className="s-hero-title">
              <DecryptedText text="Who does your" animateOn="view" sequential speed={40} characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&" encryptedClassName="scramble" />
              <span className="hero-tape">phone tree</span> <span className="hero-tape">miss?</span>
            </h1>
            <p className="s-lede">A phone tree that checks itself. It builds the call tree, gives every caller a backup, and rehearses the call-out before a storm does.</p>
          </div>
          <div className="s-title-tree"><LiveDrill /></div>
        </div>
      ),
    },
    {
      title: 'The problem',
      body: (
        <div className="s-split">
          <div>
            <p className="eyebrow">The problem</p>
            <h2 className="s-h">Phone trees still run on paper.</h2>
            <ul className="s-list">
              <li>Schools, scout troops, churches and offices still pass urgent news down a phone tree.</li>
              <li>They matter most when apps fail: power cuts, storms, school closures, and members with no smartphone or data.</li>
              <li>They are drawn by hand. When one person does not pick up, everyone below them never hears the message, and nobody notices.</li>
            </ul>
          </div>
          <MiniTree />
        </div>
      ),
    },
    {
      title: 'What it does',
      body: (
        <div className="s-stack">
          <p className="eyebrow">What Wailing Tree does</p>
          <h2 className="s-h">From a list of names to a call-out you have rehearsed.</h2>
          <div className="s-steps">
            {STEPS.map((step, i) => (
              <SpotlightCard key={step.title} className="s-step" spotlightColor={i % 2 ? '#8fe9ff' : '#c8f53a'} intensity={0.22} ambient style={{ '--spotlight-card-surface': '#0d1611', '--spotlight-card-border': 'rgba(200, 245, 58, 0.2)' } as React.CSSProperties}>
                <span className="s-step-n">{String(i + 1).padStart(2, '0')}</span>
                <Glyph kind={step.glyph} />
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </SpotlightCard>
            ))}
          </div>
        </div>
      ),
    },
    {
      title: 'The drill',
      body: (
        <div className="s-drill">
          <div className="s-drill-copy">
            <p className="eyebrow">The drill</p>
            <h2 className="s-h">Watch the message travel.</h2>
            <p className="s-lede">This is a real seeded drill on the fictional demo roster of {d.members} people, running now. One in five calls goes unanswered. Volt branches answered, blue arcs are backups taking over a list, red is a person the message never reached.</p>
          </div>
          <div className="s-drill-tree"><LiveDrill /></div>
        </div>
      ),
    },
    {
      title: 'Storm mode',
      body: (
        <div className="s-storm">
          <div className="s-sky"><Lightning color="#ff7a52" bolts={2} spread={0.9} xOffset={0.5} angle={6} intensity={0.6} speed={0.5} fade={0.45} opacity={0.5} clickStrike={false} mouseInteraction={false} /></div>
          <p className="eyebrow flare">Storm mode</p>
          <h2 className="s-h">When {ZONE} goes dark.</h2>
          <p className="s-lede wide">The coordinator, {d.coordinator}, lives on {ZONE}. The storm takes out all {d.zoneSize} people there, and {d.deputy} starts the call-out as second coordinator. Of the {d.outside} people who still have power, this many never hear the message:</p>
          <div className="storm-numbers">
            <div className="storm-number bad">
              <span className="big num"><CountUp to={d.stormUsual} duration={1.4} /></span>
              <span>with backups chosen the usual way</span>
            </div>
            <div className="storm-number good">
              <span className="big num"><CountUp from={d.stormUsual} to={d.stormZoned} duration={2} delay={0.6} /></span>
              <span>with each backup picked from a different zone</span>
            </div>
          </div>
          <p className="s-fine">One drill with no other unanswered calls. With one call in five also unanswered, the average over {thousands(DRILLS)} drills is {d.stormUsualAverage.toFixed(1)} missed with the usual backups and {d.stormZonedAverage.toFixed(1)} with backups from another zone. The roster and its zones are fictional.</p>
        </div>
      ),
    },
    {
      title: 'Risk map',
      body: d.risk && (
        <div className="s-risk">
          <div className="s-risk-copy">
            <p className="eyebrow">Risk map</p>
            <h2 className="s-h">Who is least likely to hear?</h2>
            <p className="s-lede">{thousands(DRILLS)} seeded drills, one call in five unanswered. The average drill reaches <strong className="num">{percent(d.risk.average)}</strong> of members. These five are reached least often:</p>
            <ol className="s-risk-list">
              {d.risk.lowest.map(m => (
                <li key={m.name}><span><i style={{ background: riskColor(m.rate) }} />{m.name}</span><span className="num">{percent(m.rate)}</span></li>
              ))}
            </ol>
          </div>
          <div className="s-risk-tree">
            <TreeDiagram tree={d.risk.tree} roster={demoRoster} riskOf={id => d.risk!.rates.get(id)} label={`Risk map: on average ${percent(d.risk.average)} of members are reached.`} />
          </div>
        </div>
      ),
    },
    {
      title: 'Second coordinator and offline',
      body: (
        <div className="s-stack">
          <p className="eyebrow">When the start fails</p>
          <h2 className="s-h">A second coordinator, and no signal needed.</h2>
          <div className="s-pair">
            <div className="s-panel">
              <h3>If {d.coordinator} cannot be reached</h3>
              <div className="s-compare">
                <div><span className="big num flare"><CountUp to={d.downNoDeputy} duration={1} /></span><span>of {d.members} reached with nobody named to stand in</span></div>
                <div><span className="big num volt"><CountUp to={d.downWithDeputy} duration={1.6} delay={0.4} /></span><span>of {d.members} reached when {d.deputy} starts it instead</span></div>
              </div>
              <p>One drill, no other unanswered calls. Every card tells the coordinator who stands in.</p>
            </div>
            <div className="s-panel">
              <h3>Works with no signal</h3>
              <Glyph kind="offline" />
              <p>After the first visit the app opens offline from a cached copy, so the plan is there when the power and the network are not. The roster is saved in the browser and never uploaded.</p>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'How it was built',
      body: (
        <div className="s-split">
          <div>
            <p className="eyebrow">How it was built and tested</p>
            <h2 className="s-h">A core that is checked, not hoped.</h2>
            <p className="s-lede">The planning and drill logic is pure TypeScript, built from three Kiro specs. Every rule became a property that fast-check tests on random rosters of 1 to 80 people.</p>
          </div>
          <ul className="s-props">
            <li>Every member appears in the tree exactly once.</li>
            <li>No caller has more than k calls, and non-callers are leaves.</li>
            <li>Every backup can call and sits outside the caller's branch.</li>
            <li>Removing any one member still leaves everyone else reached.</li>
            <li>The same seed always replays the same drill.</li>
            <li>Property tests found three bugs during the build. Each is pinned as a regression test.</li>
          </ul>
        </div>
      ),
    },
    {
      title: 'Try it',
      body: (
        <div className="s-end">
          <div className="s-sky"><Lightning color="#c8f53a" xOffset={0} intensity={0.7} speed={0.6} fade={0.4} opacity={0.55} branches={0.8} mouseInteraction={false} clickStrike={false} /></div>
          <p className="eyebrow">Try it</p>
          <h2 className="s-end-title">Drill your phone tree<br />before you need it.</h2>
          <a className="s-cta" href="./">Open the tool</a>
          <p className="s-url">amala-bharadwaj.github.io/wailing-tree</p>
          <p className="s-fine">Load the demo roster, run a drill, then turn on the {ZONE} outage.</p>
        </div>
      ),
    },
  ]
}

function startIndex(count: number) {
  const n = Number(location.hash.slice(1))
  return Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : 0
}

export default function Deck() {
  const data = useMemo(computeDeck, [])
  const deck = useMemo(() => slides(data), [data])
  const [index, setIndex] = useState(() => startIndex(deck.length))
  const [scale, setScale] = useState(1)

  const go = useCallback((step: number) => setIndex(i => Math.min(deck.length - 1, Math.max(0, i + step))), [deck.length])

  useEffect(() => {
    history.replaceState(null, '', `#${index + 1}`)
  }, [index])

  useEffect(() => {
    const fit = () => setScale(Math.min(innerWidth / W, innerHeight / H))
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1) }
      else if (e.key === 'Home') setIndex(0)
      else if (e.key === 'End') setIndex(deck.length - 1)
      else if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [go, deck.length])

  function onClick(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest('a, button')) return
    go(e.clientX < innerWidth / 4 ? -1 : 1)
  }

  return (
    <main className="deck" onClick={onClick}>
      <div className="frame" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <Noise opacity={0.1} fps={0} blendMode="overlay" />
        <section key={index} className="slide" aria-roledescription="slide" aria-label={`${index + 1} of ${deck.length}: ${deck[index].title}`}>
          {deck[index].body}
        </section>
        <footer className="deck-bar">
          <span className="deck-mark">Wailing Tree</span>
          <span className="deck-progress" aria-hidden="true"><i style={{ width: `${((index + 1) / deck.length) * 100}%` }} /></span>
          <span className="deck-count num" aria-live="polite">{String(index + 1).padStart(2, '0')} / {String(deck.length).padStart(2, '0')}</span>
        </footer>
      </div>
    </main>
  )
}

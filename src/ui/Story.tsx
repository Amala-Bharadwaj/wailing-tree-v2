import { useLayoutEffect, useMemo, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { runDrill } from '../core/drill.js'
import { mulberry32 } from '../core/prng.js'
import { demoRoster, demoTree } from './demo.js'
import Lightning from './bits/Lightning.js'
import CountUp from './bits/CountUp.js'
import SpotlightCard from './bits/SpotlightCard.js'
import ClickSpark from './bits/ClickSpark.js'

gsap.registerPlugin(ScrollTrigger)

const STORM_ZONE = 'Maple Street'
const STORM_DEPUTY = 'm03'

interface Props {
  onStorm: () => void
}

const FEATURES = [
  { title: 'A backup for every caller', body: 'Each caller gets a backup who can make calls and sits outside their own branch, so one missed call never cuts anyone off. The tree itself is as shallow as your call limit allows.', glyph: 'backup' },
  { title: 'A second coordinator', body: 'If the coordinator cannot be reached, the person you name starts the call-out instead.', glyph: 'deputy' },
  { title: 'Storm mode', body: 'Knock out a whole street, building or phone carrier in a drill, and pick backups from other zones.', glyph: 'storm' },
  { title: 'Risk map', body: 'Two thousand seeded drills colour each member by how often the message actually reaches them.', glyph: 'risk' },
  { title: 'Call cards', body: 'One printable card per member says who calls them, whom they call and who covers for whom.', glyph: 'card' },
  { title: 'Works with no signal', body: 'After the first visit the app opens offline, and the roster never leaves your browser.', glyph: 'offline' },
]

export default function Story({ onStorm }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  const storm = useMemo(() => {
    const missedOutside = (preferOtherZone: boolean) => {
      const tree = demoTree(preferOtherZone)
      if (!tree) return null
      const r = runDrill(tree, demoRoster, { callDuration: 5, noAnswerProbability: 0, backupWait: 5, outageZone: STORM_ZONE, deputyId: STORM_DEPUTY }, mulberry32(42))
      return r.ok ? r.value.missed.filter(id => demoRoster.find(m => m.id === id)?.zone !== STORM_ZONE).length : null
    }
    return {
      usual: missedOutside(false),
      zoned: missedOutside(true),
      outside: demoRoster.filter(m => m.zone !== STORM_ZONE).length,
      coordinator: demoRoster.find(m => m.id === 'm01')?.name,
      deputy: demoRoster.find(m => m.id === STORM_DEPUTY)?.name,
    }
  }, [])

  useLayoutEffect(() => {
    if (reduced) return
    const ctx = gsap.context(() => {
      gsap.from('.mt-branch', { strokeDashoffset: 1, duration: 1.2, stagger: 0.06, ease: 'power2.out', scrollTrigger: { trigger: '.mini-tree', start: 'top 85%', once: true } })
      gsap.from('.mt-node', { scale: 0, transformOrigin: 'center', duration: 0.5, stagger: 0.04, delay: 0.4, ease: 'back.out(2)', scrollTrigger: { trigger: '.mini-tree', start: 'top 85%', once: true } })
      gsap.timeline({ scrollTrigger: { trigger: '.cut', start: 'top top', end: '+=1400', scrub: 0.6, pin: true } })
        .to({}, { duration: 0.3 })
        .to('.cut-step-0', { autoAlpha: 0, y: -30, duration: 0.4 })
        .fromTo('.cut-step-1', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.4 })
        .to('.mt-b', { fill: '#070d0a', stroke: '#ff5a3c', duration: 0.3 }, '<')
        .to('.mt-sub', { opacity: 0.15, duration: 0.5 }, '<')
        .to('.cut-step-1', { autoAlpha: 0, y: -30, duration: 0.4 }, '+=0.6')
        .fromTo('.cut-step-2', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.4 })
        .fromTo('.mt-arc', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6 }, '<')
        .to('.mt-sub-node', { opacity: 1, fill: '#8fe9ff', stroke: '#8fe9ff', duration: 0.3 })
        .to({}, { duration: 0.5 })

      gsap.utils.toArray<HTMLElement>('.feature').forEach((el, i) => {
        gsap.from(el, { y: 60, autoAlpha: 0, duration: 0.8, ease: 'power3.out', delay: (i % 3) * 0.08, scrollTrigger: { trigger: el, start: 'top 92%', once: true } })
      })
      gsap.from('.storm-title .line', { yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.1, scrollTrigger: { trigger: '.storm-title', start: 'top 80%' } })
    }, root)
    document.fonts.ready.then(() => ScrollTrigger.refresh())
    return () => ctx.revert()
  }, [reduced])

  return (
    <div ref={root} id="story" className="story">
      <section className={`cut${reduced ? ' still' : ''}`} aria-labelledby="cut-title">
        <div className="cut-inner">
          <div className="cut-copy">
            <p className="eyebrow">The problem</p>
            <h2 id="cut-title" className="display">One missed call is silent.</h2>
            <div className="cut-steps">
              <p className="cut-step cut-step-0">The coordinator calls three people, each of them calls the next few, and the message climbs the tree wave by wave.</p>
              <p className="cut-step cut-step-1">Then one person does not pick up. Everyone on their list never hears the message, and on a hand-drawn tree nobody notices until it is too late.</p>
              <p className="cut-step cut-step-2">Wailing Tree gives every caller a backup from outside their own branch. The backup calls the list instead, and the drill shows you exactly who would have been missed.</p>
            </div>
          </div>
          <MiniTree />
        </div>
      </section>

      <section className="storm-band" aria-labelledby="storm-title">
        <div className="storm-sky" aria-hidden="true">
          <Lightning color="#ff7a52" bolts={2} spread={0.9} xOffset={0.4} angle={6} intensity={0.6} speed={0.5} fade={0.45} opacity={0.5} clickStrike={false} mouseInteraction={false} />
        </div>
        <div className="storm-inner">
          <p className="eyebrow">The proof</p>
          <h2 id="storm-title" className="display storm-title">
            <span className="mask"><span className="line">When {STORM_ZONE}</span></span>
            <span className="mask"><span className="line">goes dark.</span></span>
          </h2>
          <p className="storm-lede">
            On the demo roster the coordinator, {storm.coordinator}, lives on {STORM_ZONE}. A storm takes out the whole street, and {storm.deputy} starts the call-out as second coordinator.
            Of the {storm.outside} people who still have power, this many never hear the message:
          </p>
          {storm.usual !== null && storm.zoned !== null && (
            <div className="storm-numbers">
              <div className="storm-number bad">
                <span className="big num"><CountUp to={storm.usual} duration={1.6} /></span>
                <span>with backups chosen the usual way</span>
              </div>
              <div className="storm-number good">
                <span className="big num"><CountUp from={storm.usual} to={storm.zoned} direction="up" duration={2.2} delay={0.6} /></span>
                <span>with each backup picked from a different zone</span>
              </div>
            </div>
          )}
          <p className="storm-fine">One drill with no other unanswered calls. The demo roster and its zones are fictional.</p>
          <ClickSpark sparkColor={['#ff7a52', '#c8f53a']} sparkSize={16} sparkRadius={42} sparkCount={12}>
            <button className="cta storm-cta" onClick={onStorm}>Run this storm yourself</button>
          </ClickSpark>
        </div>
      </section>

      <section className="features" aria-labelledby="features-title">
        <p className="eyebrow">What it does</p>
        <h2 id="features-title" className="display">Everything a call-out needs, checked.</h2>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <SpotlightCard
              key={f.title}
              className={`feature f${i}`}
              spotlightColor={i % 2 ? '#8fe9ff' : '#c8f53a'}
              intensity={0.22}
              style={{ '--spotlight-card-surface': '#0d1611', '--spotlight-card-border': 'rgba(200, 245, 58, 0.18)' } as React.CSSProperties}
            >
              <Glyph kind={f.glyph} />
              <span className="feature-index num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </SpotlightCard>
          ))}
        </div>
      </section>
    </div>
  )
}

function MiniTree() {
  return (
    <svg className="mini-tree" viewBox="0 0 300 360" role="img" aria-label="A small call tree where one caller does not answer and their backup calls their list instead.">
      <path className="mt-branch" pathLength={1} d="M150 340 L150 300" />
      <path className="mt-branch" pathLength={1} d="M150 300 C150 250 60 260 60 210" />
      <path className="mt-branch" pathLength={1} d="M150 300 L150 210" />
      <path className="mt-branch" pathLength={1} d="M150 300 C150 250 240 260 240 210" />
      <path className="mt-branch" pathLength={1} d="M60 210 C60 160 30 160 30 110" />
      <path className="mt-branch" pathLength={1} d="M60 210 C60 160 90 160 90 110" />
      <path className="mt-branch mt-sub" pathLength={1} d="M150 210 C150 160 120 160 120 110" />
      <path className="mt-branch mt-sub" pathLength={1} d="M150 210 C150 160 180 160 180 110" />
      <path className="mt-branch" pathLength={1} d="M240 210 C240 160 210 160 210 110" />
      <path className="mt-branch" pathLength={1} d="M240 210 C240 160 270 160 270 110" />
      <path className="mt-arc" pathLength={1} d="M60 210 Q90 40 120 110" />
      <path className="mt-arc" pathLength={1} d="M60 210 Q120 20 180 110" />
      <circle className="mt-node" cx="150" cy="300" r="10" />
      <circle className="mt-node" cx="60" cy="210" r="8" />
      <circle className="mt-node mt-b" cx="150" cy="210" r="8" />
      <circle className="mt-node" cx="240" cy="210" r="8" />
      <circle className="mt-node" cx="30" cy="110" r="7" />
      <circle className="mt-node" cx="90" cy="110" r="7" />
      <circle className="mt-node mt-sub mt-sub-node" cx="120" cy="110" r="7" />
      <circle className="mt-node mt-sub mt-sub-node" cx="180" cy="110" r="7" />
      <circle className="mt-node" cx="210" cy="110" r="7" />
      <circle className="mt-node" cx="270" cy="110" r="7" />
    </svg>
  )
}

function Glyph({ kind }: { kind: string }) {
  const paths: Record<string, JSX.Element> = {
    backup: <><path d="M8 40 L24 20 L40 40" /><path className="ice" d="M8 40 Q24 2 40 40" /></>,
    deputy: <><circle cx="16" cy="24" r="7" /><circle className="ice" cx="34" cy="24" r="7" /><path d="M23 24 h4" /></>,
    storm: <path d="M28 4 L14 26 H24 L18 44 L36 18 H26 Z" />,
    risk: <><circle cx="12" cy="12" r="5" /><circle className="ice" cx="36" cy="12" r="5" /><circle cx="12" cy="36" r="5" /><circle className="flare" cx="36" cy="36" r="5" /></>,
    card: <><rect x="8" y="10" width="32" height="28" rx="2" /><path d="M14 20 h20 M14 28 h12" /></>,
    offline: <><path d="M6 18 Q24 2 42 18 M12 25 Q24 14 36 25 M18 32 Q24 27 30 32" /><path className="flare" d="M8 42 L40 8" /></>,
  }
  return <svg className="glyph" viewBox="0 0 48 48" aria-hidden="true">{paths[kind]}</svg>
}

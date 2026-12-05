import Lightning from './bits/Lightning.js'
import DecryptedText from './bits/DecryptedText.js'
import ClickSpark from './bits/ClickSpark.js'
import Noise from './bits/Noise.js'
import HeroTree from './HeroTree.js'

interface Props {
  onTryDrill: () => void
}

export default function Hero({ onTryDrill }: Props) {
  const small = window.matchMedia('(max-width: 640px)').matches
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return (
    <header className="hero">
      <div className="hero-sky" aria-hidden="true">
        <Lightning color="#8fe9ff" xOffset={small ? -0.2 : 0.1} angle={-8} size={1.1} intensity={0.75} glow={1.2} speed={0.6} branches={0.7} fade={0.35} opacity={0.6} mouseStrength={0.6} dpr={small ? 1 : undefined} />
      </div>
      <Noise opacity={0.12} fps={12} blendMode="overlay" className="hero-noise" />
      <nav className="hero-nav" aria-label="Page">
        <a href="#top" className="hero-mark">Wailing Tree</a>
        <div className="hero-links">
          <a href="#story">How it works</a>
          <a href="#tool">Open the tool</a>
        </div>
      </nav>
      <div className="hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">A phone tree that checks itself</p>
          <h1 className="hero-title">
            <DecryptedText text="Who does your" animateOn="view" sequential speed={40} revealDirection="start" characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&" encryptedClassName="scramble" />
            <span className="hero-tape">phone tree</span> <span className="hero-tape">miss?</span>
          </h1>
          <p className="hero-lede">
            Wailing Tree builds the call tree for your school, troop or street, gives every caller a backup, and rehearses the call-out so you find the gaps before a storm does.
          </p>
          <div className="hero-actions">
            <ClickSpark sparkColor={['#c8f53a', '#8fe9ff']} sparkSize={16} sparkRadius={42} sparkCount={12} glow={0.6}>
              <button className="cta" onClick={onTryDrill}>Run a drill on the demo roster</button>
            </ClickSpark>
            <a className="ghost-link" href="#tool">Build your own tree</a>
          </div>
          <p className="hero-note">{reduced ? '' : 'Click anywhere in the sky to strike. '}Nothing you type leaves this browser.</p>
        </div>
        <HeroTree />
      </div>
    </header>
  )
}

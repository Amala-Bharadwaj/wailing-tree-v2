export function MiniTree() {
  return (
    <svg className="mini-tree" viewBox="0 0 300 360" role="img" aria-label="A small call tree where one caller does not answer and their whole list never hears the message.">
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
      <circle className="mt-node" cx="150" cy="300" r="10" />
      <circle className="mt-node" cx="60" cy="210" r="8" />
      <circle className="mt-node mt-b" cx="150" cy="210" r="8" />
      <circle className="mt-node" cx="240" cy="210" r="8" />
      <circle className="mt-node" cx="30" cy="110" r="7" />
      <circle className="mt-node" cx="90" cy="110" r="7" />
      <circle className="mt-node mt-sub" cx="120" cy="110" r="7" />
      <circle className="mt-node mt-sub" cx="180" cy="110" r="7" />
      <circle className="mt-node" cx="210" cy="110" r="7" />
      <circle className="mt-node" cx="270" cy="110" r="7" />
    </svg>
  )
}

export function Glyph({ kind }: { kind: string }) {
  const paths: Record<string, JSX.Element> = {
    roster: <><circle cx="10" cy="12" r="3.5" /><circle cx="10" cy="24" r="3.5" /><circle className="ice" cx="10" cy="36" r="3.5" /><path d="M20 12 h20 M20 24 h20 M20 36 h14" /></>,
    tree: <><path d="M24 44 V28 M24 28 L10 12 M24 28 V8 M24 28 L38 12" /><circle cx="10" cy="12" r="3" /><circle cx="24" cy="8" r="3" /><circle className="ice" cx="38" cy="12" r="3" /></>,
    backup: <><path d="M8 40 L24 20 L40 40" /><path className="ice" d="M8 40 Q24 2 40 40" /></>,
    deputy: <><circle cx="16" cy="24" r="7" /><circle className="ice" cx="34" cy="24" r="7" /><path d="M23 24 h4" /></>,
    storm: <path d="M28 4 L14 26 H24 L18 44 L36 18 H26 Z" />,
    risk: <><circle cx="12" cy="12" r="5" /><circle className="ice" cx="36" cy="12" r="5" /><circle cx="12" cy="36" r="5" /><circle className="flare" cx="36" cy="36" r="5" /></>,
    card: <><rect x="8" y="10" width="32" height="28" rx="2" /><path d="M14 20 h20 M14 28 h12" /></>,
    offline: <><path d="M6 18 Q24 2 42 18 M12 25 Q24 14 36 25 M18 32 Q24 27 30 32" /><path className="flare" d="M8 42 L40 8" /></>,
  }
  return <svg className="glyph" viewBox="0 0 48 48" aria-hidden="true">{paths[kind]}</svg>
}

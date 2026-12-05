import { useMemo } from 'react'
import type { Roster, TreeNode, CallTree, Member } from '../core/model.js'
import { buildTree } from '../core/tree.js'
import { assignBackups } from '../core/backups.js'
import './print.css'

interface Props {
  roster: Roster
  k: number
  rootId: string
  deputyId?: string
  zoneAware: boolean
}

interface CardData {
  member: Member
  calledBy: Member | null
  mustCall: Member[]
  backup: Member | null
  root: Member
  deputy: Member | null
  rootList: Member[]
}

export default function PrintView({ roster, k, rootId, deputyId, zoneAware }: Props) {
  const { error, cards } = useMemo(() => {
    if (!rootId || roster.length === 0) {
      return { error: 'Add members on the Roster tab, including at least one who can make calls, to make call cards.', tree: null, cards: [] }
    }
    const r1 = buildTree(roster, k, rootId)
    if (!r1.ok) return { error: errorMessage(r1.error), tree: null, cards: [] }
    const r2 = assignBackups(r1.value, roster, { preferOtherZone: zoneAware })
    if (!r2.ok) return { error: errorMessage(r2.error), tree: null, cards: [] }
    const finalTree = r2.value
    const cardData = roster.map(m => buildCard(m, finalTree, roster, deputyId))
    return { tree: finalTree, cards: cardData, error: null }
  }, [roster, k, rootId, deputyId, zoneAware])

  return (
    <section>
      <div className="section-head screen-only">
        <h2>Call cards</h2>
        <p className="lede">
          Each member gets one card that says who calls them, who they call, and who takes over their list if they do not answer.
          Cards print in plain black on white, one per page, ready to cut out and hand round.
        </p>
      </div>

      {error ? (
        <div className="warning screen-only" role="alert">{error}</div>
      ) : (
        <>
          <div className="toolbar screen-only">
            <button className="primary" onClick={() => window.print()}>Print {cards.length} cards</button>
          </div>
          <div className="cards-container">
            {cards.map(card => (
              <MemberCard key={card.member.id} card={card} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function MemberCard({ card }: { card: CardData }) {
  const { member, calledBy, mustCall, backup, root, deputy, rootList } = card
  const isRoot = member.id === root.id
  const isDeputy = deputy !== null && member.id === deputy.id

  return (
    <div className="card">
      <div className="card-header">
        <h3>{member.name}</h3>
        <p className="phone num">{member.phone}</p>
      </div>

      <div className="card-section">
        <h4>You are called by</h4>
        {calledBy ? (
          <p className="row"><span>{calledBy.name}</span><span className="num">{calledBy.phone}</span></p>
        ) : (
          <p><strong>Nobody. You start the call-out.</strong></p>
        )}
      </div>

      {mustCall.length > 0 && (
        <div className="card-section">
          <h4>You call</h4>
          <ol>
            {mustCall.map(m => (
              <li key={m.id} className="row"><span>{m.name}</span><span className="num">{m.phone}</span></li>
            ))}
          </ol>
        </div>
      )}

      {mustCall.length > 0 && backup && (
        <div className="card-section">
          <h4>If you do not answer</h4>
          <p><strong>{backup.name}</strong> ({backup.phone}) takes over your whole list and calls everyone on it.</p>
        </div>
      )}

      {isRoot && deputy && (
        <div className="card-section">
          <h4>If you cannot be reached</h4>
          <p><strong>{deputy.name}</strong> ({deputy.phone}) starts the call-out instead.</p>
        </div>
      )}

      {isDeputy && (
        <div className="card-section">
          <h4>If {root.name} cannot be reached</h4>
          <p>You start the call-out by calling {root.name}'s list:</p>
          <ol>
            {rootList.map(m => (
              <li key={m.id} className="row"><span>{m.name}</span><span className="num">{m.phone}</span></li>
            ))}
          </ol>
        </div>
      )}

      {mustCall.length > 0 && (
        <div className="card-section">
          <h4>After everyone is reached</h4>
          <p>Call <strong>{root.name}</strong> at {root.phone} to confirm.</p>
        </div>
      )}

      {mustCall.length === 0 && (
        <div className="card-section">
          <h4>After you are reached</h4>
          <p>Call <strong>{root.name}</strong> at {root.phone} to confirm.</p>
        </div>
      )}
    </div>
  )
}

function buildCard(member: Member, tree: CallTree, roster: Roster, deputyId?: string): CardData {
  const node = tree.index.get(member.id)!
  const parentNode = findParent(tree.root, member.id)
  const calledBy = parentNode ? roster.find(m => m.id === parentNode.memberId) ?? null : null
  const mustCall = node.children.map(c => roster.find(m => m.id === c.memberId)!).filter(Boolean)
  const backup = node.backup ? roster.find(m => m.id === node.backup) ?? null : null
  const root = roster.find(m => m.id === tree.root.memberId)!
  const deputy = deputyId ? roster.find(m => m.id === deputyId) ?? null : null
  const rootList = deputy && member.id === deputy.id
    ? tree.root.children.map(c => roster.find(m => m.id === c.memberId)!).filter(Boolean)
    : []
  return { member, calledBy, mustCall, backup, root, deputy, rootList }
}

function findParent(root: TreeNode, childId: string): TreeNode | null {
  if (root.memberId === childId) return null
  if (root.children.some(c => c.memberId === childId)) return root
  for (const child of root.children) {
    const found = findParent(child, childId)
    if (found) return found
  }
  return null
}

function errorMessage(error: { kind: string; [k: string]: unknown }): string {
  switch (error.kind) {
    case 'InvalidFanoutError': return 'Each caller must make between 2 and 6 calls.'
    case 'InvalidRootError': return 'The chosen starting person cannot make calls. Pick someone else.'
    case 'InsufficientCapacityError': return 'There are not enough callers to reach everyone. Allow more calls per caller or mark more members as able to call.'
    case 'NoBackupAvailableError': return 'At least one caller has nobody suitable to act as their backup. Mark more members as able to call.'
    default: return `Something went wrong building the tree (${error.kind}).`
  }
}

/** Extract all phone numbers that appear in the card's output. Used by property tests. */
export function extractCardPhones(card: CardData): string[] {
  const phones: string[] = []
  if (card.calledBy) phones.push(card.calledBy.phone)
  for (const m of card.mustCall) phones.push(m.phone)
  if (card.backup) phones.push(card.backup.phone)
  phones.push(card.root.phone)
  if (card.deputy) phones.push(card.deputy.phone)
  for (const m of card.rootList) phones.push(m.phone)
  return phones
}

/** Re-export buildCard for property tests */
export { buildCard }

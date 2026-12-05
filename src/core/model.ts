/** A person on the roster. */
export interface Member {
  id: string
  name: string
  phone: string
  canCall: boolean
  note?: string
  /** Street, building or phone carrier that can fail all at once. */
  zone?: string
}

/** An ordered list of members. */
export type Roster = Member[]

/** A node in the call tree. */
export interface TreeNode {
  memberId: string
  children: TreeNode[]
  /** Set iff children.length > 0. memberId of the member who takes over if this caller does not answer. */
  backup?: string
}

/** A built call tree with an index for O(1) lookup. */
export interface CallTree {
  root: TreeNode
  index: Map<string, TreeNode>
}

/** All typed errors the core can produce. */
export type CoreError =
  | { kind: 'DuplicateIdError'; id: string }
  | { kind: 'InvalidMemberError'; id: string; field: string }
  | { kind: 'ParseError'; row: number; field: string; message: string }
  | { kind: 'InvalidRootError'; rootId: string }
  | { kind: 'InvalidFanoutError'; k: number }
  | { kind: 'InsufficientCapacityError'; needed: number; available: number }
  | { kind: 'NoBackupAvailableError'; callerId: string }
  | { kind: 'MemberNotFoundError'; id: string }
  | { kind: 'InvalidParamsError'; field: string; message: string }

/** Discriminated union result type. No thrown errors cross public API boundaries. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: CoreError }

export function ok<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function err(error: CoreError): Result<never> {
  return { ok: false, error }
}

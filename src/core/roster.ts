import type { Member, Roster, Result } from './model.js'
import { ok, err } from './model.js'

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Validates an array of Member objects, checking for empty required fields
 * and duplicate ids. Returns a typed error on the first violation found.
 */
export function validateRoster(members: Member[]): Result<Roster> {
  const seen = new Set<string>()
  for (const m of members) {
    if (!m.id)    return err({ kind: 'InvalidMemberError', id: m.id,   field: 'id' })
    if (!m.name)  return err({ kind: 'InvalidMemberError', id: m.id,   field: 'name' })
    if (!m.phone) return err({ kind: 'InvalidMemberError', id: m.id,   field: 'phone' })
    if (seen.has(m.id)) return err({ kind: 'DuplicateIdError', id: m.id })
    seen.add(m.id)
  }
  return ok(members)
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Parses a CSV string (RFC 4180, supports embedded newlines in quoted fields). */
export function parseCsv(csv: string): Result<Roster> {
  if (csv.trim() === '') return ok([])

  const rowsResult = parseCsvRows(csv)
  if (!rowsResult.ok) return rowsResult
  const rows = rowsResult.value

  if (rows.length === 0) return ok([])

  const headers = rows[0].map(h => h.toLowerCase().trim())

  const colId      = headers.indexOf('id')
  const colName    = headers.indexOf('name')
  const colPhone   = headers.indexOf('phone')
  const colCanCall = headers.indexOf('cancall')
  const colNote    = headers.indexOf('note')
  const colZone    = headers.indexOf('zone')

  for (const [col, label] of [[colId, 'id'], [colName, 'name'], [colPhone, 'phone'], [colCanCall, 'canCall']] as [number, string][]) {
    if (col === -1) return err({ kind: 'ParseError', row: 0, field: label, message: `Missing required header column: ${label}` })
  }

  const members: Member[] = []
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i]

    const rawCanCall = (cells[colCanCall] ?? '').trim().toLowerCase()
    const canCall = parseCanCall(rawCanCall)
    if (canCall === null) {
      return err({ kind: 'ParseError', row: i, field: 'canCall', message: `Cannot parse canCall value: "${cells[colCanCall]}"` })
    }

    const member: Member = {
      id:      cells[colId]    ?? '',
      name:    cells[colName]  ?? '',
      phone:   cells[colPhone] ?? '',
      canCall,
    }
    if (colNote !== -1 && cells[colNote] !== undefined && cells[colNote] !== '') {
      member.note = cells[colNote]
    }
    if (colZone !== -1 && cells[colZone] !== undefined && cells[colZone] !== '') {
      member.zone = cells[colZone]
    }
    members.push(member)
  }

  return validateRoster(members)
}

/** Serializes a Roster to a CSV string (RFC 4180, CRLF line endings). */
export function serializeCsv(roster: Roster): string {
  const hasNote = roster.some(m => m.note !== undefined)
  const hasZone = roster.some(m => m.zone !== undefined)
  const headers = ['id', 'name', 'phone', 'canCall']
  if (hasNote) headers.push('note')
  if (hasZone) headers.push('zone')
  const rows: string[] = [headers.join(',')]

  for (const m of roster) {
    const cells = [m.id, m.name, m.phone, String(m.canCall)]
    if (hasNote) cells.push(m.note ?? '')
    if (hasZone) cells.push(m.zone ?? '')
    rows.push(cells.map(csvQuote).join(','))
  }

  return rows.join('\r\n') + '\r\n'
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

/** Parses a JSON string into a Roster, validating each member. */
export function parseJson(json: string): Result<Roster> {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return err({ kind: 'ParseError', row: -1, field: '', message: 'Invalid JSON' })
  }

  if (!Array.isArray(parsed)) {
    return err({ kind: 'ParseError', row: -1, field: '', message: 'Expected a JSON array' })
  }

  const members: Member[] = []
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as Record<string, unknown>
    if (typeof item !== 'object' || item === null) {
      return err({ kind: 'ParseError', row: i, field: '', message: 'Each element must be an object' })
    }
    for (const field of ['id', 'name', 'phone'] as const) {
      if (typeof item[field] !== 'string') {
        return err({ kind: 'ParseError', row: i, field, message: `Field "${field}" must be a string` })
      }
    }
    if (typeof item['canCall'] !== 'boolean') {
      return err({ kind: 'ParseError', row: i, field: 'canCall', message: 'Field "canCall" must be a boolean' })
    }
    if (item['note'] !== undefined && typeof item['note'] !== 'string') {
      return err({ kind: 'ParseError', row: i, field: 'note', message: 'Field "note" must be a string if present' })
    }
    if (item['zone'] !== undefined && typeof item['zone'] !== 'string') {
      return err({ kind: 'ParseError', row: i, field: 'zone', message: 'Field "zone" must be a string if present' })
    }

    const member: Member = {
      id:      item['id']    as string,
      name:    item['name']  as string,
      phone:   item['phone'] as string,
      canCall: item['canCall'] as boolean,
    }
    if (item['note'] !== undefined) member.note = item['note'] as string
    if (item['zone'] !== undefined) member.zone = item['zone'] as string
    members.push(member)
  }

  return validateRoster(members)
}

/** Serializes a Roster to a JSON string. */
export function serializeJson(roster: Roster): string {
  return JSON.stringify(roster, null, 2)
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Parses a full CSV string into rows of string fields.
 * Handles RFC 4180 quoting including embedded newlines in quoted fields.
 */
function parseCsvRows(csv: string): Result<string[][]> {
  const rows: string[][] = []
  let pos = 0
  const len = csv.length

  while (pos < len) {
    const { fields, next } = parseCsvRecord(csv, pos, len)
    pos = next
    if (fields.length > 0) rows.push(fields)
  }

  return ok(rows)
}

function parseCsvRecord(csv: string, start: number, len: number): { fields: string[]; next: number } {
  const fields: string[] = []
  let pos = start

  while (pos <= len) {
    if (pos === len) {
      // End of input after a trailing comma
      fields.push('')
      break
    }

    if (csv[pos] === '"') {
      // Quoted field
      pos++ // skip opening quote
      let field = ''
      while (pos < len) {
        if (csv[pos] === '"') {
          if (pos + 1 < len && csv[pos + 1] === '"') {
            field += '"'
            pos += 2
          } else {
            pos++ // skip closing quote
            break
          }
        } else {
          field += csv[pos]
          pos++
        }
      }
      fields.push(field)
      // Skip delimiter or end-of-record
      if (pos < len && csv[pos] === ',') {
        pos++
      } else if (pos < len && csv[pos] === '\r' && pos + 1 < len && csv[pos + 1] === '\n') {
        pos += 2
        break
      } else if (pos < len && csv[pos] === '\n') {
        pos++
        break
      } else {
        // end of string after closing quote
        break
      }
    } else {
      // Unquoted field - read until comma or end-of-record
      const fieldStart = pos
      while (pos < len && csv[pos] !== ',' && csv[pos] !== '\r' && csv[pos] !== '\n') {
        pos++
      }
      fields.push(csv.slice(fieldStart, pos))

      if (pos < len && csv[pos] === ',') {
        pos++
      } else if (pos < len && csv[pos] === '\r' && pos + 1 < len && csv[pos + 1] === '\n') {
        pos += 2
        break
      } else if (pos < len && csv[pos] === '\n') {
        pos++
        break
      } else {
        break
      }
    }
  }

  return { fields, next: pos }
}

/** Quotes a CSV field value if it contains comma, double-quote, or newline. */
function csvQuote(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return '"' + value.replace(/"/g, '""') + '"'
  }
  return value
}

function parseCanCall(raw: string): boolean | null {
  if (raw === 'true'  || raw === '1' || raw === 'yes') return true
  if (raw === 'false' || raw === '0' || raw === 'no')  return false
  return null
}

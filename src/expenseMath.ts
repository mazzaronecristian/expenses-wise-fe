export type Period = 'day' | 'week' | 'month' | 'custom'
export type DateRange = { start: string; end: string }
export type SplitMode = 'equal' | 'exact'

export interface Share {
  id: string
  name: string
  amount: number
  received: boolean
}

export interface Expense {
  id: string
  description: string
  amount: number
  date: string
  category: string
  avoidable: boolean
  splitMode: SplitMode | null
  shares: Share[]
}

const currency = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })

export const euro = (cents: number) => currency.format(cents / 100)
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`

export function parseCents(input: string): number | undefined {
  const match = input.trim().match(/^(\d+)(?:[,.](\d{1,2}))?$/)
  if (!match) return undefined

  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : undefined
}

export function equalShares(total: number, parts: number): number[] {
  const base = Math.floor(total / parts)
  const remainder = total % parts
  return Array.from({ length: parts }, (_, index) => base + Number(index < remainder))
}

export function expenseAmounts(expense: Expense) {
  let received = 0
  let pending = 0

  for (const share of expense.shares) {
    if (share.received) received += share.amount
    else pending += share.amount
  }

  return {
    spent: expense.amount - received,
    own: expense.amount - received - pending,
    received,
    pending,
  }
}

export function dateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const today = () => dateKey(new Date())

function calendarDate(key: string): Date {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number)
  const date = new Date(2000, 0, 1, 12)
  date.setFullYear(year, month - 1, day)
  return date
}

export function validDate(key: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(key) && !key.startsWith('0000') && dateKey(calendarDate(key)) === key
  )
}

export function formatDate(key: string, options: Intl.DateTimeFormatOptions): string {
  return calendarDate(key).toLocaleDateString('it-IT', options)
}

export function periodRange(period: Exclude<Period, 'custom'>, anchor: string): DateRange {
  if (period === 'day') return { start: anchor, end: anchor }

  const date = calendarDate(anchor)
  if (period === 'week') {
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    const start = dateKey(date)
    date.setDate(date.getDate() + 6)
    return { start, end: dateKey(date) }
  }

  date.setDate(1)
  const start = dateKey(date)
  date.setMonth(date.getMonth() + 1, 0)
  return { start, end: dateKey(date) }
}

export function adjacentPeriod(period: Exclude<Period, 'custom'>, anchor: string, step: number) {
  const date = calendarDate(anchor)
  if (period === 'month') {
    date.setDate(1)
    date.setMonth(date.getMonth() + step)
  } else {
    date.setDate(date.getDate() + step * (period === 'week' ? 7 : 1))
  }
  const key = dateKey(date)
  return validDate(key) ? key : anchor
}

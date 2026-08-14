/**
 * Date helpers. Everything the app stores is a plain calendar date (YYYY-MM-DD)
 * in the user's own timezone — a meal planned for Thursday must stay on
 * Thursday regardless of UTC offset, so these deliberately avoid toISOString().
 */

const DAY_MS = 24 * 60 * 60 * 1000

export type IsoDate = string // YYYY-MM-DD

export function toIsoDate(date: Date): IsoDate {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function fromIsoDate(iso: IsoDate): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function today(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function addDays(date: Date, days: number): Date {
  // Rebuild from parts rather than adding milliseconds so DST transitions
  // don't shift the result by an hour and land on the wrong day.
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** `weekStartsOn`: 0 = Sunday, 1 = Monday. */
export function startOfWeek(date: Date, weekStartsOn = 1): Date {
  const diff = (date.getDay() - weekStartsOn + 7) % 7
  return addDays(date, -diff)
}

export function weekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function isSameDay(a: Date, b: Date): boolean {
  return toIsoDate(a) === toIsoDate(b)
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS)
}

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_MONTH = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export function shortDayName(date: Date): string {
  return SHORT_DAY[date.getDay()]
}

export function shortMonthName(date: Date): string {
  return SHORT_MONTH[date.getMonth()]
}

/** "Thursday, Aug 13" — the greeting line on the Recipes screen. */
export function longDateLabel(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
}

/** "Aug 10 – 16" or "Aug 28 – Sep 3" when the week straddles a month. */
export function weekRangeLabel(start: Date): string {
  const end = addDays(start, 6)
  const left = `${shortMonthName(start)} ${start.getDate()}`
  const right =
    start.getMonth() === end.getMonth()
      ? String(end.getDate())
      : `${shortMonthName(end)} ${end.getDate()}`
  return `${left} – ${right}`
}

/** "This week", "Next week", "Last week", else the date range. */
export function weekHeading(start: Date, weekStartsOn = 1): string {
  const currentWeek = startOfWeek(today(), weekStartsOn)
  const offset = Math.round(daysBetween(currentWeek, start) / 7)
  if (offset === 0) return 'This week'
  if (offset === 1) return 'Next week'
  if (offset === -1) return 'Last week'
  return weekRangeLabel(start)
}

/** Mirrors the mockup: 240 -> "4 hr", 35 -> "35 min". */
export function formatCookTime(minutes: number | null): string {
  if (minutes === null || minutes <= 0) return '—'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round((minutes / 60) * 10) / 10
  return `${hours} hr`
}

/** "just now", "2 days ago", "Aug 3" — used under the Made counter. */
export function relativeDay(iso: string | null): string | null {
  if (!iso) return null
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return null
  const days = daysBetween(
    new Date(then.getFullYear(), then.getMonth(), then.getDate()),
    today(),
  )
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 14) return 'last week'
  return `${shortMonthName(then)} ${then.getDate()}`
}

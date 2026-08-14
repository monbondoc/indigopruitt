import { createContext, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { addDays, startOfWeek, today, toIsoDate, type IsoDate } from '@/lib/dates'

interface WeekContextValue {
  /** Monday of the week being viewed, as YYYY-MM-DD. */
  weekStart: IsoDate
  weekStartDate: Date
  shiftWeek: (weeks: number) => void
  goToCurrentWeek: () => void
  isCurrentWeek: boolean
}

const WeekContext = createContext<WeekContextValue | null>(null)

/**
 * Which week the plan and the grocery list are both looking at.
 *
 * Lives above the router so paging to next week on the Week tab and then
 * switching to Groceries shows that same week's list, rather than snapping
 * back to today.
 */
export function WeekProvider({ children }: { children: ReactNode }) {
  const [weekStartDate, setWeekStartDate] = useState(() => startOfWeek(today()))

  const value = useMemo<WeekContextValue>(() => {
    const current = startOfWeek(today())
    return {
      weekStart: toIsoDate(weekStartDate),
      weekStartDate,
      shiftWeek: (weeks) => setWeekStartDate((date) => addDays(date, weeks * 7)),
      goToCurrentWeek: () => setWeekStartDate(current),
      isCurrentWeek: toIsoDate(weekStartDate) === toIsoDate(current),
    }
  }, [weekStartDate])

  return <WeekContext.Provider value={value}>{children}</WeekContext.Provider>
}

export function useWeek(): WeekContextValue {
  const context = useContext(WeekContext)
  if (!context) throw new Error('useWeek must be used inside <WeekProvider>')
  return context
}

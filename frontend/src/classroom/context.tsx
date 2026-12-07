import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { listClasses, presentToday, type ClassRoom, type Student } from './api'

/**
 * The teacher's classes and the one chosen for today.
 *
 * One class is picked once and is then the class of every tool and game: the
 * picker, the groups, the teams. The choice is remembered on this device
 * (it is the class in front of this board), the lists themselves come from
 * the server.
 *
 * Nothing is fetched until a screen that needs the classes asks: most visits
 * to the app never open a tool.
 */

interface ClassroomValue {
  /** null while not loaded yet. */
  classes: ClassRoom[] | null
  failed: boolean
  selected: ClassRoom | null
  /** The selected class without those away today. */
  present: Student[]
  select: (id: string) => void
  /** Ask the server again. */
  reload: () => Promise<void>
  /** A class the server just returned (created, renamed, marked). */
  put: (room: ClassRoom) => void
  forget: (id: string) => void
  /** Called by screens that need the classes, to load them the first time. */
  want: () => void
}

const ClassroomContext = createContext<ClassroomValue | null>(null)

const PICK_KEY = 'akron.class.v1'

/** "8С" before "10А": the way a school counts, not the way bytes sort. */
const byName = (a: ClassRoom, b: ClassRoom) => a.name.localeCompare(b.name, 'kk', { numeric: true })

function readPick(userId: string): string {
  try {
    const all = JSON.parse(window.localStorage.getItem(PICK_KEY) || '{}') as Record<string, string>
    return all[userId] ?? ''
  } catch {
    return ''
  }
}

function writePick(userId: string, classId: string) {
  try {
    const all = JSON.parse(window.localStorage.getItem(PICK_KEY) || '{}') as Record<string, string>
    all[userId] = classId
    window.localStorage.setItem(PICK_KEY, JSON.stringify(all))
  } catch {
    /* private mode: the first class is picked each time */
  }
}

export function ClassroomProvider({ children }: { children: React.ReactNode }) {
  const { user } = useStore()
  const userId = user?.role === 'teacher' ? user.id : ''
  const [wanted, setWanted] = useState(false)
  const [classes, setClasses] = useState<ClassRoom[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [pick, setPick] = useState('')

  const reload = useCallback(async () => {
    if (!userId) return
    try {
      setClasses((await listClasses()).sort(byName))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [userId])

  // Another teacher signing in on this browser does not see the last one's.
  useEffect(() => {
    setClasses(null)
    setPick(userId ? readPick(userId) : '')
  }, [userId])

  useEffect(() => {
    if (wanted && userId && classes === null) void reload()
  }, [classes, reload, userId, wanted])

  const select = useCallback(
    (id: string) => {
      setPick(id)
      if (userId) writePick(userId, id)
    },
    [userId],
  )
  const put = useCallback((room: ClassRoom) => {
    setClasses((prev) => {
      const list = prev ?? []
      const next = list.some((c) => c.id === room.id)
        ? list.map((c) => (c.id === room.id ? room : c))
        : [...list, room]
      return next.sort(byName)
    })
  }, [])
  const forget = useCallback((id: string) => {
    setClasses((prev) => (prev ? prev.filter((c) => c.id !== id) : prev))
  }, [])
  const want = useCallback(() => setWanted(true), [])

  const selected = classes?.find((c) => c.id === pick) ?? classes?.[0] ?? null
  const value = useMemo<ClassroomValue>(
    () => ({
      classes,
      failed,
      selected,
      present: presentToday(selected),
      select,
      reload,
      put,
      forget,
      want,
    }),
    [classes, failed, selected, select, reload, put, forget, want],
  )
  return <ClassroomContext.Provider value={value}>{children}</ClassroomContext.Provider>
}

/** The classes, loaded on first use. */
export function useClassroom(): ClassroomValue {
  const value = useContext(ClassroomContext)
  if (!value) throw new Error('useClassroom must be used inside <ClassroomProvider>')
  const { want } = value
  useEffect(() => want(), [want])
  return value
}

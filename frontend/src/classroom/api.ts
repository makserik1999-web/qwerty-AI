/**
 * «Менің сыныптарым» on the server: /api/classes.
 *
 * The lists are the teacher's own and go nowhere else - in particular never
 * into a request for generation. Only the tools and games read them.
 */
import { request } from '../lib/api'

export interface Student {
  id: string
  /** «Аты Т.» - all the server keeps. */
  name: string
}

export interface ClassRoom {
  id: string
  name: string
  students: Student[]
  /** Ids of those away today; empty again tomorrow. */
  absent: string[]
  /** The last few splits into groups the teacher used, newest last. */
  recentGroups: string[][][]
  createdAt: string | null
  updatedAt: string | null
}

/** A student as sent: an id only for someone already in the class. */
export interface StudentDraft {
  id?: string
  name: string
}

export async function listClasses(): Promise<ClassRoom[]> {
  return (await request<{ items: ClassRoom[] }>('/classes')).items
}

export function createClass(name: string, students: StudentDraft[]): Promise<ClassRoom> {
  return request<ClassRoom>('/classes', { method: 'POST', body: JSON.stringify({ name, students }) })
}

export function updateClass(
  id: string,
  changes: { name?: string; students?: StudentDraft[] },
): Promise<ClassRoom> {
  return request<ClassRoom>(`/classes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  })
}

export function setAbsent(id: string, ids: string[]): Promise<ClassRoom> {
  return request<ClassRoom>(`/classes/${encodeURIComponent(id)}/absent`, {
    method: 'PUT',
    body: JSON.stringify({ ids }),
  })
}

/** Remember a split into groups that is being used, so the next avoids its pairs. */
export function recordGroups(id: string, groups: string[][]): Promise<ClassRoom> {
  return request<ClassRoom>(`/classes/${encodeURIComponent(id)}/groups`, {
    method: 'POST',
    body: JSON.stringify({ groups }),
  })
}

export async function deleteClass(id: string): Promise<void> {
  await request(`/classes/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** Who is in today: the list without those marked away. */
export function presentToday(room: ClassRoom | null): Student[] {
  if (!room) return []
  const away = new Set(room.absent)
  return room.students.filter((student) => !away.has(student.id))
}

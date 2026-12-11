export type Role = 'student' | 'teacher'

/** Who runs the service. Set only by a command on the server, never by the site. */
export type StaffRole = 'admin' | 'support'

/**
 * Content language. Explanations and assessments are produced in Kazakh or
 * Russian; `auto` is only valid as a request option.
 */
export type Lang = 'kk' | 'ru'
/** An explanation may also be in English (НЗМ teaches some subjects in it). */
export type ExplainLang = Lang | 'en'
export type LangChoice = ExplainLang | 'auto'

/** Interface language. English is available for the UI only, not for content. */
export type UiLang = Lang | 'en'

export type SubjectId =
  'math' | 'geometry' | 'physics' | 'chemistry' | 'biology' | 'informatics'

export type SceneId =
  | 'pythagoras'
  | 'quadratic'
  | 'circleArea'
  | 'photosynthesis'
  | 'newton'
  | 'derivative'
  | 'reaction'

/** A block of generated explanation text. Formulas are set apart from prose. */
export type ExplanationBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'formula'; text: string }
  | { kind: 'step'; title: string; text: string }

/** `text`: a student's written answer - no video was asked for, so none is
 *  missing, unlike `partial`, where the animation failed. */
export type ExplanationStatus = 'complete' | 'partial' | 'text'

export interface Explanation {
  id: string
  question: string
  subject: SubjectId
  lang: Lang
  createdAt: string
  status: ExplanationStatus
  saved: boolean

  /* A real answer has `markdown` and `videoUrl`: the model writes prose with
     formulas in it, and Manim renders an mp4 for that specific question.
     `blocks`, `scene` and `duration` belong to the seeded library data, which
     was authored before there was a server to ask - the landing page still
     plays those scenes, and the library switches over in Ф5. Exactly one of
     the two shapes is filled in for any given explanation. */

  /** Markdown as the model wrote it, with LaTeX for the formulas. */
  markdown?: string
  /** Served from /media, behind the session cookie. */
  videoUrl?: string

  blocks?: ExplanationBlock[]
  scene?: SceneId
  /** Seconds — the length of a built-in scene. */
  duration?: number

  /** Served from the answer library instead of being generated just now. */
  fromCache?: boolean
  /** "exact" or "semantic". A semantic hit answered a DIFFERENT wording. */
  cacheMatch?: string
  /** The stored question a semantic hit was matched against; for a topic hit,
   *  the topic it was filed under. */
  matchedQuestion?: string
  /** The topic video this is, which is what 👍/👎 rate. */
  videoCacheId?: string
  rating?: { up: number; down: number; mine: number } | null
  /** The chat it was filed under, so the history can open it again. */
  chatId?: string
  /** The message that carried it. Saving is addressed by this, not by a copy. */
  messageId?: string
}

export interface Conversation {
  id: string
  title: string
  createdAt: string
  explanationId: string
}

export type AssessmentType = 'sor' | 'soch' | 'quiz'
export type Difficulty = 'easy' | 'medium' | 'hard'

export interface AssessmentQuestion {
  id: string
  text: string
  marks: number
  hint?: string
}

export interface Assessment {
  id: string
  subject: SubjectId
  grade: number
  topic: string
  type: AssessmentType
  difficulty: Difficulty
  lang: Lang
  questions: AssessmentQuestion[]
  /** 2-нұсқа, when the paper was written in two variants; empty otherwise. */
  variant2?: AssessmentQuestion[]
  createdAt: string
}

/* Қысқа мерзімді жоспар ------------------------------------------------- */

/** Which part of the lesson a stage belongs to. The form has these three and
 *  in this order; the table is read top to bottom as the lesson runs. */
export type LessonPhase = 'start' | 'middle' | 'end'

export interface LessonStage {
  id: string
  phase: LessonPhase
  title: string
  minutes: number
  /** Both columns, always. A stage where the students only listen is the one
   *  thing this document exists to prevent, so neither side is optional. */
  teacher: string
  student: string
  assessment: string
  resources: string
}

export interface LessonObjective {
  /** grade.section.subsection.item, e.g. 8.2.1.4 - empty when the model was
   *  not sure enough to claim one. A teacher can look a code up; they cannot
   *  take back a submitted document that carried an invented one. */
  code: string
  text: string
}

/** The document itself, as it is submitted. */
export interface LessonPlanDocument {
  section: string
  objectives: LessonObjective[]
  lesson_goal: string
  success_criteria: string[]
  values: string
  cross_curricular: string
  prior_knowledge: string
  stages: LessonStage[]
  differentiation: string
  assessment_plan: string
  health_safety: string
}

export interface LessonPlan {
  id: string
  subject: SubjectId
  grade: number
  topic: string
  lang: Lang
  duration: number
  plan: LessonPlanDocument
  /** What the stages added up to when it was generated. */
  minutesPlanned: number
  createdAt: string
  updatedAt: string
}

export interface User {
  id: string
  /** Derived from the email at signup; the account's stable handle. */
  username: string
  name: string
  email: string
  role: Role
  /** Only decides whether the admin link is shown; the server checks every request. */
  staffRole: StaffRole | null
  emailVerified: boolean
  /** 77071234567 once confirmed by SMS, otherwise null. */
  phone: string | null
  phoneVerified: boolean
  /** False for an account made with Google that never set a password. */
  hasPassword: boolean
  /** Has not agreed to the current privacy policy: the app asks first. */
  consentNeeded: boolean
  /** Must confirm the email address: the app shows only the confirm page. */
  verifyNeeded: boolean
  /** The mascot is shown; turned off in Settings, it is nowhere. */
  mascot: boolean
}

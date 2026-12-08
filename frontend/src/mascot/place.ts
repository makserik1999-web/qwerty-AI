/**
 * Where the mascot in the corner may appear.
 *
 *   home     the start page: there all the time, small and idle;
 *   allowed  only while a page says something is going on;
 *   never    where the teacher works or pays - editors of quizzes, plans and
 *            papers, payment, settings - and outside the signed-in app.
 *
 * The Generate and lesson-plan pages are "allowed": the form and the
 * finished document share a route there, and the page itself hides the
 * mascot once the document is on screen.
 */
export type Place = 'home' | 'allowed' | 'never'

const NEVER: RegExp[] = [
  /^\/app\/settings/,
  /^\/app\/billing/,
  // One quiz: its editor, and the results of a run.
  /^\/app\/quizzes\/[^/]+/,
  // A game on the board has its own host: the mascot inside the game.
  /^\/app\/games\/[^/]+/,
]

export function mascotPlace(pathname: string): Place {
  if (!pathname.startsWith('/app')) return 'never'
  if (pathname === '/app' || pathname === '/app/' || pathname.startsWith('/app/explain')) return 'home'
  if (NEVER.some((rule) => rule.test(pathname))) return 'never'
  return 'allowed'
}

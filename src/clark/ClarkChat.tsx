// Clark, the helper bubble on every screen. Tapping it opens a chat where the student
// asks about workouts, food, or anything else; each question goes to the app's server
// function with a description of the student and of the meal asked about, and Clark's
// reply appears below it. Clark only
// suggests: nothing in the app changes until the student changes it. The chat lasts
// while the app is open and is not saved.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { campusClock } from '../menuDisplay.ts'
import type { Profile } from '../profile/profileTypes.ts'
import type { Program } from '../train/programs.ts'
import { MAX_STUDENT_LENGTH, MAX_TURN_LENGTH, MAX_TURNS, type ChatTurn } from './askModel.ts'
import { describeStudent } from './clarkContext.ts'
import { describeTodaysFood, type ClarkFoodDay } from './clarkMenu.ts'
import { ClarkReplyText } from './ClarkReplyText.tsx'

type ChatProblem = 'resting' | 'busy' | 'unavailable' | 'offline'

const PROBLEM_TEXT: Record<ChatProblem, string> = {
  resting:
    "Clark is resting: he's on a free plan and has used up his questions for this minute. Try again in about a minute. (Clark is free, so this never costs money.)",
  busy: 'The free AI service Clark uses is busy right now. Try again in a few seconds.',
  unavailable: "Clark couldn't answer just now. Try again in a moment.",
  offline: "Clark couldn't be reached. Check your signal and try again.",
}

const EXAMPLE_QUESTIONS = [
  'What should I get for my next meal?',
  "My gym doesn't have one of my machines. What can I do instead?",
  'When should I add weight to an exercise?',
  'I want to do my first pull-up. Where do I start?',
]

/** Asks the server; returns Clark's reply or what went wrong. */
async function askClark(turns: ChatTurn[], student: string): Promise<string | ChatProblem> {
  try {
    const response = await fetch('/api/clark', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        turns: turns.slice(-MAX_TURNS),
        student: student.slice(0, MAX_STUDENT_LENGTH),
      }),
    })
    if (response.status === 429) return 'resting'
    if (response.status === 503) return 'busy'
    if (!response.ok) return 'unavailable'
    const data = (await response.json()) as { reply?: unknown }
    return typeof data.reply === 'string' && data.reply ? data.reply : 'unavailable'
  } catch {
    return 'offline'
  }
}

/** Clark's face: a speech bubble with eyes, in the style of the app's food buddies. */
function ClarkFace() {
  return (
    <svg className="clark-face" viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="M8 10h32a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H22l-9 8v-8H8a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4z"
        fill="#7b5cff"
        stroke="#1d1a2f"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <g className="buddy-eyes">
        <circle cx="18" cy="21" r="3.2" fill="#fff" />
        <circle cx="30" cy="21" r="3.2" fill="#fff" />
        <circle cx="18.6" cy="21.4" r="1.6" fill="#1d1a2f" />
        <circle cx="30.6" cy="21.4" r="1.6" fill="#1d1a2f" />
      </g>
      <path d="M20 27q4 3 8 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

type ClarkChatProps = {
  profile: Profile | null
  program: Program | null
  /** Today's menu and logs; the time is read when each question is sent. */
  foodDay: Omit<ClarkFoodDay, 'nowMinutes'>
}

/** What Clark is told with a question: the student, and the meal the chat is about. */
function describeForClark(
  { profile, program, foodDay }: ClarkChatProps,
  conversation: ChatTurn[],
): string {
  const studentTexts = conversation
    .filter((turn) => turn.role === 'student')
    .map((turn) => turn.text)
  const nowMinutes = campusClock(new Date()).minutes
  return `${describeStudent(profile, program)}\n\n${describeTodaysFood({ ...foodDay, nowMinutes }, profile, studentTexts)}`
}

export function ClarkChat(props: ClarkChatProps) {
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<ChatProblem | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  // The newest message (or "thinking") scrolls into view as the chat grows.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [turns, waiting, problem, open])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  async function send(conversation: ChatTurn[]) {
    setWaiting(true)
    setProblem(null)
    const result = await askClark(conversation, describeForClark(props, conversation))
    setWaiting(false)
    if (
      result === 'resting' ||
      result === 'busy' ||
      result === 'unavailable' ||
      result === 'offline'
    ) {
      setProblem(result)
      return
    }
    setTurns([...conversation, { role: 'clark', text: result }])
  }

  function ask(question: string) {
    const text = question.trim()
    if (!text || waiting) return
    const conversation: ChatTurn[] = [...turns, { role: 'student', text }]
    setTurns(conversation)
    setDraft('')
    void send(conversation)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    ask(draft)
  }

  const lastIsQuestion = turns.length > 0 && turns[turns.length - 1].role === 'student'

  return (
    <>
      {!open && (
        <button
          type="button"
          className="clark-bubble"
          aria-label="Ask Clark, the helper"
          onClick={() => setOpen(true)}
        >
          <ClarkFace />
        </button>
      )}
      {open && (
        <section className="clark-panel" role="dialog" aria-label="Chat with Clark">
          <header className="clark-header">
            <ClarkFace />
            <div>
              <h2>Clark</h2>
              <p className="clark-tagline">Ask about your workouts or food</p>
            </div>
            <button
              type="button"
              className="clark-close"
              aria-label="Close Clark"
              onClick={() => setOpen(false)}
            >
              ✕
            </button>
          </header>

          <div className="clark-messages" aria-live="polite">
            {turns.length === 0 && (
              <div className="clark-message clark-from-clark">
                <p>
                  Hi, I'm Clark! I know your profile, your training plan, and today's menu, so ask
                  me about your workouts, what to eat, or anything else. Try one of these:
                </p>
                <div className="clark-examples">
                  {EXAMPLE_QUESTIONS.map((question) => (
                    <button key={question} type="button" onClick={() => ask(question)}>
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((turn, index) =>
              turn.role === 'student' ? (
                <div key={index} className="clark-message clark-from-student">
                  <p>{turn.text}</p>
                </div>
              ) : (
                <div key={index} className="clark-message clark-from-clark">
                  <ClarkReplyText reply={turn.text} />
                </div>
              ),
            )}
            {waiting && (
              <p className="clark-thinking">
                Clark is thinking<span aria-hidden="true">…</span>
              </p>
            )}
            {problem && (
              <div className="clark-problem" role="alert">
                <p>{PROBLEM_TEXT[problem]}</p>
                {lastIsQuestion && (
                  <button type="button" onClick={() => void send(turns)}>
                    Try again
                  </button>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form className="clark-form" onSubmit={handleSubmit}>
            <label className="visually-hidden" htmlFor="clark-input">
              Your question for Clark
            </label>
            <textarea
              id="clark-input"
              ref={inputRef}
              rows={2}
              value={draft}
              maxLength={MAX_TURN_LENGTH}
              placeholder="Ask Clark…"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                // Enter sends, like a messaging app; Shift+Enter starts a new line.
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  ask(draft)
                }
              }}
            />
            <button type="submit" className="primary-button" disabled={!draft.trim() || waiting}>
              Send
            </button>
          </form>
          <p className="clark-note">
            Clark only suggests, and can be wrong. For pain, ask a professional.
          </p>
        </section>
      )}
    </>
  )
}

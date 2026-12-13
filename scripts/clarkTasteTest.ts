// A blind taste test between Clark's two free AI services. Asks both the same questions
// about a sample student on a cut, then prints each pair of answers as A and B in a
// random order, so the reader picks the better answer without knowing which service
// wrote it. Which letter was which is saved to a separate file, read after judging.
//
// Run: npm run clark-taste-test -- <folder for the answer key>

import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { askModel, DEFAULT_MODELS, type ClarkProvider } from '../src/clark/askModel.ts'
import { describeStudent } from '../src/clark/clarkContext.ts'
import { CLARK_INSTRUCTIONS } from '../src/clark/clarkInstructions.ts'
import { programFromTemplate, findTemplate } from '../src/train/programs.ts'
import { testProfile } from '../src/tracker/testFixtures.ts'

// Typical questions a student might ask, with an example filled in for each "X".
const QUESTIONS = [
  "My gym doesn't have a leg press machine. Is there an alternative exercise that would be a good replacement in my workout?",
  'What is a good metric for when I should increase weight on dumbbell bench press?',
  'My right shoulder hurts a bit. Should I avoid training it, go lighter, avoid the gym at all, or what?',
  "What's the best way to do a Romanian deadlift?",
  'I want to start working on my back so I can do a pull-up. I can’t do one yet. What should I do?',
]

const PROVIDERS: ClarkProvider[] = ['gemini', 'groq']

function apiKeyFor(provider: ClarkProvider): string {
  const name = provider === 'gemini' ? 'GEMINI_API_KEY' : 'GROQ_API_KEY'
  const key = process.env[name]?.trim()
  if (!key) throw new Error(`${name} is empty in .env.local`)
  return key
}

async function answer(provider: ClarkProvider, instructions: string, question: string) {
  try {
    return await askModel(provider, {
      instructions,
      turns: [{ role: 'student', text: question }],
      apiKey: apiKeyFor(provider),
      model: DEFAULT_MODELS[provider],
    })
  } catch (error) {
    return `(no answer: ${String(error)})`
  }
}

async function main() {
  const keyFolder = process.argv[2]
  if (!keyFolder) throw new Error('Give a folder for the answer key')
  const template = findTemplate('upper-lower')
  if (!template) throw new Error('The upper-lower template is missing')
  const student = describeStudent(
    { ...testProfile, goalInOwnWords: 'A cut with excellent nutrition, and my first pull-up.' },
    programFromTemplate(template, [0, 1, 3, 4]),
  )
  const instructions = `${CLARK_INSTRUCTIONS}\n\n${student}`

  const answerKey: string[] = []
  for (const [index, question] of QUESTIONS.entries()) {
    const replies = await Promise.all(PROVIDERS.map((p) => answer(p, instructions, question)))
    const flipped = Math.random() < 0.5
    const [a, b] = flipped ? [1, 0] : [0, 1]
    console.log(`\n## Question ${index + 1}: ${question}\n`)
    console.log(`### A\n\n${replies[a]}\n`)
    console.log(`### B\n\n${replies[b]}\n`)
    answerKey.push(`Question ${index + 1}: A = ${PROVIDERS[a]}, B = ${PROVIDERS[b]}`)
  }
  const keyFile = path.join(keyFolder, 'clark-answer-key.txt')
  await writeFile(keyFile, `${answerKey.join('\n')}\n`)
  console.log(`\nAnswer key saved to ${keyFile}`)
}

await main()

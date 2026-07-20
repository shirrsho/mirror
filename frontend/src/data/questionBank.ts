import type { InterviewType } from '../types'

// Built-in starter bank so the app works with no AI connected (M1).
// In M4 these are replaced/augmented by AI-generated, adaptive questions.

const BANK: Record<InterviewType, string[]> = {
  general: [
    'Tell me about yourself.',
    'What are your greatest strengths?',
    'Tell me about a time you faced conflict on a team. How did you handle it?',
    'Describe a failure and what you learned from it.',
    'Where do you see yourself in five years?',
    'Why are you looking to make a change right now?',
    'Tell me about a time you had to persuade someone.',
    'What motivates you at work?',
  ],
  software: [
    'Walk me through a project you are proud of and your specific role in it.',
    'Design a URL shortener that handles 10k requests/sec. How would you build it?',
    'A production API endpoint suddenly got 10x slower. How do you diagnose it?',
    'When would you choose a hash map over a balanced tree, and why?',
    'How would you design the schema and indexes for a high-write activity feed?',
    'Two requests update the same row at once — how do you prevent a race condition?',
    'How do you make a payment API idempotent? What can go wrong if you don’t?',
    'What is your testing strategy for a service you cannot afford to break?',
  ],
  cse_lecturer: [
    'How would you explain Big-O notation to first-year students with no maths background?',
    'Walk me through quicksort and its average vs worst-case complexity.',
    'What are the Coffman conditions for deadlock, and how would you teach them?',
    'Explain database normalization up to 3NF with a concrete example.',
    'Compare TCP and UDP — when would you teach students to use each?',
    'How would you design a semester-long data-structures course and its assessments?',
    'A student attends every class but keeps failing exams — how do you help them?',
    'What is your research focus, and how does it feed into your teaching?',
    'Sketch why the halting problem is undecidable, at a third-year level.',
    'How do you keep your curriculum relevant to what industry actually uses?',
  ],
  hr: [
    'Why do you want to work here specifically?',
    'What are you looking for in your next role?',
    'What is your expected availability and notice period?',
    'How would your last manager describe you?',
    'What are your salary expectations?',
    'Why should we move forward with you over other candidates?',
    'What questions do you have for us?',
  ],
  custom: [
    'Tell me about yourself and why this role fits you.',
    'What relevant experience do you bring to this position?',
    'Describe a challenge from your field and how you handled it.',
    'Why are you the right person for this specific role?',
    'Where do you want to grow in this position?',
  ],
}

const CUSTOM_INTRO = (role: string) =>
  `To start: why are you a strong fit for this ${role} role?`

/** Returns a fresh, ordered list of starter questions for the given type. */
export function getStarterQuestions(
  type: InterviewType,
  customRole?: string,
): string[] {
  if (type === 'custom' && customRole?.trim()) {
    return [CUSTOM_INTRO(customRole.trim()), ...BANK.custom.slice(1)]
  }
  return [...BANK[type]]
}

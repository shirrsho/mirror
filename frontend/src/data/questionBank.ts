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
    'Tell me about a difficult bug you tracked down. How did you approach it?',
    'How do you decide between shipping fast and getting the design right?',
    'Describe a time you disagreed with a technical decision. What happened?',
    'How do you keep your skills current?',
    'Tell me about a time you had to learn a new technology quickly.',
    'How do you approach code review — giving and receiving?',
    'Describe a system you designed. What trade-offs did you make?',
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

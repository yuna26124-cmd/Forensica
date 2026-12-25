import type { Category, Segment } from '../lib/types';

/*
  Every new team starts with these events. Teams can edit, hide or add their own.
  Times come from the National Speech & Debate Association High School Unified Manual, 2026-2027.
  Broadcasting is not an NSDA event, so its time is a placeholder: check each tournament's invitation.
*/
const min = (m: number) => m * 60;
const seg = (label: string, minutes: number, side?: 'A' | 'B'): Segment => ({ label, seconds: min(minutes), ...(side ? { side } : {}) });

export interface DefaultEvent {
  name: string; abbr: string; category: Category; entry_size: number; segments: Segment[];
  prep_seconds: number; grace_seconds: number; description: string;
}
const speech = (name: string, abbr: string, category: Category, minutes: number, description: string, extra: Partial<DefaultEvent> = {}): DefaultEvent =>
  ({ name, abbr, category, entry_size: 1, segments: [seg('Speech', minutes)], prep_seconds: 0, grace_seconds: 30, description, ...extra });

export const DEFAULT_EVENTS: DefaultEvent[] = [
  { name: 'Public Forum Debate', abbr: 'PF', category: 'debate', entry_size: 2, prep_seconds: min(3), grace_seconds: 0,
    description: 'Two against two on a current issue, argued so anyone could follow it. A coin flip decides sides and speaking order.',
    segments: [seg('First speaker, Team A', 4, 'A'), seg('First speaker, Team B', 4, 'B'), seg('Crossfire', 3), seg('Second speaker, Team A', 4, 'A'), seg('Second speaker, Team B', 4, 'B'), seg('Crossfire', 3), seg('Summary, Team A', 3, 'A'), seg('Summary, Team B', 3, 'B'), seg('Grand crossfire', 3), seg('Final focus, Team A', 2, 'A'), seg('Final focus, Team B', 2, 'B')] },
  { name: 'Lincoln-Douglas Debate', abbr: 'LD', category: 'debate', entry_size: 1, prep_seconds: min(4), grace_seconds: 0,
    description: 'One against one on a question of values: what we ought to do, and why.',
    segments: [seg('Affirmative constructive', 6, 'A'), seg('Cross-examination by negative', 3), seg('Negative constructive', 7, 'B'), seg('Cross-examination by affirmative', 3), seg('Affirmative rebuttal', 4, 'A'), seg('Negative rebuttal', 6, 'B'), seg('Affirmative rebuttal', 3, 'A')] },
  { name: 'Congressional Debate', abbr: 'CON', category: 'debate', entry_size: 1, prep_seconds: 0, grace_seconds: 0,
    description: 'A mock legislature. Students write bills, speak for or against them and question each other.',
    segments: [seg('Speech', 3), seg('Questioning', 2)] },
  speech('Original Oratory', 'OO', 'platform', 10, 'A memorized persuasive speech the student wrote about something they care about.'),
  speech('Informative Speaking', 'INF', 'platform', 10, 'A memorized speech that teaches the audience something new, often with visual aids.'),
  speech('Extemporaneous Speaking', 'EXT', 'limited', 7, 'Draw a current-events question, prepare for 30 minutes, then give a 7-minute answer.', { prep_seconds: min(30) }),
  speech('Impromptu Speaking', 'IMP', 'limited', 7, 'Draw a topic, then split 7 minutes between preparing and speaking however you like.', { segments: [seg('Prepare and speak', 7)] }),
  speech('Poetry', 'POE', 'interp', 5, 'Perform one poem or a set of poems from a manuscript.'),
  speech('Prose', 'PRO', 'interp', 5, 'Perform a cutting from a story, novel or essay from a manuscript.'),
  speech('Duo Interpretation', 'DUO', 'interp', 10, 'Two performers share one scene without touching or looking at each other.', { entry_size: 2 }),
  speech('Dramatic Interpretation', 'DI', 'interp', 10, 'A memorized performance of a serious cutting from published literature.'),
  speech('Humorous Interpretation', 'HI', 'interp', 10, 'A memorized comic performance, often playing many characters.'),
  speech('Storytelling', 'STO', 'interp', 5, 'Retell a story in your own words, as if to a live audience of listeners.'),
  speech('Broadcasting', 'BRO', 'other', 5, 'Write and deliver a news broadcast. Rules and time vary, so check the tournament invitation.'),
];

// Every table in the database has a matching type here, with the same column names.

export type Role =
  | 'advisor' | 'president' | 'vice_president' | 'secretary' | 'treasurer'
  | 'tournament_coordinator' | 'fundraising_officer' | 'communications_officer' | 'member';

export type Category = 'debate' | 'platform' | 'limited' | 'interp' | 'other';
export type Audience = 'team' | 'officers';
export interface Segment { label: string; seconds: number; side?: 'A' | 'B' }

interface Base { id: string; team_id: string }

export interface Team {
  id: string; name: string; school: string; city: string; state: string; slug: string;
  season: string; default_dues: number; default_entry_fee: number; default_seats: number;
  attendance_goal: number; school_approval_on: string | null;
}
export interface Member extends Base {
  user_id: string | null; name: string; grad_year: number | null; role: Role;
  status: 'active' | 'occasional' | 'inactive' | 'alumni';
  experience: 'new' | 'novice' | 'varsity'; event_ids: string[]; joined_on: string;
}
export interface TeamEvent extends Base {
  name: string; abbr: string; category: Category; entry_size: number; segments: Segment[];
  prep_seconds: number; grace_seconds: number; description: string; active: boolean; sort: number;
}
export interface Goal extends Base {
  member_id: string; title: string; status: 'active' | 'met' | 'dropped'; progress: number; due_on: string | null;
}
export interface SkillRating extends Base { member_id: string; skill: string; rating: number; rated_on: string }
export interface Tournament extends Base {
  name: string; location: string; start_date: string; end_date: string; registration_deadline: string;
  fee: number; max_entries: number; max_events: number; seats: number; entries_per_judge: number;
  status: 'planning' | 'open' | 'closed' | 'completed'; approved: boolean; permission_required: boolean;
  confirmation: string; notes: string;
}
export interface TournamentEvent extends Base { tournament_id: string; event_id: string; pattern: string }
export interface Entry extends Base {
  tournament_id: string; event_id: string; member_id: string; partner_id: string | null;
  status: 'requested' | 'confirmed' | 'waitlisted' | 'dropped'; created_at: string;
}
export interface Participant extends Base {
  tournament_id: string; member_id: string; permission: 'needed' | 'sent' | 'signed';
  transport: 'team' | 'own' | 'undecided'; attended: boolean | null;
}
export interface Judge extends Base { tournament_id: string; name: string; kind: 'parent' | 'alumni' | 'teacher' | 'hired'; confirmed: boolean }
export interface Result extends Base {
  tournament_id: string; event_id: string; member_id: string; partner_id: string | null;
  place: number | null; field_size: number | null; prelim_wins: number | null; prelim_losses: number | null;
  prelim_rank_avg: number | null; elim_round: 'none' | 'octafinals' | 'quarterfinals' | 'semifinals' | 'finals';
  award: string; qualified_for: string;
}
export interface Meeting extends Base {
  title: string; kind: 'meeting' | 'practice' | 'fundraiser' | 'officer' | 'other'; audience: Audience;
  starts_at: string; ends_at: string; location: string; agenda: string; minutes: string; minutes_approved: boolean;
}
export interface CheckinCode extends Base { meeting_id: string; code: string; expires_at: string }
export interface Attendance extends Base {
  meeting_id: string; member_id: string; status: 'present' | 'late' | 'excused' | 'absent' | 'excuse_requested';
}
export interface PrepItem extends Base { title: string; detail: string; event_id: string | null; tournament_id: string | null; due_on: string }
export interface PrepDone extends Base { prep_item_id: string; member_id: string }
export interface PracticePair extends Base { member_id: string; partner_id: string; event_id: string; focus: string; practice_on: string }
export interface Feedback extends Base {
  member_id: string; event_id: string; source: string; given_on: string; score: number; strengths: string; improve: string;
}
export interface Mock extends Base { name: string; event_id: string; held_on: string; status: 'planning' | 'running' | 'done'; entrant_ids: string[] }
export interface MockRound extends Base {
  mock_id: string; round: number; a_id: string; b_id: string | null; judge: string; winner_id: string | null;
}
export interface Resource extends Base { title: string; kind: 'guide' | 'template' | 'video' | 'link' | 'sample'; event_id: string | null; url: string; body: string }
export interface Dues extends Base {
  member_id: string; season: string; amount: number; paid: number; status: 'unpaid' | 'partial' | 'paid' | 'waived'; paid_on: string | null;
}
export interface Transaction extends Base {
  occurred_on: string; kind: 'income' | 'expense'; category: string; amount: number; description: string;
  tournament_id: string | null; fundraiser_id: string | null;
}
export interface BudgetLine extends Base { tournament_id: string; category: string; planned: number }
export interface Reimbursement extends Base {
  member_id: string; amount: number; description: string; requested_on: string;
  status: 'submitted' | 'approved' | 'denied' | 'paid'; tournament_id: string | null;
}
export interface Fundraiser extends Base {
  name: string; goal: number; raised: number; starts_on: string; status: 'idea' | 'active' | 'done'; approved: boolean; notes: string;
}
export interface Task extends Base {
  title: string; detail: string; assignee_id: string | null; due_on: string | null; area: string;
  status: 'todo' | 'doing' | 'done'; priority: 'normal' | 'high'; created_at: string;
}
export interface Announcement extends Base {
  title: string; body: string; audience: Audience; pinned: boolean; author_id: string | null; created_at: string;
}
export interface Position extends Base { title: string; holder_id: string | null; duties: string[]; sort: number }
export interface Succession extends Base {
  position_id: string; candidate_id: string | null; stage: 'none' | 'shadowing' | 'ready' | 'handed_off'; notes: string;
}
export interface Doc extends Base {
  title: string; kind: 'constitution' | 'transition' | 'policy' | 'other'; audience: Audience; version: string;
  status: 'draft' | 'adopted' | 'archived'; body: string; updated_on: string;
}
export interface Achievement extends Base { title: string; detail: string; achieved_on: string; approved: boolean }
export interface Site extends Base {
  published: boolean; headline: string; about: string; recruiting: string; contact: string; contact_approved: boolean;
  form_open: boolean; faqs: { q: string; a: string }[];
}
export interface Interest extends Base { first_name: string; grade: number; interests: string[]; created_at: string; handled: boolean }
export interface AuditEntry extends Base { at: string; actor: string; action: string; table_name: string; summary: string }

export interface Tables {
  members: Member; events: TeamEvent; goals: Goal; skill_ratings: SkillRating; tournaments: Tournament;
  tournament_events: TournamentEvent; entries: Entry; participants: Participant; judges: Judge; results: Result;
  meetings: Meeting; checkin_codes: CheckinCode; attendance: Attendance; prep_items: PrepItem; prep_done: PrepDone;
  practice_pairs: PracticePair; feedback: Feedback; mocks: Mock; mock_rounds: MockRound; resources: Resource;
  dues: Dues; transactions: Transaction; budget_lines: BudgetLine; reimbursements: Reimbursement;
  fundraisers: Fundraiser; tasks: Task; announcements: Announcement; positions: Position; succession: Succession;
  documents: Doc; achievements: Achievement; sites: Site; interests: Interest; audit_log: AuditEntry;
}
export type TableName = keyof Tables;
export type Data = { [K in TableName]: Tables[K][] };
export type Snapshot = { team: Team; data: Data };

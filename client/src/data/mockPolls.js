// Demo data that mirrors the API's JSON shape. Used until Module 2 wires the real API.
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const iso = (offsetDays) => new Date(now + offsetDays * DAY).toISOString();

const organizer = { _id: 'u1', name: 'Student Affairs Office', department: 'Student Affairs' };

const q = (id, text, options, extra = {}) => ({
  _id: id,
  text,
  type: 'single',
  isRequired: true,
  maxSelections: null,
  ...extra,
  options: options.map(([t, votes], i) => ({ _id: `${id}-o${i}`, text: t, voteCount: votes })),
});

export const mockPolls = [
  {
    _id: 'p1',
    title: 'Student Council Elections 2026',
    description: 'Elect your student council representatives for the 2026–27 academic year. Every verified student gets exactly one ballot.',
    type: 'election',
    organizer,
    opensAt: iso(-2),
    closesAt: iso(5),
    isPublished: true,
    resultsVisibility: 'after_close',
    totalResponses: 412,
    questions: [
      q('q1', 'Who should be President?', [['Ayesha Khan', 168], ['Bilal Ahmed', 141], ['Sara Malik', 103]]),
      q('q2', 'Who should be General Secretary?', [['Hamza Raza', 230], ['Fatima Noor', 182]]),
    ],
  },
  {
    _id: 'p2',
    title: 'Cafeteria Satisfaction Survey',
    description: 'Help us improve food quality, pricing and seating in the main cafeteria.',
    type: 'survey',
    organizer: { _id: 'u2', name: 'Campus Services', department: 'Administration' },
    opensAt: iso(-7),
    closesAt: iso(0.4),
    isPublished: true,
    resultsVisibility: 'always',
    totalResponses: 286,
    questions: [
      q('q3', 'How would you rate food quality?', [['Excellent', 34], ['Good', 112], ['Average', 98], ['Poor', 42]]),
      q(
        'q4',
        'What should we improve first? (pick up to 2)',
        [['Prices', 171], ['Menu variety', 133], ['Seating', 88], ['Hygiene', 61], ['Service speed', 97]],
        { type: 'multiple', maxSelections: 2 }
      ),
    ],
  },
  {
    _id: 'p3',
    title: 'Annual Sports Week Dates',
    description: 'Pick the week that works best for the inter-department sports gala.',
    type: 'survey',
    organizer: { _id: 'u3', name: 'Sports Society', department: 'Athletics' },
    opensAt: iso(-20),
    closesAt: iso(-6),
    isPublished: true,
    resultsVisibility: 'always',
    totalResponses: 538,
    questions: [q('q5', 'Preferred week', [['Jan 12–16', 121], ['Feb 9–13', 297], ['Mar 2–6', 120]])],
  },
  {
    _id: 'p4',
    title: 'Library Hours Extension',
    description: 'Should the library stay open until midnight during exam season?',
    type: 'survey',
    organizer,
    opensAt: iso(3),
    closesAt: iso(10),
    isPublished: true,
    resultsVisibility: 'after_vote',
    totalResponses: 0,
    questions: [q('q6', 'Extend library hours to midnight?', [['Yes', 0], ['No', 0], ['Only on weekdays', 0]])],
  },
  {
    _id: 'p5',
    title: 'CS Society Executive Elections',
    description: 'Vote for the Computer Science Society executive committee.',
    type: 'election',
    organizer: { _id: 'u4', name: 'CS Society', department: 'Computer Science' },
    opensAt: iso(-1),
    closesAt: iso(2),
    isPublished: true,
    resultsVisibility: 'after_close',
    totalResponses: 97,
    questions: [
      q('q7', 'Chairperson', [['Usman Tariq', 52], ['Hira Javed', 45]]),
      q('q8', 'Treasurer', [['Ali Hassan', 61], ['Zainab Iqbal', 36]]),
    ],
  },
];

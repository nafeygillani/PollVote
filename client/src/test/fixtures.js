// Small poll objects in the API's JSON shape for component tests.
const DAY = 86_400_000;
export const iso = (days) => new Date(Date.now() + days * DAY).toISOString();

export function makePoll(overrides = {}) {
  return {
    _id: 'poll1',
    title: 'Student Council Elections',
    description: 'Pick your representatives',
    type: 'election',
    organizer: { _id: 'u1', name: 'Student Affairs' },
    opensAt: iso(-1),
    closesAt: iso(2),
    isPublished: true,
    status: 'open',
    resultsVisibility: 'always',
    resultsVisible: true,
    totalResponses: 4,
    hasVoted: false,
    myVote: null,
    canManage: false,
    questions: [
      {
        _id: 'q1',
        text: 'Who should be President?',
        type: 'single',
        isRequired: true,
        maxSelections: null,
        options: [
          { _id: 'q1a', text: 'Ayesha', voteCount: 3 },
          { _id: 'q1b', text: 'Bilal', voteCount: 1 },
        ],
      },
      {
        _id: 'q2',
        text: 'Which clubs need funding?',
        type: 'multiple',
        isRequired: false,
        maxSelections: 2,
        options: [
          { _id: 'q2a', text: 'Robotics', voteCount: 2 },
          { _id: 'q2b', text: 'Debate', voteCount: 2 },
          { _id: 'q2c', text: 'Chess', voteCount: 0 },
        ],
      },
    ],
    ...overrides,
  };
}

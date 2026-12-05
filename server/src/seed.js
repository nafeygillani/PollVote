// Seeds a demo organizer and a few polls. Run: npm run seed (from repo root)
import { connectDB, disconnectDB } from './config/db.js';
import { User, Poll, Question, Vote } from './models/index.js';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

async function seed() {
  const ok = await connectDB();
  if (!ok) {
    console.error('Cannot seed: set MONGODB_URI in server/.env');
    process.exit(1);
  }

  await Promise.all([User.deleteMany({}), Poll.deleteMany({}), Question.deleteMany({}), Vote.deleteMany({})]);
  await Promise.all([User.syncIndexes(), Poll.syncIndexes(), Question.syncIndexes(), Vote.syncIndexes()]);

  const organizer = await User.create({
    supabaseId: 'seed-organizer-0001',
    email: 'organizer@campus.edu',
    name: 'Student Affairs Office',
    role: 'organizer',
    isVerified: true,
    department: 'Student Affairs',
  });

  const pollDefs = [
    {
      poll: {
        title: 'Student Council Elections 2026',
        description: 'Elect your student council representatives for the 2026–27 academic year.',
        type: 'election',
        opensAt: new Date(now - 2 * DAY),
        closesAt: new Date(now + 5 * DAY),
        resultsVisibility: 'after_close',
      },
      questions: [
        { text: 'Who should be President?', options: ['Ayesha Khan', 'Bilal Ahmed', 'Sara Malik'] },
        { text: 'Who should be General Secretary?', options: ['Hamza Raza', 'Fatima Noor'] },
      ],
    },
    {
      poll: {
        title: 'Cafeteria Satisfaction Survey',
        description: 'Help us improve food quality, pricing and seating in the main cafeteria.',
        type: 'survey',
        opensAt: new Date(now - 7 * DAY),
        closesAt: new Date(now + 2 * DAY),
        resultsVisibility: 'always',
      },
      questions: [
        { text: 'How would you rate food quality?', options: ['Excellent', 'Good', 'Average', 'Poor'] },
        {
          text: 'What should we improve first? (pick up to 2)',
          type: 'multiple',
          maxSelections: 2,
          options: ['Prices', 'Menu variety', 'Seating', 'Hygiene', 'Service speed'],
        },
      ],
    },
    {
      poll: {
        title: 'Annual Sports Week Dates',
        description: 'Pick the week that works best for the inter-department sports gala.',
        type: 'survey',
        opensAt: new Date(now - 20 * DAY),
        closesAt: new Date(now - 6 * DAY),
        resultsVisibility: 'always',
      },
      questions: [{ text: 'Preferred week', options: ['Jan 12–16', 'Feb 9–13', 'Mar 2–6'] }],
    },
    {
      poll: {
        title: 'Library Hours Extension',
        description: 'Should the library stay open until midnight during exam season?',
        type: 'survey',
        opensAt: new Date(now + 3 * DAY),
        closesAt: new Date(now + 10 * DAY),
      },
      questions: [{ text: 'Extend library hours to midnight?', options: ['Yes', 'No', 'Only on weekdays'] }],
    },
  ];

  for (const def of pollDefs) {
    const poll = await Poll.create({ ...def.poll, organizer: organizer._id, isPublished: true });
    await Question.insertMany(
      def.questions.map((q, i) => ({
        poll: poll._id,
        text: q.text,
        type: q.type || 'single',
        maxSelections: q.maxSelections ?? null,
        order: i,
        options: q.options.map((text) => ({ text })),
      }))
    );
  }

  console.log(`Seeded 1 organizer and ${pollDefs.length} polls.`);
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});

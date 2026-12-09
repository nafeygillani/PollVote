// Client-side copy of the API's poll rules, so mistakes show up before a round trip.
// The server checks everything again; keep the two in step (server/src/services/pollInput.js
// and checkTimes in server/src/routes/polls.js).

export const LIMITS = {
  title: 140,
  description: 2000,
  question: 300,
  option: 200,
  options: 20,
  questions: 50,
  minDurationMs: 5 * 60_000,
  maxDurationMs: 366 * 86_400_000,
};

const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function parseDomains(value) {
  return [
    ...new Set(
      String(value || '')
        .split(',')
        .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
        .filter(Boolean)
    ),
  ];
}

/** "3 days", "5 hours", "45 minutes" */
export function formatDuration(ms) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}

/**
 * Returns { [field]: message } in the order the fields appear on the page.
 * goingLive: the poll will be published by this save, so it must close in the future.
 */
export function validatePoll(form, questions, { checkQuestions = true, goingLive = false, now = new Date() } = {}) {
  const errors = {};
  const title = form.title.trim();
  if (title.length < 3) errors.title = 'Give the poll a title of at least 3 characters.';
  else if (title.length > LIMITS.title) errors.title = `Keep the title under ${LIMITS.title} characters.`;

  if (form.description.trim().length > LIMITS.description) {
    errors.description = `Keep the description under ${LIMITS.description} characters.`;
  }

  const opensAt = form.opensAt ? new Date(form.opensAt) : null;
  const closesAt = form.closesAt ? new Date(form.closesAt) : null;
  if (!opensAt || Number.isNaN(opensAt.getTime())) errors.opensAt = 'Choose when voting opens.';

  if (!closesAt || Number.isNaN(closesAt.getTime())) errors.closesAt = 'Choose when voting closes.';
  else if (opensAt && closesAt <= opensAt) errors.closesAt = 'Closing time must be after the opening time.';
  else if (opensAt && closesAt - opensAt < LIMITS.minDurationMs) errors.closesAt = 'Keep the poll open for at least 5 minutes.';
  else if (opensAt && closesAt - opensAt > LIMITS.maxDurationMs) errors.closesAt = 'A poll can stay open for at most a year.';
  else if (goingLive && closesAt <= now) errors.closesAt = 'Closing time must be in the future.';

  if (parseDomains(form.allowedEmailDomains).some((d) => !DOMAIN.test(d))) {
    errors.allowedEmailDomains = 'Use domains like university.edu, separated by commas.';
  }

  if (checkQuestions) {
    if (!questions.length) errors.questions = 'Add at least one question.';
    questions.forEach((q, i) => {
      const key = `questions[${i}]`;
      if (!q.text.trim()) errors[`${key}.text`] = 'Write the question.';

      const texts = q.options.map((o) => o.text.trim());
      if (texts.length < 2) errors[`${key}.options`] = 'Add at least two options.';
      else if (texts.some((t) => !t)) errors[`${key}.options`] = 'Fill in every option or remove the empty ones.';
      else if (new Set(texts.map((t) => t.toLowerCase())).size !== texts.length) {
        errors[`${key}.options`] = 'Options must be different from each other.';
      }

      if (q.type === 'multiple' && q.maxSelections !== '') {
        const max = Number(q.maxSelections);
        if (!Number.isInteger(max) || max < 1 || max > q.options.length) {
          errors[`${key}.maxSelections`] = `Enter a whole number from 1 to ${q.options.length}, or leave it empty.`;
        }
      }
    });
  }
  return errors;
}

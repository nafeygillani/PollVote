import { POLL_TYPES, RESULTS_VISIBILITY } from '../models/Poll.js';
import { QUESTION_TYPES } from '../models/Question.js';
import { ApiError } from '../middleware/errorHandler.js';

export const MAX_QUESTIONS = 50;

function fail(details) {
  throw new ApiError(400, 'Validation failed', details);
}

function parseDate(value, field, errors) {
  if (value === undefined) return undefined;
  const date = new Date(value);
  if (value === null || value === '' || Number.isNaN(date.getTime())) {
    errors[field] = 'Must be a valid date';
    return undefined;
  }
  return date;
}

function parseDomains(value, errors) {
  if (value === undefined) return undefined;
  const list = Array.isArray(value) ? value : String(value).split(',');
  const domains = [...new Set(list.map((d) => String(d).trim().toLowerCase().replace(/^@/, '')).filter(Boolean))];
  if (domains.some((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d))) {
    errors.allowedEmailDomains = 'Use domains like university.edu';
  }
  return domains;
}

/**
 * Picks and checks the poll fields a client may set. Only fields present in
 * the body are returned, so the same function serves create and update.
 */
export function parsePollFields(body) {
  const errors = {};
  const out = {};

  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (title.length < 3 || title.length > 140) errors.title = 'Title must be 3–140 characters';
    out.title = title;
  }
  if (body.description !== undefined) {
    const description = String(body.description ?? '').trim();
    if (description.length > 2000) errors.description = 'Description is too long (2000 characters max)';
    out.description = description;
  }
  if (body.type !== undefined) {
    if (!POLL_TYPES.includes(body.type)) errors.type = `Type must be one of: ${POLL_TYPES.join(', ')}`;
    out.type = body.type;
  }
  if (body.resultsVisibility !== undefined) {
    if (!RESULTS_VISIBILITY.includes(body.resultsVisibility)) {
      errors.resultsVisibility = `Must be one of: ${RESULTS_VISIBILITY.join(', ')}`;
    }
    out.resultsVisibility = body.resultsVisibility;
  }
  if (body.isPublished !== undefined) {
    if (typeof body.isPublished !== 'boolean') errors.isPublished = 'Must be true or false';
    out.isPublished = body.isPublished;
  }

  const opensAt = parseDate(body.opensAt, 'opensAt', errors);
  const closesAt = parseDate(body.closesAt, 'closesAt', errors);
  if (opensAt) out.opensAt = opensAt;
  if (closesAt) out.closesAt = closesAt;

  const domains = parseDomains(body.allowedEmailDomains, errors);
  if (domains) out.allowedEmailDomains = domains;

  if (Object.keys(errors).length) fail(errors);
  return out;
}

/** Checks and normalises a full list of questions from the poll builder. */
export function parseQuestions(raw) {
  if (!Array.isArray(raw) || raw.length === 0) fail({ questions: 'Add at least one question' });
  if (raw.length > MAX_QUESTIONS) fail({ questions: `A poll can have at most ${MAX_QUESTIONS} questions` });

  const errors = {};
  const questions = raw.map((q, i) => {
    const key = `questions[${i}]`;
    const text = String(q?.text ?? '').trim();
    if (!text) errors[`${key}.text`] = 'Question text is required';
    else if (text.length > 300) errors[`${key}.text`] = 'Question text is too long (300 characters max)';

    const type = q?.type ?? 'single';
    if (!QUESTION_TYPES.includes(type)) errors[`${key}.type`] = 'Type must be single or multiple';

    const options = (Array.isArray(q?.options) ? q.options : []).map((o) =>
      String(typeof o === 'string' ? o : o?.text ?? '').trim()
    );
    if (options.length < 2 || options.length > 20) {
      errors[`${key}.options`] = 'A question needs between 2 and 20 options';
    } else if (options.some((o) => !o)) {
      errors[`${key}.options`] = 'Options cannot be empty';
    } else if (options.some((o) => o.length > 200)) {
      errors[`${key}.options`] = 'Options are limited to 200 characters';
    } else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
      errors[`${key}.options`] = 'Options must be different from each other';
    }

    let maxSelections = null;
    if (type === 'multiple' && q?.maxSelections !== undefined && q.maxSelections !== null && q.maxSelections !== '') {
      maxSelections = Number(q.maxSelections);
      if (!Number.isInteger(maxSelections) || maxSelections < 1 || maxSelections > options.length) {
        errors[`${key}.maxSelections`] = `Must be a whole number from 1 to ${options.length}`;
      }
    }

    return {
      text,
      type,
      order: i,
      isRequired: q?.isRequired !== false,
      maxSelections,
      options: options.map((t) => ({ text: t })),
    };
  });

  if (Object.keys(errors).length) fail(errors);
  return questions;
}

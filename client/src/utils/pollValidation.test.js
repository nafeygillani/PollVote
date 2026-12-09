import { describe, expect, test } from 'vitest';
import { formatDuration, parseDomains, validatePoll } from './pollValidation.js';

const form = {
  title: 'Library hours',
  description: '',
  opensAt: '2030-01-10T09:00',
  closesAt: '2030-01-12T09:00',
  allowedEmailDomains: '',
};
const question = (extra = {}) => ({ text: 'Open later?', type: 'single', maxSelections: '', options: [{ text: 'Yes' }, { text: 'No' }], ...extra });

describe('poll form rules', () => {
  test('a complete form has no errors', () => {
    expect(validatePoll(form, [question()])).toEqual({});
  });

  test('title length', () => {
    expect(validatePoll({ ...form, title: ' a ' }, [question()]).title).toMatch(/at least 3/);
  });

  test('closing rules: order, minimum and maximum duration, future when going live', () => {
    expect(validatePoll({ ...form, closesAt: '2030-01-09T09:00' }, [question()]).closesAt).toMatch(/after the opening/);
    expect(validatePoll({ ...form, closesAt: '2030-01-10T09:04' }, [question()]).closesAt).toMatch(/5 minutes/);
    expect(validatePoll({ ...form, closesAt: '2031-06-01T09:00' }, [question()]).closesAt).toMatch(/a year/);
    const past = { ...form, opensAt: '2020-01-01T09:00', closesAt: '2020-01-02T09:00' };
    expect(validatePoll(past, [question()]).closesAt).toBeUndefined();
    expect(validatePoll(past, [question()], { goingLive: true }).closesAt).toMatch(/future/);
  });

  test('email domains', () => {
    expect(parseDomains(' @Uni.edu ,uni.edu, cs.uni.edu,')).toEqual(['uni.edu', 'cs.uni.edu']);
    expect(validatePoll({ ...form, allowedEmailDomains: 'uni.edu, gmail' }, [question()]).allowedEmailDomains).toBeTruthy();
  });

  test('questions and options', () => {
    expect(validatePoll(form, [])).toHaveProperty('questions');
    expect(validatePoll(form, [question({ text: '' })])).toHaveProperty(['questions[0].text']);
    expect(validatePoll(form, [question({ options: [{ text: 'Yes' }, { text: '' }] })])['questions[0].options']).toMatch(/Fill in/);
    expect(validatePoll(form, [question({ options: [{ text: 'Yes' }, { text: 'YES ' }] })])['questions[0].options']).toMatch(/different/);
    expect(validatePoll(form, [question({ type: 'multiple', maxSelections: '5' })])['questions[0].maxSelections']).toMatch(/1 to 2/);
  });

  test('locked polls skip question checks', () => {
    expect(validatePoll(form, [question({ text: '' })], { checkQuestions: false })).toEqual({});
  });

  test('errors come back in page order so the first one can be focused', () => {
    const errors = validatePoll({ ...form, title: '', closesAt: '' }, [question({ text: '' })]);
    expect(Object.keys(errors)).toEqual(['title', 'closesAt', 'questions[0].text']);
  });

  test('durations read naturally', () => {
    expect(formatDuration(30 * 60_000)).toBe('30 minutes');
    expect(formatDuration(5 * 3_600_000)).toBe('5 hours');
    expect(formatDuration(7 * 86_400_000)).toBe('7 days');
  });
});

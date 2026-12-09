import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPoll, updatePoll } from '../services/api.js';
import { LIMITS, formatDuration, validatePoll } from '../utils/pollValidation.js';

let uid = 0;
const nextId = () => `tmp-${++uid}`;

const newQuestion = () => ({
  id: nextId(),
  text: '',
  type: 'single',
  maxSelections: '',
  isRequired: true,
  options: [
    { id: nextId(), text: '' },
    { id: nextId(), text: '' },
  ],
});

/** Date -> value for <input type="datetime-local"> in the user's timezone */
const toLocalInput = (value) => {
  const date = new Date(value);
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

const DURATIONS = [
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
  { label: '2 weeks', days: 14 },
];

function formFromPoll(poll) {
  if (!poll) {
    return {
      title: '',
      description: '',
      type: 'survey',
      opensAt: toLocalInput(new Date()),
      closesAt: toLocalInput(new Date(Date.now() + 7 * 86400000)),
      resultsVisibility: 'after_vote',
      allowedEmailDomains: '',
    };
  }
  return {
    title: poll.title,
    description: poll.description || '',
    type: poll.type,
    opensAt: toLocalInput(poll.opensAt),
    closesAt: toLocalInput(poll.closesAt),
    resultsVisibility: poll.resultsVisibility,
    allowedEmailDomains: (poll.allowedEmailDomains || []).join(', '),
  };
}

function questionsFromPoll(poll) {
  if (!poll?.questions?.length) return [newQuestion()];
  return poll.questions.map((q) => ({
    id: q._id,
    text: q.text,
    type: q.type,
    maxSelections: q.maxSelections ?? '',
    isRequired: q.isRequired !== false,
    options: q.options.map((o) => ({ id: o._id, text: o.text })),
  }));
}

/** The element to focus (and the blur key to check) for an error key such as "questions[1].options". */
function fieldFor(key, questions) {
  const match = /^questions\[(\d+)\]\.(\w+)$/.exec(key);
  if (!match) return { id: key === 'allowedEmailDomains' ? 'domains' : key, touch: key === 'allowedEmailDomains' ? 'domains' : key };
  const q = questions[Number(match[1])];
  if (!q) return { id: null, touch: null };
  if (match[2] === 'options') {
    const empty = q.options.find((o) => !o.text.trim()) || q.options[0];
    return { id: `opt-${empty.id}`, touch: `${q.id}-options` };
  }
  const suffix = match[2] === 'maxSelections' ? 'max' : match[2];
  return { id: `${q.id}-${suffix}`, touch: `${q.id}-${suffix}` };
}

function Counter({ value, max }) {
  const left = max - value.length;
  return <span className={`char-count ${left < max * 0.1 ? 'is-low' : ''}`}>{left} characters left</span>;
}

export default function PollEditor({ poll }) {
  const navigate = useNavigate();
  const isEdit = Boolean(poll);
  const locked = isEdit && poll.totalResponses > 0; // questions are frozen once people have voted
  const isPublished = isEdit && poll.isPublished;

  const [initial] = useState(() => formFromPoll(poll));
  const [initialQuestions] = useState(() => questionsFromPoll(poll));
  const [form, setForm] = useState(initial);
  const [questions, setQuestions] = useState(initialQuestions);
  const [touched, setTouched] = useState({});
  const [attempted, setAttempted] = useState(null); // last submit intent once the user has tried to save
  const [serverErrors, setServerErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const savedRef = useRef(false);

  const goingLive = (intent) =>
    intent === 'publish' || (isPublished && (form.closesAt !== initial.closesAt || form.opensAt !== initial.opensAt));

  const clientErrors = useMemo(
    () => validatePoll(form, questions, { checkQuestions: !locked, goingLive: goingLive(attempted) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, questions, locked, attempted]
  );

  // Before the first save attempt, only show problems in fields the user has left
  const visibleClient = attempted
    ? clientErrors
    : Object.fromEntries(Object.entries(clientErrors).filter(([key]) => touched[fieldFor(key, questions).touch]));
  const errors = { ...serverErrors, ...visibleClient };

  const dirty = useMemo(
    () => JSON.stringify([form, questions]) !== JSON.stringify([initial, initialQuestions]),
    [form, questions, initial, initialQuestions]
  );

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      if (savedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // A server message about a field goes away once that part of the form changes
  useEffect(() => setServerErrors({}), [form, questions]);

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const markTouched = (e) => {
    const key = e.target.dataset.touch || e.target.id;
    if (key && !touched[key]) setTouched((t) => ({ ...t, [key]: true }));
  };

  const updateQuestion = (qid, patch) =>
    setQuestions((qs) => qs.map((q) => (q.id === qid ? { ...q, ...patch } : q)));

  const updateOption = (qid, oid, text) =>
    setQuestions((qs) =>
      qs.map((q) => (q.id === qid ? { ...q, options: q.options.map((o) => (o.id === oid ? { ...o, text } : o)) } : q))
    );

  const addOption = (qid) =>
    setQuestions((qs) =>
      qs.map((q) =>
        q.id === qid && q.options.length < LIMITS.options ? { ...q, options: [...q.options, { id: nextId(), text: '' }] } : q
      )
    );

  const removeOption = (qid, oid) =>
    setQuestions((qs) =>
      qs.map((q) => (q.id === qid && q.options.length > 2 ? { ...q, options: q.options.filter((o) => o.id !== oid) } : q))
    );

  const moveQuestion = (index, dir) =>
    setQuestions((qs) => {
      const target = index + dir;
      if (target < 0 || target >= qs.length) return qs;
      const copy = [...qs];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });

  const setDuration = (days) => {
    const start = form.opensAt ? new Date(form.opensAt) : new Date();
    setForm((f) => ({ ...f, closesAt: toLocalInput(new Date(start.getTime() + days * 86400000)) }));
    setTouched((t) => ({ ...t, closesAt: true }));
  };

  const buildPayload = (publish) => {
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      type: form.type,
      resultsVisibility: form.resultsVisibility,
      allowedEmailDomains: form.allowedEmailDomains,
    };
    if (publish !== undefined) payload.isPublished = publish;

    // On edits only send times that changed, so seconds aren't lost to the minute-precision input
    if (!isEdit || form.opensAt !== initial.opensAt) payload.opensAt = new Date(form.opensAt).toISOString();
    if (!isEdit || form.closesAt !== initial.closesAt) payload.closesAt = new Date(form.closesAt).toISOString();

    if (!locked) {
      payload.questions = questions.map((q) => ({
        text: q.text.trim(),
        type: q.type,
        isRequired: q.isRequired,
        maxSelections: q.type === 'multiple' && q.maxSelections !== '' ? Number(q.maxSelections) : null,
        options: q.options.map((o) => o.text.trim()),
      }));
    }
    return payload;
  };

  const focusFirst = (found) => {
    const first = Object.keys(found)[0];
    if (!first) return;
    const { id } = fieldFor(first, questions);
    requestAnimationFrame(() => {
      const el = id && document.getElementById(id);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const intent = e.nativeEvent.submitter?.value || 'save';
    const publish = intent === 'publish' ? true : intent === 'draft' ? false : undefined;

    setAttempted(intent);
    setServerError('');
    const found = validatePoll(form, questions, { checkQuestions: !locked, goingLive: goingLive(intent) });
    if (Object.keys(found).length) {
      focusFirst(found);
      return;
    }

    setSaving(true);
    try {
      const saved = isEdit ? await updatePoll(poll._id, buildPayload(publish)) : await createPoll(buildPayload(publish));
      savedRef.current = true;
      const verb = isEdit ? 'saved' : saved.isPublished ? 'published' : 'saved as a draft';
      navigate('/dashboard', { state: { flash: `“${saved.title}” was ${verb}.` } });
    } catch (err) {
      const details = err.details || {};
      setServerErrors(details);
      setServerError(err.message === 'Validation failed' ? 'Please fix the highlighted fields.' : err.message);
      focusFirst(details);
    } finally {
      setSaving(false);
    }
  };

  const errorId = (key) => `err-${key.replace(/[^\w-]/g, '_')}`;
  const errorFor = (key) =>
    errors[key] && (
      <span className="field-error" id={errorId(key)}>
        {errors[key]}
      </span>
    );
  const invalid = (key) => ({
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? errorId(key) : undefined,
  });

  const problemCount = attempted ? Object.keys(errors).length : 0;
  const opens = new Date(form.opensAt);
  const closes = new Date(form.closesAt);
  const durationHint =
    !errors.closesAt && closes > opens ? `Open for ${formatDuration(closes - opens)}` : null;

  return (
    <form className="builder" onSubmit={handleSubmit} onBlur={markTouched} noValidate>
      <section className="card form-section">
        <h2 className="h3">Details</h2>
        <div className="field">
          <label htmlFor="title">
            Title <span className="required">*</span>
          </label>
          <input
            id="title"
            value={form.title}
            onChange={setField('title')}
            placeholder="e.g. Student Council Elections 2026"
            maxLength={LIMITS.title}
            required
            {...invalid('title')}
          />
          <div className="field-foot">
            {errorFor('title')}
            <Counter value={form.title} max={LIMITS.title} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            rows={3}
            value={form.description}
            onChange={setField('description')}
            placeholder="What is this poll about?"
            maxLength={LIMITS.description}
            {...invalid('description')}
          />
          <div className="field-foot">
            {errorFor('description')}
            <Counter value={form.description} max={LIMITS.description} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="type">Type</label>
            <select id="type" value={form.type} onChange={setField('type')}>
              <option value="survey">Survey</option>
              <option value="election">Election</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="resultsVisibility">Show results</label>
            <select id="resultsVisibility" value={form.resultsVisibility} onChange={setField('resultsVisibility')}>
              <option value="always">Always (live)</option>
              <option value="after_vote">After the user votes</option>
              <option value="after_close">Only after the poll closes</option>
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="opensAt">Opens at</label>
            <input
              id="opensAt"
              type="datetime-local"
              value={form.opensAt}
              onChange={setField('opensAt')}
              disabled={locked}
              {...invalid('opensAt')}
            />
            {errorFor('opensAt')}
          </div>
          <div className="field">
            <label htmlFor="closesAt">
              Closes at <span className="required">*</span>
            </label>
            <input
              id="closesAt"
              type="datetime-local"
              value={form.closesAt}
              min={form.opensAt || undefined}
              onChange={setField('closesAt')}
              {...invalid('closesAt')}
            />
            {errorFor('closesAt') || (durationHint && <span className="small muted">{durationHint}</span>)}
          </div>
        </div>
        <div className="quick-durations" role="group" aria-label="Set the closing time">
          <span className="small muted">Run for:</span>
          {DURATIONS.map((d) => (
            <button key={d.days} type="button" className="chip" onClick={() => setDuration(d.days)}>
              {d.label}
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="domains">Restrict to email domains (optional)</label>
          <input
            id="domains"
            value={form.allowedEmailDomains}
            onChange={setField('allowedEmailDomains')}
            placeholder="e.g. university.edu, students.university.edu"
            {...invalid('allowedEmailDomains')}
          />
          {errorFor('allowedEmailDomains') || (
            <span className="small muted">Leave empty to let any verified user respond.</span>
          )}
        </div>
      </section>

      {locked && (
        <p className="notice notice-info">
          People have already responded, so the questions and opening time can’t be changed. You can still edit the
          details and extend the closing time.
        </p>
      )}

      {questions.map((q, qi) => {
        const key = `questions[${qi}]`;
        return (
          <fieldset key={q.id} className="card form-section question-editor" disabled={locked}>
            <div className="question-editor-head">
              <h2 className="h3">
                <span className="q-number">Q{qi + 1}</span> Question
              </h2>
              {!locked && (
                <div className="icon-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => moveQuestion(qi, -1)}
                    disabled={qi === 0}
                    aria-label={`Move question ${qi + 1} up`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => moveQuestion(qi, 1)}
                    disabled={qi === questions.length - 1}
                    aria-label={`Move question ${qi + 1} down`}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm danger"
                    onClick={() => setQuestions((qs) => qs.filter((x) => x.id !== q.id))}
                    disabled={questions.length === 1}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor={`${q.id}-text`}>
                Question text <span className="required">*</span>
              </label>
              <input
                id={`${q.id}-text`}
                value={q.text}
                onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                placeholder="Ask something…"
                maxLength={LIMITS.question}
                {...invalid(`${key}.text`)}
              />
              {errorFor(`${key}.text`)}
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor={`${q.id}-type`}>Answer type</label>
                <select id={`${q.id}-type`} value={q.type} onChange={(e) => updateQuestion(q.id, { type: e.target.value })}>
                  <option value="single">Single choice</option>
                  <option value="multiple">Multiple choice</option>
                </select>
              </div>
              {q.type === 'multiple' && (
                <div className="field">
                  <label htmlFor={`${q.id}-max`}>Max selections</label>
                  <input
                    id={`${q.id}-max`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={q.options.length}
                    value={q.maxSelections}
                    onChange={(e) => updateQuestion(q.id, { maxSelections: e.target.value })}
                    placeholder="No limit"
                    {...invalid(`${key}.maxSelections`)}
                  />
                  {errorFor(`${key}.maxSelections`)}
                </div>
              )}
            </div>
            <label className="checkbox">
              <input type="checkbox" checked={q.isRequired} onChange={(e) => updateQuestion(q.id, { isRequired: e.target.checked })} />
              Answer required
            </label>

            <fieldset className="option-editor">
              <legend>
                Options <span className="small muted">({q.options.length} of {LIMITS.options})</span>
              </legend>
              {q.options.map((o, oi) => (
                <div key={o.id} className="option-row">
                  <input
                    id={`opt-${o.id}`}
                    data-touch={`${q.id}-options`}
                    value={o.text}
                    onChange={(e) => updateOption(q.id, o.id, e.target.value)}
                    placeholder={`Option ${oi + 1}`}
                    aria-label={`Question ${qi + 1}, option ${oi + 1}`}
                    maxLength={LIMITS.option}
                    aria-invalid={Boolean(errors[`${key}.options`]) && (!o.text.trim() || undefined)}
                  />
                  {!locked && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => removeOption(q.id, o.id)}
                      disabled={q.options.length <= 2}
                      aria-label={`Remove option ${oi + 1}`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              {errorFor(`${key}.options`)}
              {!locked && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => addOption(q.id)}
                  disabled={q.options.length >= LIMITS.options}
                >
                  + Add option
                </button>
              )}
            </fieldset>
          </fieldset>
        );
      })}

      {!locked && (
        <button
          type="button"
          className="btn btn-outline add-question"
          onClick={() => setQuestions((qs) => [...qs, newQuestion()])}
          disabled={questions.length >= LIMITS.questions}
        >
          + Add question
        </button>
      )}

      {(serverError || problemCount > 0 || errors.questions) && (
        <p className="notice notice-error" role="alert">
          {serverError ||
            (problemCount > 0 && `Please fix ${problemCount === 1 ? 'the highlighted field' : `the ${problemCount} highlighted fields`}.`)}{' '}
          {errors.questions}
        </p>
      )}

      <div className="ballot-footer card">
        <span className="muted">
          {questions.length} question{questions.length === 1 ? '' : 's'}
          {dirty && !saving && <span className="small"> · unsaved changes</span>}
        </span>
        <div className="icon-actions">
          {isPublished ? (
            <button type="submit" value="save" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          ) : (
            <>
              <button type="submit" value="draft" className="btn btn-outline" disabled={saving}>
                Save draft
              </button>
              <button type="submit" value="publish" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Publish poll'}
              </button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}

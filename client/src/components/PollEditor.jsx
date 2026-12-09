import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPoll, updatePoll } from '../services/api.js';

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

/** Client-side checks so obvious mistakes are caught before a round trip. */
function validate(form, questions, checkQuestions) {
  const errors = {};
  if (form.title.trim().length < 3) errors.title = 'Give the poll a title (at least 3 characters).';
  if (!form.closesAt) errors.closesAt = 'Choose a closing time.';
  else if (form.opensAt && new Date(form.closesAt) <= new Date(form.opensAt)) {
    errors.closesAt = 'Closing time must be after the opening time.';
  }
  if (checkQuestions) {
    questions.forEach((q, i) => {
      if (!q.text.trim()) errors[`questions[${i}].text`] = 'Write the question.';
      const texts = q.options.map((o) => o.text.trim());
      if (texts.some((t) => !t)) errors[`questions[${i}].options`] = 'Fill in every option or remove the empty ones.';
      else if (new Set(texts.map((t) => t.toLowerCase())).size !== texts.length) {
        errors[`questions[${i}].options`] = 'Options must be different from each other.';
      }
    });
  }
  return errors;
}

export default function PollEditor({ poll }) {
  const navigate = useNavigate();
  const isEdit = Boolean(poll);
  const locked = isEdit && poll.totalResponses > 0; // questions are frozen once people have voted
  const isPublished = isEdit && poll.isPublished;

  const [initial] = useState(() => formFromPoll(poll));
  const [form, setForm] = useState(initial);
  const [questions, setQuestions] = useState(() => questionsFromPoll(poll));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const updateQuestion = (qid, patch) =>
    setQuestions((qs) => qs.map((q) => (q.id === qid ? { ...q, ...patch } : q)));

  const updateOption = (qid, oid, text) =>
    setQuestions((qs) =>
      qs.map((q) => (q.id === qid ? { ...q, options: q.options.map((o) => (o.id === oid ? { ...o, text } : o)) } : q))
    );

  const addOption = (qid) =>
    setQuestions((qs) =>
      qs.map((q) => (q.id === qid && q.options.length < 20 ? { ...q, options: [...q.options, { id: nextId(), text: '' }] } : q))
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    const intent = e.nativeEvent.submitter?.value || 'save';
    const publish = intent === 'publish' ? true : intent === 'draft' ? false : undefined;

    const found = validate(form, questions, !locked);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const payload = buildPayload(publish);
      const saved = isEdit ? await updatePoll(poll._id, payload) : await createPoll(payload);
      const verb = isEdit ? 'saved' : saved.isPublished ? 'published' : 'saved as a draft';
      navigate('/dashboard', { state: { flash: `“${saved.title}” was ${verb}.` } });
    } catch (err) {
      setErrors(err.details || {});
      setServerError(err.message === 'Validation failed' ? 'Please fix the highlighted fields.' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const errorFor = (key) => errors[key] && <span className="field-error">{errors[key]}</span>;

  return (
    <form className="builder" onSubmit={handleSubmit} noValidate>
      <section className="card form-section">
        <h2 className="h3">Details</h2>
        <div className="field">
          <label htmlFor="title">Title</label>
          <input
            id="title"
            value={form.title}
            onChange={setField('title')}
            placeholder="e.g. Student Council Elections 2026"
            maxLength={140}
            aria-invalid={Boolean(errors.title)}
          />
          {errorFor('title')}
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            rows={3}
            value={form.description}
            onChange={setField('description')}
            placeholder="What is this poll about?"
            maxLength={2000}
          />
          {errorFor('description')}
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
            <label htmlFor="visibility">Show results</label>
            <select id="visibility" value={form.resultsVisibility} onChange={setField('resultsVisibility')}>
              <option value="always">Always (live)</option>
              <option value="after_vote">After the user votes</option>
              <option value="after_close">Only after the poll closes</option>
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="opensAt">Opens at</label>
            <input id="opensAt" type="datetime-local" value={form.opensAt} onChange={setField('opensAt')} disabled={locked} />
            {errorFor('opensAt')}
          </div>
          <div className="field">
            <label htmlFor="closesAt">Closes at</label>
            <input
              id="closesAt"
              type="datetime-local"
              value={form.closesAt}
              onChange={setField('closesAt')}
              aria-invalid={Boolean(errors.closesAt)}
            />
            {errorFor('closesAt')}
          </div>
        </div>
        <div className="field">
          <label htmlFor="domains">Restrict to email domains (optional)</label>
          <input
            id="domains"
            value={form.allowedEmailDomains}
            onChange={setField('allowedEmailDomains')}
            placeholder="e.g. university.edu, students.university.edu"
          />
          <span className="small muted">Leave empty to let any verified user respond.</span>
          {errorFor('allowedEmailDomains')}
        </div>
      </section>

      {locked && (
        <p className="notice notice-info">
          People have already responded, so the questions and opening time can’t be changed. You can still edit the
          details and extend the closing time.
        </p>
      )}

      {questions.map((q, qi) => (
        <fieldset key={q.id} className="card form-section question-editor" disabled={locked}>
          <div className="question-editor-head">
            <h2 className="h3">
              <span className="q-number">Q{qi + 1}</span> Question
            </h2>
            {!locked && (
              <div className="icon-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveQuestion(qi, -1)} disabled={qi === 0} aria-label="Move question up">
                  ↑
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => moveQuestion(qi, 1)}
                  disabled={qi === questions.length - 1}
                  aria-label="Move question down"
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
            <label htmlFor={`${q.id}-text`}>Question text</label>
            <input
              id={`${q.id}-text`}
              value={q.text}
              onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
              placeholder="Ask something…"
              maxLength={300}
              aria-invalid={Boolean(errors[`questions[${qi}].text`])}
            />
            {errorFor(`questions[${qi}].text`)}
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
                  min={1}
                  max={q.options.length}
                  value={q.maxSelections}
                  onChange={(e) => updateQuestion(q.id, { maxSelections: e.target.value })}
                  placeholder="No limit"
                />
                {errorFor(`questions[${qi}].maxSelections`)}
              </div>
            )}
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={q.isRequired} onChange={(e) => updateQuestion(q.id, { isRequired: e.target.checked })} />
            Answer required
          </label>

          <fieldset className="option-editor">
            <legend>Options</legend>
            {q.options.map((o, oi) => (
              <div key={o.id} className="option-row">
                <input
                  value={o.text}
                  onChange={(e) => updateOption(q.id, o.id, e.target.value)}
                  placeholder={`Option ${oi + 1}`}
                  aria-label={`Option ${oi + 1}`}
                  maxLength={200}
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
            {errorFor(`questions[${qi}].options`)}
            {!locked && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => addOption(q.id)} disabled={q.options.length >= 20}>
                + Add option
              </button>
            )}
          </fieldset>
        </fieldset>
      ))}

      {!locked && (
        <button type="button" className="btn btn-outline add-question" onClick={() => setQuestions((qs) => [...qs, newQuestion()])}>
          + Add question
        </button>
      )}

      {(serverError || errors.questions) && (
        <p className="notice notice-error" role="alert">
          {serverError} {errors.questions}
        </p>
      )}

      <div className="ballot-footer card">
        <span className="muted">
          {questions.length} question{questions.length === 1 ? '' : 's'}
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

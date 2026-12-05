import { useState } from 'react';
import PageHeader from '../components/PageHeader.jsx';

let uid = 0;
const nextId = () => `tmp-${++uid}`;

const newQuestion = () => ({
  id: nextId(),
  text: '',
  type: 'single',
  maxSelections: '',
  options: [
    { id: nextId(), text: '' },
    { id: nextId(), text: '' },
  ],
});

const toLocalInput = (date) => {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

export default function CreatePoll() {
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    type: 'survey',
    opensAt: toLocalInput(new Date()),
    closesAt: toLocalInput(new Date(Date.now() + 7 * 86400000)),
    resultsVisibility: 'after_vote',
  }));
  const [questions, setQuestions] = useState(() => [newQuestion()]);
  const [message, setMessage] = useState('');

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

  const handleSubmit = (e) => {
    e.preventDefault();
    // Full validation + POST /api/polls arrive in Modules 2 & 3.
    setMessage('Poll builder layout is ready. Saving polls will be enabled in Module 2 (organizer CRUD).');
  };

  return (
    <div className="narrow">
      <PageHeader
        eyebrow="Organizer"
        title="Create a poll"
        subtitle="Set up an election or survey with one or more questions and a closing time."
      />

      <form className="builder" onSubmit={handleSubmit}>
        <section className="card form-section">
          <h2 className="h3">Details</h2>
          <div className="field">
            <label htmlFor="title">Title</label>
            <input id="title" value={form.title} onChange={setField('title')} placeholder="e.g. Student Council Elections 2026" maxLength={140} />
          </div>
          <div className="field">
            <label htmlFor="description">Description</label>
            <textarea id="description" rows={3} value={form.description} onChange={setField('description')} placeholder="What is this poll about?" />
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
              <input id="opensAt" type="datetime-local" value={form.opensAt} onChange={setField('opensAt')} />
            </div>
            <div className="field">
              <label htmlFor="closesAt">Closes at</label>
              <input id="closesAt" type="datetime-local" value={form.closesAt} onChange={setField('closesAt')} />
            </div>
          </div>
        </section>

        {questions.map((q, qi) => (
          <section key={q.id} className="card form-section question-editor">
            <div className="question-editor-head">
              <h2 className="h3">
                <span className="q-number">Q{qi + 1}</span> Question
              </h2>
              <div className="icon-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveQuestion(qi, -1)} disabled={qi === 0} aria-label="Move question up">
                  ↑
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveQuestion(qi, 1)} disabled={qi === questions.length - 1} aria-label="Move question down">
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
            </div>

            <div className="field">
              <label htmlFor={`${q.id}-text`}>Question text</label>
              <input id={`${q.id}-text`} value={q.text} onChange={(e) => updateQuestion(q.id, { text: e.target.value })} placeholder="Ask something…" />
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
                </div>
              )}
            </div>

            <fieldset className="option-editor">
              <legend>Options</legend>
              {q.options.map((o, oi) => (
                <div key={o.id} className="option-row">
                  <input value={o.text} onChange={(e) => updateOption(q.id, o.id, e.target.value)} placeholder={`Option ${oi + 1}`} aria-label={`Option ${oi + 1}`} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeOption(q.id, o.id)} disabled={q.options.length <= 2} aria-label={`Remove option ${oi + 1}`}>
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => addOption(q.id)} disabled={q.options.length >= 20}>
                + Add option
              </button>
            </fieldset>
          </section>
        ))}

        <button type="button" className="btn btn-outline add-question" onClick={() => setQuestions((qs) => [...qs, newQuestion()])}>
          + Add question
        </button>

        <div className="ballot-footer card">
          <span className="muted">
            {questions.length} question{questions.length === 1 ? '' : 's'}
          </span>
          <div className="icon-actions">
            <button type="submit" className="btn btn-outline">
              Save draft
            </button>
            <button type="submit" className="btn btn-primary">
              Publish poll
            </button>
          </div>
        </div>
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </form>
    </div>
  );
}

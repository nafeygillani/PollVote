import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PollEditor from './PollEditor.jsx';
import { createPoll, updatePoll } from '../services/api.js';
import { makePoll } from '../test/fixtures.js';

vi.mock('../services/api.js', () => ({ createPoll: vi.fn(), updatePoll: vi.fn() }));

function renderEditor(poll) {
  return render(
    <MemoryRouter initialEntries={['/polls/new']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/polls/new" element={<PollEditor poll={poll} />} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

async function fillValidPoll(user) {
  await user.type(screen.getByLabelText(/^Title/), 'Library hours');
  await user.type(screen.getByLabelText(/^Question text/), 'Open until midnight?');
  await user.type(screen.getByLabelText('Question 1, option 1'), 'Yes');
  await user.type(screen.getByLabelText('Question 1, option 2'), 'No');
}

describe('PollEditor', () => {
  beforeEach(() => vi.clearAllMocks());

  test('shows every problem on publish, focuses the first and sends nothing', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Publish poll' }));

    expect(screen.getByText(/at least 3 characters/)).toBeInTheDocument();
    expect(screen.getByText('Write the question.')).toBeInTheDocument();
    expect(screen.getByText(/Fill in every option/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/Please fix the 3 highlighted fields/);
    await waitFor(() => expect(screen.getByLabelText(/^Title/)).toHaveFocus());
    expect(createPoll).not.toHaveBeenCalled();
  });

  test('only flags a field after the user leaves it', async () => {
    const user = userEvent.setup();
    renderEditor();
    expect(screen.queryByText(/at least 3 characters/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Title/), 'ab');
    await user.tab();
    expect(screen.getByText(/at least 3 characters/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toHaveAttribute('aria-invalid', 'true');
  });

  test('rejects duplicate options and an impossible max selections', async () => {
    const user = userEvent.setup();
    renderEditor();
    await fillValidPoll(user);
    await user.clear(screen.getByLabelText('Question 1, option 2'));
    await user.type(screen.getByLabelText('Question 1, option 2'), 'yes');
    await user.selectOptions(screen.getByLabelText('Answer type'), 'multiple');
    await user.type(screen.getByLabelText('Max selections'), '4');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(screen.getByText('Options must be different from each other.')).toBeInTheDocument();
    expect(screen.getByText(/whole number from 1 to 2/)).toBeInTheDocument();
    expect(createPoll).not.toHaveBeenCalled();
  });

  test('publishes a valid poll and returns to the dashboard', async () => {
    createPoll.mockResolvedValue({ _id: 'p1', title: 'Library hours', isPublished: true });
    const user = userEvent.setup();
    renderEditor();
    await fillValidPoll(user);
    await user.click(screen.getByRole('button', { name: '1 week' }));
    expect(screen.getByText('Open for 7 days')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publish poll' }));

    expect(createPoll).toHaveBeenCalledTimes(1);
    const payload = createPoll.mock.calls[0][0];
    expect(payload).toMatchObject({
      title: 'Library hours',
      isPublished: true,
      questions: [{ text: 'Open until midnight?', type: 'single', options: ['Yes', 'No'], isRequired: true }],
    });
    expect(new Date(payload.closesAt) - new Date(payload.opensAt)).toBeCloseTo(7 * 86_400_000, -5);
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
  });

  test('shows field errors sent back by the API', async () => {
    createPoll.mockRejectedValue(Object.assign(new Error('Validation failed'), { details: { title: 'Title is taken' } }));
    const user = userEvent.setup();
    renderEditor();
    await fillValidPoll(user);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(await screen.findByText('Title is taken')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Please fix the highlighted fields.');
  });

  test('locks questions once a poll has responses and only sends changed fields', async () => {
    updatePoll.mockResolvedValue({ _id: 'poll1', title: 'Renamed poll' });
    const user = userEvent.setup();
    renderEditor(makePoll({ totalResponses: 3 }));

    expect(screen.getByText(/already responded/)).toBeInTheDocument();
    expect(screen.getByLabelText('Opens at')).toBeDisabled();
    expect(screen.queryByRole('button', { name: '+ Add question' })).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Title/));
    await user.type(screen.getByLabelText(/^Title/), 'Renamed poll');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const [, payload] = updatePoll.mock.calls[0];
    expect(payload.title).toBe('Renamed poll');
    expect(payload).not.toHaveProperty('questions');
    expect(payload).not.toHaveProperty('opensAt');
    expect(payload).not.toHaveProperty('closesAt');
  });
});

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PollDetail from './PollDetail.jsx';
import { fetchPoll, submitVote } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { makePoll } from '../test/fixtures.js';

vi.mock('../services/api.js', () => ({ fetchPoll: vi.fn(), submitVote: vi.fn() }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const signedIn = { session: { user: { id: 'sb-1' } }, user: { isVerified: true }, loading: false };

function renderBallot() {
  return render(
    <MemoryRouter initialEntries={['/polls/poll1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/polls/:id" element={<PollDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Ballot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue(signedIn);
    fetchPoll.mockResolvedValue({ data: makePoll(), isDemo: false });
  });

  test('guests are asked to log in and cannot pick options', async () => {
    useAuth.mockReturnValue({ session: null, user: null, loading: false });
    renderBallot();
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ayesha')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
  });

  test('unverified users see why they cannot submit', async () => {
    useAuth.mockReturnValue({ ...signedIn, user: { isVerified: false } });
    renderBallot();
    expect(await screen.findByText(/Confirm your email address/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit response' })).toBeDisabled();
  });

  test('multiple choice stops at the maximum number of selections', async () => {
    const user = userEvent.setup();
    renderBallot();
    await user.click(await screen.findByLabelText('Robotics'));
    await user.click(screen.getByLabelText('Debate'));
    await user.click(screen.getByLabelText('Chess'));
    expect(screen.getByLabelText('Robotics')).toBeChecked();
    expect(screen.getByLabelText('Debate')).toBeChecked();
    expect(screen.getByLabelText('Chess')).not.toBeChecked();
    expect(screen.getByText('Select up to 2')).toBeInTheDocument();
  });

  test('required questions must be answered before submitting', async () => {
    const user = userEvent.setup();
    renderBallot();
    await user.click(await screen.findByLabelText('Robotics'));
    await user.click(screen.getByRole('button', { name: 'Submit response' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please answer every required question');
    expect(submitVote).not.toHaveBeenCalled();
  });

  test('submits the chosen options once and shows the confirmation', async () => {
    submitVote.mockResolvedValue({
      poll: makePoll({ hasVoted: true, myVote: { submittedAt: new Date().toISOString(), answers: [{ question: 'q1', optionIds: ['q1b'] }] } }),
    });
    const user = userEvent.setup();
    renderBallot();
    await user.click(await screen.findByLabelText('Bilal'));
    await user.click(screen.getByLabelText('Chess'));
    await user.click(screen.getByRole('button', { name: 'Submit response' }));

    expect(submitVote).toHaveBeenCalledWith('poll1', [
      { question: 'q1', optionIds: ['q1b'] },
      { question: 'q2', optionIds: ['q2c'] },
    ]);
    expect(await screen.findByText(/your response has been recorded/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Bilal')).toBeChecked();
  });

  test('a rejected vote (poll closed meanwhile) shows the reason and reloads the poll', async () => {
    submitVote.mockRejectedValue(Object.assign(new Error('This poll has closed'), { status: 403 }));
    const user = userEvent.setup();
    renderBallot();
    await user.click(await screen.findByLabelText('Ayesha'));
    await user.click(screen.getByRole('button', { name: 'Submit response' }));
    expect(await screen.findByText('This poll has closed')).toBeInTheDocument();
    expect(fetchPoll).toHaveBeenCalledTimes(2);
  });

  test('closed polls point to the results', async () => {
    fetchPoll.mockResolvedValue({ data: makePoll({ status: 'closed' }), isDemo: false });
    renderBallot();
    expect(await screen.findByText(/Voting for this poll has ended/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ayesha')).toBeDisabled();
  });
});

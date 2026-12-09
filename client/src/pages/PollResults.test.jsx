import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PollResults from './PollResults.jsx';
import { fetchPoll } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { makePoll } from '../test/fixtures.js';

vi.mock('../services/api.js', () => ({ fetchPoll: vi.fn() }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function renderResults() {
  return render(
    <MemoryRouter initialEntries={['/polls/poll1/results']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/polls/:id/results" element={<PollResults />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Results', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ session: null });
  });

  test('shows percentages, leaders, ties and the viewer’s own choice', async () => {
    fetchPoll.mockResolvedValue({
      data: makePoll({ myVote: { answers: [{ question: 'q1', optionIds: ['q1b'] }] } }),
      isDemo: false,
    });
    renderResults();

    const ayesha = await screen.findByRole('progressbar', { name: 'Ayesha' });
    expect(ayesha).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByRole('progressbar', { name: 'Bilal' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('progressbar', { name: 'Robotics' })).toHaveAttribute('aria-valuenow', '50');

    expect(screen.getByText('Leading')).toBeInTheDocument();
    expect(screen.getAllByText('Tied')).toHaveLength(2);
    expect(screen.getByText('Your vote')).toBeInTheDocument();

    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getByText('Ayesha')).toBeInTheDocument();
    expect(within(summary).getByText('Tie: Robotics, Debate')).toBeInTheDocument();
    expect(screen.getByText(/^Live · updated/)).toBeInTheDocument();
  });

  test('closed elections show the winners as final', async () => {
    fetchPoll.mockResolvedValue({ data: makePoll({ status: 'closed' }), isDemo: false });
    renderResults();
    expect(await screen.findByText('Final results')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Winners' })).toBeInTheDocument();
  });

  test('sealed results explain when they will appear', async () => {
    fetchPoll.mockResolvedValue({
      data: makePoll({ resultsVisibility: 'after_close', resultsVisible: false }),
      isDemo: false,
    });
    renderResults();
    expect(await screen.findByText('Results are sealed')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  test('"after vote" polls ask the viewer to vote first', async () => {
    fetchPoll.mockResolvedValue({
      data: makePoll({ resultsVisibility: 'after_vote', resultsVisible: false }),
      isDemo: false,
    });
    renderResults();
    expect(await screen.findByText('Vote to see the results')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the ballot' })).toHaveAttribute('href', '/polls/poll1');
  });

  test('a poll with no votes yet shows zeros, not errors', async () => {
    const poll = makePoll();
    poll.questions.forEach((q) => q.options.forEach((o) => (o.voteCount = 0)));
    fetchPoll.mockResolvedValue({ data: poll, isDemo: false });
    renderResults();
    expect(await screen.findAllByText('No votes yet')).toHaveLength(2);
    expect(screen.getByRole('progressbar', { name: 'Ayesha' })).toHaveAttribute('aria-valuenow', '0');
  });
});

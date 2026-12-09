import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Polls from './Polls.jsx';
import { fetchPolls } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { makePoll } from '../test/fixtures.js';

vi.mock('../services/api.js', () => ({ fetchPolls: vi.fn() }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function Url() {
  const { search } = useLocation();
  return <output data-testid="url">{search}</output>;
}

const page = (polls, meta = {}) => ({
  data: polls,
  isDemo: false,
  meta: { total: polls.length, page: 1, limit: 12, pages: 1, counts: { all: 3, open: 2, upcoming: 0, closed: 1 }, ...meta },
});

function renderPolls(url = '/polls') {
  return render(
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/polls" element={<><Polls /><Url /></>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Polls page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ isOrganizer: false });
    fetchPolls.mockResolvedValue(page([makePoll(), makePoll({ _id: 'poll2', title: 'Cafeteria survey', type: 'survey' })]));
  });

  test('lists polls with status counts', async () => {
    renderPolls();
    expect(await screen.findByText('Cafeteria survey')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open\s*2/ })).toBeInTheDocument();
    expect(screen.getByText('Showing 1–2 of 2 polls')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '+ New poll' })).not.toBeInTheDocument();
  });

  test('organizers get a New poll button', async () => {
    useAuth.mockReturnValue({ isOrganizer: true });
    renderPolls();
    expect(await screen.findByRole('link', { name: '+ New poll' })).toBeInTheDocument();
  });

  test('status, type and sort filters go into the URL and the request', async () => {
    const user = userEvent.setup();
    renderPolls();
    await screen.findByText('Cafeteria survey');

    await user.click(screen.getByRole('button', { name: /Closed/ }));
    await waitFor(() => expect(fetchPolls).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'closed', page: 1 })));
    expect(screen.getByTestId('url')).toHaveTextContent('?status=closed');

    await user.selectOptions(screen.getByLabelText('Poll type'), 'election');
    await user.selectOptions(screen.getByLabelText('Sort by'), 'popular');
    await waitFor(() =>
      expect(fetchPolls).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'closed', type: 'election', sort: 'popular' }))
    );
  });

  test('search waits for the user to stop typing', async () => {
    const user = userEvent.setup();
    renderPolls();
    await screen.findByText('Cafeteria survey');
    const calls = fetchPolls.mock.calls.length;

    await user.type(screen.getByLabelText('Search polls'), 'cafe');
    expect(fetchPolls.mock.calls.length).toBe(calls);
    await waitFor(() => expect(fetchPolls).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'cafe' })));
    expect(fetchPolls.mock.calls.length).toBe(calls + 1);
  });

  test('ignores invalid filters in the URL', async () => {
    renderPolls('/polls?status=hacked&sort=random&page=-4');
    await screen.findByText('Cafeteria survey');
    expect(fetchPolls).toHaveBeenCalledWith({ status: 'all', type: 'all', sort: 'newest', q: '', page: 1 });
  });

  test('empty results offer to clear the filters', async () => {
    fetchPolls.mockResolvedValue(page([], { counts: { all: 0, open: 0, upcoming: 0, closed: 0 } }));
    const user = userEvent.setup();
    renderPolls('/polls?q=zzz');
    expect(await screen.findByText('No polls match')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(screen.getByTestId('url')).toHaveTextContent(/^$/);
  });

  test('pages through results', async () => {
    fetchPolls.mockResolvedValue(page([makePoll()], { total: 13, pages: 2 }));
    const user = userEvent.setup();
    renderPolls();
    await user.click(await screen.findByRole('button', { name: 'Next →' }));
    await waitFor(() => expect(fetchPolls).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  test('a failed request can be retried', async () => {
    fetchPolls.mockRejectedValueOnce(Object.assign(new Error('Can’t reach the server.'), { network: true, status: 0 }));
    const user = userEvent.setup();
    renderPolls();
    expect(await screen.findByText('You seem to be offline')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Cafeteria survey')).toBeInTheDocument();
  });
});

import { Link } from 'react-router-dom';
import PollCard from '../components/PollCard.jsx';
import { Loader, DemoNotice } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPolls } from '../services/api.js';
import { getPollStatus } from '../utils/poll.js';

const features = [
  {
    title: 'Verified participants',
    text: 'Only authenticated, verified campus members can take part in elections and surveys.',
  },
  {
    title: 'One response per poll',
    text: 'Every user gets exactly one ballot per poll — enforced right down at the database level.',
  },
  {
    title: 'Scheduled closing',
    text: 'Organizers set opening and closing times; voting stops automatically when time runs out.',
  },
  {
    title: 'Clear results',
    text: 'Percentage-based result bars help communities review outcomes at a glance.',
  },
];

export default function Home() {
  const { data: polls, isDemo, loading } = useAsync(fetchPolls, []);
  const openPolls = (polls || []).filter((p) => getPollStatus(p) === 'open').slice(0, 3);

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Campus elections &amp; surveys</p>
          <h1>
            Every voice counted. <span className="accent">Once.</span>
          </h1>
          <p className="lead muted">
            PollVote lets organizers run secure elections and multi-question surveys, while verified students
            cast exactly one response — with clear, percentage-based results.
          </p>
          <div className="hero-actions">
            <Link to="/polls" className="btn btn-primary btn-lg">
              Browse open polls
            </Link>
            <Link to="/polls/new" className="btn btn-outline btn-lg">
              Create a poll
            </Link>
          </div>
        </div>
        <div className="hero-art card" aria-hidden="true">
          <p className="small muted">Student Council · President</p>
          {[
            ['Ayesha Khan', 41],
            ['Bilal Ahmed', 34],
            ['Sara Malik', 25],
          ].map(([name, pct]) => (
            <div key={name} className="result-row">
              <div className="result-label">
                <span>{name}</span>
                <span className="result-value">{pct}%</span>
              </div>
              <div className="result-track">
                <div className="result-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="feature-grid">
          {features.map((f) => (
            <div key={f.title} className="card feature">
              <h3>{f.title}</h3>
              <p className="muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Open right now</h2>
          <Link to="/polls" className="link">
            See all polls →
          </Link>
        </div>
        <DemoNotice show={isDemo} />
        {loading ? (
          <Loader />
        ) : openPolls.length ? (
          <div className="poll-grid">
            {openPolls.map((p) => (
              <PollCard key={p._id} poll={p} />
            ))}
          </div>
        ) : (
          <p className="muted">No polls are open at the moment.</p>
        )}
      </section>
    </>
  );
}

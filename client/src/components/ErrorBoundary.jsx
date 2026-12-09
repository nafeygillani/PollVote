import { Component } from 'react';

/**
 * Catches rendering errors so one broken page shows a message instead of a
 * blank screen. Layout gives it a key per route, so navigating away resets it.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="state card" role="alert">
        <h2>This page ran into a problem</h2>
        <p className="muted">Something unexpected happened while showing this page. Reloading usually fixes it.</p>
        <div className="icon-actions">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
          <a href="/polls" className="btn btn-outline">
            Go to polls
          </a>
        </div>
      </div>
    );
  }
}

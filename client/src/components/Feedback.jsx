import { Component } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

export function StatusBanner({ variant = 'info', title, children, action }) {
  const Icon =
    variant === 'error'
      ? AlertCircle
      : variant === 'success'
        ? CheckCircle2
        : variant === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div
      className={`status-banner status-${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon size={18} className="status-banner-icon" aria-hidden="true" />
      <div className="status-banner-body">
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className="status-banner-action">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading…', hint = '' }) {
  return (
    <div className="state-card" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <h3>{label}</h3>
      {hint && <p>{hint}</p>}
      <div className="skeleton-lines" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <section className="state-card">
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className="state-actions">{action}</div>}
    </section>
  );
}

export function PortfolioStatusBadge({ status }) {
  const normalized = String(status || 'DRAFT').toUpperCase();
  const variant =
    normalized === 'PUBLISHED'
      ? 'success'
      : normalized === 'TAKEN_DOWN' || normalized === 'FAILED'
        ? 'error'
        : normalized === 'GENERATING'
          ? 'warning'
          : 'neutral';
  return <span className={`badge badge-${variant}`}>{normalized}</span>;
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error.' };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="state-card" role="alert">
          <h3>Something went wrong rendering this screen</h3>
          <p>{this.state.message}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Try Again
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}

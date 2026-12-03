import { AlertCircle, CheckCircle2, Info, Loader2, AlertTriangle, FolderOpen } from 'lucide-react';

const STATUS_VARIANTS = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  GENERATING: { label: 'Generating', tone: 'info' },
  READY: { label: 'Ready', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'error' },
  PUBLISHED: { label: 'Published', tone: 'success' },
  TAKEN_DOWN: { label: 'Taken Down', tone: 'error' }
};

export function StatusBanner({ variant = 'info', title, children, action = null }) {
  const icons = {
    info: <Info size={18} aria-hidden="true" />,
    success: <CheckCircle2 size={18} aria-hidden="true" />,
    warning: <AlertTriangle size={18} aria-hidden="true" />,
    error: <AlertCircle size={18} aria-hidden="true" />
  };

  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div className={`status-banner status-banner-${variant}`} role={role}>
      <span className="status-banner-icon">{icons[variant] || icons.info}</span>
      <div className="status-banner-body">
        {title && <strong>{title}</strong>}
        <div>{children}</div>
      </div>
      {action && <div className="status-banner-action">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading…', hint = '' }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <Loader2 size={24} className="spin" aria-hidden="true" />
      <p className="loading-title">{label}</p>
      {hint && <p className="loading-hint">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, description, action = null }) {
  return (
    <div className="empty-state">
      <FolderOpen size={28} aria-hidden="true" />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}

export function PortfolioStatusBadge({ status = 'DRAFT' }) {
  const meta = STATUS_VARIANTS[status] || STATUS_VARIANTS.DRAFT;
  return <span className={`badge badge-${meta.tone}`}>{meta.label}</span>;
}

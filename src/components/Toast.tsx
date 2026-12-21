import { CheckCircle2, X } from 'lucide-react';

interface ToastProps {
  message: string | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm bg-inverse-surface text-inverse-on-surface px-4 py-3 rounded-md shadow-lg flex items-center gap-3 border border-on-surface/20"
    >
      <CheckCircle2 className="w-4 h-4 text-success-container shrink-0" aria-hidden="true" />
      <p className="text-sm font-medium leading-snug">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 text-inverse-on-surface/70 hover:text-inverse-on-surface cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

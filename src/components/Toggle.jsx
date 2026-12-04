export default function Toggle({ enabled, onChange, testId, disabled = false }) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!enabled)}
      className={`relative flex-shrink-0 w-11 h-6 rounded-full overflow-hidden transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        enabled ? 'btn-brand' : 'bg-slate-200'
      }`}
    >
      <span
        className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform"
        style={{ transform: enabled ? 'translateX(22px)' : 'translateX(0)' }}
      />
    </button>
  );
}

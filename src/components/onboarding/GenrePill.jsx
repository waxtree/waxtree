const pillClass = (selected, suggested) => {
  if (selected) return 'border-primary bg-primary text-primary-foreground';
  if (suggested) return 'border-primary/30 bg-accent/40 text-foreground hover:border-primary/60';
  return 'border-border bg-card text-foreground/80 hover:border-primary/40 hover:text-foreground';
};

export const GenrePill = ({ label, selected, suggested, onToggle }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onToggle}
    className={`rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors ${pillClass(selected, suggested)}`}
  >
    {label}
  </button>
);

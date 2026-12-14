import { Check } from 'lucide-react';

// A native radio under the hood (visually hidden), so arrow-key navigation
// inside the group, focus and screen-reader semantics all come for free.
export const OptionCard = ({ name, icon: Icon, title, description, selected, onSelect }) => (
  <label
    className={`flex w-full cursor-pointer items-start gap-3.5 rounded-lg border bg-card p-4 text-left transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${selected ? 'border-primary shadow-[0_0_0_1px_var(--primary)]' : 'border-border hover:border-primary/40'}`}
  >
    <input type="radio" name={name} checked={selected} onChange={onSelect} className="sr-only" />
    {Icon && <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />}
    <span className="min-w-0 flex-1">
      <strong className="block text-[15px] font-semibold text-foreground">{title}</strong>
      <span className="mt-1 block text-sm leading-6 text-muted-foreground">{description}</span>
    </span>
    <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${selected ? 'border-primary bg-primary text-accent' : 'border-border bg-background'}`}>
      {selected && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
    </span>
  </label>
);

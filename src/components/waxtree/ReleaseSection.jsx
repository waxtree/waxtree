import { ReleaseCard } from '@/components/waxtree/ReleaseCard';

export const ReleaseSection = ({ title, groups, ...props }) => {
  if (!groups.length) return null;
  return (
    <section className="mt-12">
      <h2 className="flex items-baseline gap-2 border-b border-border pb-2.5 text-sm font-medium">
        {title}
        <span className="tabular-nums text-muted-foreground">{groups.length}</span>
      </h2>
      <div className="divide-y divide-border">{groups.map(group => <ReleaseCard key={group.key} group={group} {...props} />)}</div>
    </section>
  );
};

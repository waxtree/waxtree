import { ArtistIcon } from '@/components/waxtree/icons/ArtistIcon';
import { LabelIcon } from '@/components/waxtree/icons/LabelIcon';
import { chipLink } from '@/lib/waxtreeUi';

export const RelatedEntities = ({ node, data, isLabel, actions }) => {
  const entries = isLabel
    ? [data.parentLabel && { ...data.parentLabel, prefix: 'Parent: ' }, ...(data.sublabels || []).slice(0, 6)].filter(Boolean)
    : (data.aliases || []).slice(0, 6);
  if (!entries.length) return null;

  return (
    <div className="mb-5 flex flex-wrap gap-1.5">
      {entries.map(entry => (
        <button
          key={`${entry.type}-${entry.id}`}
          type="button"
          onClick={() => actions.addNode(entry.type || (isLabel ? 'label' : 'artist'), entry.id, entry.name, node.id, node.branchId, { background: true })}
          className={chipLink}
        >
          {entry.type === 'label' || isLabel ? <LabelIcon className="size-3.5 text-muted-foreground" /> : <ArtistIcon className="size-3.5 text-muted-foreground" />}{entry.prefix && <span className="text-muted-foreground">{entry.prefix}</span>}{entry.name}
        </button>
      ))}
    </div>
  );
};

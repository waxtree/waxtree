import { Check, FolderInput, Hash, Pin, Tags, X } from 'lucide-react';
import { useState } from 'react';
import { ArtistIcon } from '@/components/waxtree/icons/ArtistIcon';
import { LabelIcon } from '@/components/waxtree/icons/LabelIcon';

export const SidebarNode = ({ node, depth, state, actions }) => {
  const active = node.id === state.selectedId;
  const [tagging, setTagging] = useState(false);
  const [tag, setTag] = useState('');
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [dropZone, setDropZone] = useState(null); // 'before' | 'inside' | 'after'

  // Middle band drops ONTO the node (becomes its child) — top/bottom bands
  // reorder as a sibling before/after it, same as any list drag-to-reorder.
  // 30/40/30 split, wide enough for the middle "make it a sub-node" target
  // to be reliably hittable without a ruler.
  const zoneFor = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - rect.top) / rect.height;
    return ratio < 0.3 ? 'before' : ratio > 0.7 ? 'after' : 'inside';
  };
  const handleDragOver = event => {
    event.preventDefault();
    setDropZone(zoneFor(event));
  };
  const handleDrop = event => {
    event.preventDefault();
    event.stopPropagation();
    // Recomputed fresh here rather than trusting the `dropZone` state set
    // by the last dragover — dragover and drop can fire close enough
    // together that React hasn't re-rendered handleDrop's own closure
    // with the latest setDropZone() yet, so reading `dropZone` here could
    // silently act on a stale (often still-null) value. Confirmed live:
    // dropping dead-center on a node was landing as 'before' instead of
    // 'inside' because of exactly this.
    const draggedId = event.dataTransfer.getData('text/plain');
    if (draggedId && draggedId !== node.id) actions.repositionNode(draggedId, node.id, zoneFor(event));
    setDropZone(null);
  };

  return (
    <>
      <div
        draggable
        onDragStart={event => event.dataTransfer.setData('text/plain', node.id)}
        onDragEnd={() => setDropZone(null)}
        onDragOver={handleDragOver}
        onDragLeave={() => setDropZone(null)}
        onDrop={handleDrop}
        onClick={() => actions.selectNode(node.id)}
        data-tour-node={node.id}
        style={{ paddingLeft: 10 + depth * 14 }}
        aria-current={active ? 'true' : undefined}
        className={`group relative mx-1.5 flex cursor-pointer items-start gap-2 rounded-md py-1.5 pr-2 transition-colors ${node.justAdded ? 'animate-pulse bg-accent/60' : active ? 'bg-primary/10 text-foreground' : 'hover:bg-sidebar-accent'} ${dropZone === 'inside' ? 'outline-2 outline-dashed -outline-offset-2 outline-primary' : ''}`}
      >
        {/* The branch's guide lines, one per level, so the tree reads as a tree. */}
        {Array.from({ length: depth }, (_, level) => (
          <span key={level} aria-hidden="true" style={{ left: 16 + level * 14 }} className="pointer-events-none absolute inset-y-0 w-px bg-border" />
        ))}
        {(dropZone === 'before' || dropZone === 'after') && <span className={`absolute inset-x-0 h-0.5 bg-primary ${dropZone === 'before' ? 'top-0' : 'bottom-0'}`} />}
        <span className={`relative flex size-4 shrink-0 items-center justify-center pt-0.5 ${active ? 'text-primary' : 'text-muted-foreground'}`}>{node.type === 'label' || node.type === 'bcLabel' ? <LabelIcon className="size-3.5" /> : node.type === 'genreYear' ? <Tags className="size-3.5" /> : <ArtistIcon className="size-3.5" />}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {node.pinned && <Pin aria-label="Pinned" className="size-3 shrink-0 fill-current text-primary" />}
            <span className={`min-w-0 flex-1 truncate text-[13px] ${active ? 'font-semibold' : ''}`}>{node.name}</span>
            {node.loaded && actions.nodeFullyExplored(node) && <span title="Every release explored" className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary"><Check aria-hidden="true" className="size-3" />Done</span>}
          </div>
          {node.tags?.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {node.tags.map(value => <span key={value} className="text-xs text-muted-foreground">#{value}</span>)}
            </div>
          )}
        </div>
        <div className={`relative flex shrink-0 gap-1.5 pt-0.5 ${branchMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100'}`}>
          <button type="button" title="Pin" aria-label="Pin" onClick={event => { event.stopPropagation(); actions.togglePin(node.id); }} className="text-muted-foreground hover:text-primary"><Pin className="size-3.5" /></button>
          <button type="button" title="Tag" aria-label="Tag" onClick={event => { event.stopPropagation(); setTagging(value => !value); }} className="text-muted-foreground hover:text-primary"><Hash className="size-3.5" /></button>
          <button type="button" title="Move to branch" aria-label="Move to branch" onClick={event => { event.stopPropagation(); setBranchMenuOpen(value => !value); }} className="text-muted-foreground hover:text-primary"><FolderInput className="size-3.5" /></button>
          <button type="button" title="Remove" aria-label="Remove" onClick={event => { event.stopPropagation(); actions.removeNode(node.id); }} className="text-muted-foreground hover:text-destructive"><X className="size-3.5" /></button>
          {branchMenuOpen && (
            <div className="absolute right-0 top-[calc(100%+4px)] z-[400] min-w-[160px] overflow-hidden rounded-md border border-border bg-popover p-1 shadow-[var(--wt-shadow)]" onClick={event => event.stopPropagation()}>
              {state.branches.filter(branch => branch.id !== node.branchId).map(branch => (
                <button key={branch.id} type="button" onClick={() => { actions.moveNodeToBranch(node.id, branch.id); setBranchMenuOpen(false); }} className="block w-full truncate rounded-sm px-2.5 py-1.5 text-left text-[13px] hover:bg-secondary">{branch.name}</button>
              ))}
              {state.branches.length <= 1 && <span className="block px-2.5 py-1.5 text-xs text-muted-foreground">No other branches</span>}
            </div>
          )}
        </div>
      </div>
      {tagging && (
        <div style={{ paddingLeft: 34 + depth * 14 }} className="flex gap-1.5 px-2 pb-2">
          <input
            autoFocus
            value={tag}
            onChange={event => setTag(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { actions.addTag(node.id, tag); setTag(''); setTagging(false); } }}
            className="min-w-0 flex-1 rounded-md border border-primary bg-card px-2 py-1 text-xs outline-none"
            aria-label="New tag"
            placeholder="Add a tag, then Enter"
          />
        </div>
      )}
    </>
  );
};

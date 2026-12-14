import { Lock, Pin, Plus, X } from 'lucide-react';
import { useEffect } from 'react';
import { SidebarNode } from '@/components/waxtree/SidebarNode';
import { Button } from '@/components/ui/button';
import { hScrollThin } from '@/lib/waxtreeUi';

export const Sidebar = ({ state, actions, open, mobileOpen, onCloseMobile }) => {
  // Tapping a node in the mobile drawer should show its content AND close
  // the drawer, same as any mobile nav pattern — this is cheaper than
  // threading an onSelect callback through SidebarNode's own click handler
  // (shared with desktop, where it must stay a plain selectNode call), and
  // mobileOpen is always false on desktop (nothing ever sets it there), so
  // this never fires there.
  useEffect(() => { if (mobileOpen) onCloseMobile(); }, [state.selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  const allTags = [...new Set(state.nodes.flatMap(node => node.tags || []))].sort();
  const branchNodes = state.nodes.filter(node => node.branchId === state.activeBranchId);
  const filtered = state.sbFilterTag ? branchNodes.filter(node => node.tags?.includes(state.sbFilterTag)) : branchNodes;
  const children = parentId => filtered.filter(node => node.parentId === parentId).sort((a, b) => state.sbPinFirst ? Number(b.pinned) - Number(a.pinned) : 0);

  let shownNodes = 0;
  // Children render before (above) their own parent, which renders last
  // (at the bottom of its own block) — a parent is inherently "older" than
  // anything explored from it, same reasoning as the newest-node-on-top
  // sibling order, just applied to the parent/child axis too.
  const renderNodes = (parentId = null, depth = 0) => {
    const output = [];
    children(parentId).forEach(node => {
      if (!state.isPremium && shownNodes >= actions.freeNodeLimit) return;
      shownNodes += 1;
      output.push(...renderNodes(node.id, depth + 1));
      output.push(<SidebarNode key={node.id} node={node} depth={depth} state={state} actions={actions} />);
    });
    return output;
  };

  return (
    <>
      {/* Backdrop only exists in the DOM while the mobile drawer is open —
          zero desktop footprint (mobileOpen is always false there). */}
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 sm:hidden" onClick={onCloseMobile} />}
      <aside data-tour="sidebar" className={`flex min-h-0 flex-col overflow-hidden border-r border-border bg-sidebar sm:transition-[visibility] sm:duration-300 ${open ? '' : 'sm:invisible sm:border-r-0'} max-sm:fixed max-sm:inset-y-0 max-sm:left-0 max-sm:z-50 max-sm:w-[82vw] max-sm:max-w-[300px] max-sm:shadow-2xl max-sm:transition-transform max-sm:duration-200 ${mobileOpen ? 'max-sm:translate-x-0' : 'max-sm:-translate-x-full'}`}>
        {/* Fixed-width inner column: while the grid track slides open or shut the
            contents stay put and are revealed/clipped instead of reflowing. */}
        <div className="flex min-h-0 w-[var(--wt-sidebar-w)] flex-1 flex-col max-[900px]:w-[210px] max-sm:w-auto">
          <div className="hidden shrink-0 items-center justify-between border-b border-border px-3 py-2.5 max-sm:flex">
            <span className="text-[13px] font-medium">Branches</span>
            <button type="button" aria-label="Close branches" onClick={onCloseMobile} className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
          </div>
          <div role="tablist" aria-label="Branches" className={`flex shrink-0 items-end gap-0.5 border-b border-border px-2 pt-2.5 ${hScrollThin}`}>
            {state.branches.map(item => (
              <div
                key={item.id}
                draggable
                onDragStart={event => event.dataTransfer.setData('application/x-wt-branch', item.id)}
                onClick={() => actions.mutateState(value => { value.activeBranchId = item.id; })}
                onDoubleClick={() => { const name = prompt('Branch name:', item.name); if (name) actions.renameBranch(item.id, name); }}
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                  const draggedBranchId = event.dataTransfer.getData('application/x-wt-branch');
                  if (draggedBranchId) {
                    const midpoint = event.currentTarget.getBoundingClientRect().left + event.currentTarget.getBoundingClientRect().width / 2;
                    actions.reorderBranch(draggedBranchId, item.id, event.clientX < midpoint ? 'before' : 'after');
                  } else {
                    actions.moveNodeToBranch(event.dataTransfer.getData('text/plain'), item.id);
                  }
                }}
                role="tab"
                aria-selected={state.activeBranchId === item.id}
                title="Double-click to rename"
                className={`relative -bottom-px flex shrink-0 cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 px-2.5 py-1.5 text-[13px] transition-colors ${state.activeBranchId === item.id ? 'border-border bg-card font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                <span className="max-w-28 truncate">{item.name}</span>
                {state.branches.length > 1 && (
                  <button type="button" aria-label={`Delete branch ${item.name}`} onClick={event => { event.stopPropagation(); if (confirm(`Delete "${item.name}"?`)) actions.removeBranch(item.id); }} className="text-muted-foreground hover:text-destructive"><X aria-hidden="true" className="size-3" /></button>
                )}
              </div>
            ))}
            {!state.isPremium && state.branches.length >= actions.freeWoodLimit
              ? <button type="button" title="Feature soon unlocked" onClick={() => actions.mutateState(value => { value.premiumModal = 'branches'; })} className="inline-flex items-center gap-1 px-2 py-1.5 text-[13px] text-muted-foreground"><Lock aria-hidden="true" className="size-3" />Branch {actions.freeWoodLimit + 1}</button>
              : <button type="button" aria-label="New branch" title="New branch" onClick={actions.addBranch} className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"><Plus aria-hidden="true" className="size-4" /></button>}
          </div>
          <div className="flex shrink-0 items-center gap-2 px-3 py-2">
            <button
              type="button"
              aria-pressed={state.sbPinFirst}
              onClick={() => actions.mutateState(value => { value.sbPinFirst = !value.sbPinFirst; })}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium transition-colors ${state.sbPinFirst ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Pin aria-hidden="true" className="size-3" />
              Pinned first
            </button>
            <select
              aria-label="Filter by tag"
              value={state.sbFilterTag}
              disabled={!allTags.length}
              onChange={event => actions.mutateState(value => { value.sbFilterTag = event.target.value; })}
              className="min-w-0 flex-1 rounded-md border border-border bg-card px-2 py-1 text-xs outline-none disabled:opacity-50"
            >
              <option value="">All tags</option>
              {allTags.map(tag => <option key={tag} value={tag}>#{tag}</option>)}
            </select>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto py-2">
            {!branchNodes.length ? (
              <p className="px-4 py-6 text-center text-[13px] leading-5 text-muted-foreground">This branch is empty. Search an artist or a label to plant the first name.</p>
            ) : state.sbFilterTag ? (
              (state.isPremium ? filtered : filtered.slice(0, actions.freeNodeLimit)).map(node => <SidebarNode key={node.id} node={node} depth={0} state={state} actions={actions} />)
            ) : renderNodes()}
            {!state.isPremium && branchNodes.length > actions.freeNodeLimit && (
              <Button
                variant="secondary"
                className="mx-2 mt-2 h-auto w-[calc(100%-16px)] gap-1.5 py-2 text-xs font-normal text-muted-foreground"
                onClick={() => actions.mutateState(value => { value.premiumModal = 'nodes'; })}
              >
                <Lock aria-hidden="true" className="size-3" />{branchNodes.length - actions.freeNodeLimit} more, coming soon
              </Button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

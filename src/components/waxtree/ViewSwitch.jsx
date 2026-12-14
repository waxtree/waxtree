import { LayoutDashboard, Pickaxe } from 'lucide-react';

const BUTTON = 'flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50';
const ACTIVE = 'bg-card text-foreground shadow-[0_1px_2px_rgba(18,38,27,.12)]';
const IDLE = 'text-muted-foreground hover:text-foreground';

// Header switch between the Home dashboard and digging mode, so going back
// and forth doesn't depend on knowing that the logo is a button. "Digging
// mode" reopens the node you were last on (actions.showDigging); it's off
// until there's a node to go back to.
export const ViewSwitch = ({ state, actions }) => {
  const digging = state.view === 'digging';
  const hasNodes = state.nodes.length > 0;
  return (
    <div role="group" aria-label="View" className="flex shrink-0 items-center gap-0.5 rounded-md bg-secondary p-0.5 max-sm:hidden">
      <button type="button" aria-pressed={!digging} onClick={actions.showDashboard} className={`${BUTTON} ${digging ? IDLE : ACTIVE}`}>
        <LayoutDashboard aria-hidden="true" className="size-3.5" /> Dashboard
      </button>
      <button
        type="button"
        aria-pressed={digging}
        disabled={!hasNodes}
        title={hasNodes ? 'Back to the last artist or label you explored' : 'Open an artist or label first'}
        onClick={actions.showDigging}
        className={`${BUTTON} ${digging ? ACTIVE : IDLE}`}
      >
        <Pickaxe aria-hidden="true" className="size-3.5" /> Digging mode
      </button>
    </div>
  );
};

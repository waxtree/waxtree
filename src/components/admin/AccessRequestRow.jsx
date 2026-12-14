import { Mail } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { fmtDateTime } from '@/lib/admin';

// The limit that was hit is stored in the row's page column.
const LIMIT_LABELS = { 'limit:branches': 'Branch limit', 'limit:nodes': 'Node limit' };

// One "Request access" request: who, which limit, when. Unhandled ones carry
// a green edge; Reply opens the admin's own mail client addressed to the user.
export const AccessRequestRow = ({ request, busy, onToggleRead }) => {
  const unread = !request.read_at;
  const from = [request.username, request.email].filter(Boolean).join(' · ') || 'Deleted account';
  const reply = request.email ? `mailto:${request.email}?subject=${encodeURIComponent('Re: your Waxtree access request')}` : null;
  return (
    <article className={`flex flex-wrap items-center gap-2 border-l-2 py-2.5 pl-3 pr-1 ${unread ? 'border-primary bg-primary/[.04]' : 'border-transparent'}`}>
      <Badge variant={unread ? 'default' : 'secondary'}>{LIMIT_LABELS[request.page] || 'Limit'}</Badge>
      <span className={`min-w-0 truncate ${unread ? 'font-semibold' : ''}`}>{from}</span>
      <span className="text-[11px] text-muted-foreground">{fmtDateTime(request.created_at)}</span>
      <span className="flex-1" />
      {reply && (
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <a href={reply}><Mail className="size-3.5" /> Reply</a>
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" className="rounded-full" disabled={busy} onClick={onToggleRead}>
        {unread ? 'Mark handled' : 'Mark unhandled'}
      </Button>
    </article>
  );
};

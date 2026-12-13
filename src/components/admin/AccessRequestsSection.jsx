import { AccessRequestRow } from '@/components/admin/AccessRequestRow';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// "Request access" requests from the app's Feature-coming-soon popup
// (contact_messages rows of kind 'access'), newest first, kept apart from the
// "Contact us" inbox above it.
export const AccessRequestsSection = ({ state, busyMessage, onToggleRead }) => {
  const pending = state.items?.filter(request => !request.read_at).length || 0;
  return (
    <Card size="sm" className="mt-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          Access requests {pending > 0 && <Badge>{pending} new</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {state.loading && <div className="text-muted-foreground">Loading…</div>}
        {state.error && <div className="text-destructive">Failed to load access requests: {state.error}</div>}
        {state.items && !state.missingTable && !state.items.length && <div className="text-muted-foreground">No access requests yet — they arrive here from &quot;Request access&quot; in the app&apos;s Feature-coming-soon popup.</div>}
        {state.items?.length > 0 && (
          <div className="divide-y divide-border">
            {state.items.map(request => (
              <AccessRequestRow key={request.id} request={request} busy={busyMessage === request.id} onToggleRead={() => onToggleRead(request)} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

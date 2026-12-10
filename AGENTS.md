<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Application architecture

- Keep the exact training schedule and pure date, heart-zone, and activity-matching rules in `src/lib/training.ts` so charts and session cards use a single tested source.
- Identify every session by its stable `id` and store results and day changes by that id, never by calendar date, so a session can be rescheduled inside its own week without losing its record.
- The personal dashboard is browser-only for persistence and direct Intervals.icu calls, as explicitly requested; never embed credentials in source or send them to unrelated services.
- Persist activity-to-session assignments by activity ID and keep extra runs separate from planned sessions; this prevents duplicate imports and preserves the original training targets.
- Keep non-running activities in a separate browser-persisted collection using stable activity IDs and manual-edit priority; classify and summarize them in `src/lib/training.ts` so they never affect running totals or duplicate on sync.

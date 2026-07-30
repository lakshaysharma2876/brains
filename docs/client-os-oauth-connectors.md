# Client OS OAuth Connector Setup

This repo is only Tong Guan's client Second Brain OS. Do not put BrainHQ admin, sales landing pages, checkout, or owner dashboards in this deployment.

## Production Flow

1. Tong opens the protected client OS at `https://tong.brainhq.zip/`.
2. Settings > connect a provider.
3. OAuth redirects back to this app and stores encrypted tokens in Supabase.
4. Tong chooses all sources or selected folders, labels, channels, or boards.
5. Sync imports provider content, uploads text shards to OpenAI Files, and attaches them to `OPENAI_VECTOR_STORE_ID`.
6. Tony G answers using OpenAI file search over Tong's vector store and the local brain graph.
7. Vercel Cron refreshes sources daily and can generate a source-grounded daily brief.

## Required Vercel Env Vars

```bash
OPENAI_API_KEY=
OPENAI_VECTOR_STORE_ID=

CLIENT_SETTINGS_SUPABASE_URL=
CLIENT_SETTINGS_SUPABASE_SERVICE_ROLE_KEY=
CLIENT_SOURCE_SECRET=
CLIENT_CONNECTOR_STATE_SECRET=
CLIENT_ADMIN_API_TOKEN=
CRON_SECRET=

TONG_CLIENT_PASSWORD="I dont even know"
TONG_AUTH_SECRET=
TONG_ASSISTANT_NAME="Tony G"

GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=

MICROSOFT_OAUTH_CLIENT_ID=
MICROSOFT_OAUTH_CLIENT_SECRET=

SLACK_OAUTH_CLIENT_ID=
SLACK_OAUTH_CLIENT_SECRET=

MONDAY_OAUTH_CLIENT_ID=
MONDAY_OAUTH_CLIENT_SECRET=
```

Use a long random value for `CLIENT_SOURCE_SECRET`, `CLIENT_CONNECTOR_STATE_SECRET`, `TONG_AUTH_SECRET`, and `CRON_SECRET`. Never expose the Supabase service role key to browser code.

The client OS also accepts common deployment aliases when a client project is provisioned from BrainHQ:

- Supabase service role: `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_KEY`, or `SUPABASE_SERVICE_ROLE`
- Google: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
- Microsoft: `AZURE_CLIENT_ID` / `AZURE_CLIENT_SECRET` or `MS_CLIENT_ID` / `MS_CLIENT_SECRET`
- Slack: `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET`
- Monday.com: `MONDAY_CLIENT_ID` / `MONDAY_CLIENT_SECRET`

Use the same long random value for Tong's `CLIENT_ADMIN_API_TOKEN` and BrainHQ's `CLIENT_OS_ADMIN_TOKEN` if BrainHQ should show live connected-source status for Tong. BrainHQ calls `https://tong.brainhq.zip/api/client/admin/sources` with that bearer token and receives sanitized connection status only; OAuth access and refresh tokens are never returned.

## Supabase Setup

Run [supabase/client-os-schema.sql](/Users/krishna/Documents/Brains 2/supabase/client-os-schema.sql) in the Supabase SQL editor for the client OS database.

For new Supabase projects, also confirm that the `public` schema is enabled for the Data API because this app reads and writes the tables through Supabase REST from server routes. Keep browser access locked down; only the server-side service-role key should be configured in Vercel.

The schema stores:

- `client_os_settings`: assistant name, daily sync, and per-client learning controls (`self_learning_enabled` and `forced_learning_enabled`).
- `client_source_connections`: provider account, encrypted OAuth tokens, sync status, and selected source IDs.

## Learning add-ons

- **Self Learning** is opt-in and saves only clear preference or work-context statements from conversation.
- **Forced Learning** saves an explicit `Remember that …` instruction (or a direct memory entered in Second Brain settings) into `client_assistant_memories` at the highest priority. Those memories are included in the durable context used for future answers.
- Neither mode accepts passwords, API keys, payment details, or other secrets as long-term memory.

## Redirect URLs

### Authorized JavaScript Origins

For Google Cloud, Microsoft Entra, Slack, and any provider that asks for web origins, add these production origins:

```text
https://brainhq.zip
```

Client subdomains do not need to be added as Google redirect origins. The client OS starts OAuth from `client.brainhq.zip`, but all provider callbacks return to BrainHQ first and are relayed back to the correct client from signed state.

For temporary testing on the current Vercel preview shown in the browser, add this only while testing that preview:

```text
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app
```

Every future client deployment still gets its own app origin, but do not add each one to Google unless you bypass the central BrainHQ relay:

```text
https://CLIENT-SLUG.brainhq.zip
```

### Client OS Redirect URLs

Add these redirect URLs once. They work for Tong and every future `CLIENT-SLUG.brainhq.zip` client because BrainHQ relays the callback to the right client app:

```text
https://brainhq.zip/api/client/connectors/gmail/callback
https://brainhq.zip/api/client/connectors/google-drive/callback
https://brainhq.zip/api/client/connectors/outlook/callback
https://brainhq.zip/api/client/connectors/onedrive/callback
https://brainhq.zip/api/client/connectors/teams/callback
https://brainhq.zip/api/client/connectors/slack/callback
https://brainhq.zip/api/client/connectors/monday/callback
```

For the current Vercel preview, add these only if you are testing OAuth on that exact preview URL:

```text
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/gmail/callback
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/google-drive/callback
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/outlook/callback
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/onedrive/callback
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/teams/callback
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/slack/callback
https://brains-git-codex-second-brain-5a9bb3-misty-interactive-studios.vercel.app/api/client/connectors/monday/callback
```

Every future client keeps the same local callback route for BrainHQ's relay. These URLs should not be added to Google Cloud; they are internal relay targets:

```text
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/gmail/callback
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/google-drive/callback
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/outlook/callback
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/onedrive/callback
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/teams/callback
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/slack/callback
https://CLIENT-SLUG.brainhq.zip/api/client/connectors/monday/callback
```

### BrainHQ Admin Redirects

BrainHQ lives at `https://brainhq.zip/` and is the separate owner/admin product for client management, billing, provisioning, and Vercel deployment orchestration. Do not expose BrainHQ routes inside a client OS domain.

Only add BrainHQ redirects after the BrainHQ app implements matching callback routes. The recommended admin callback shape is:

```text
https://brainhq.zip/api/admin/oauth/google/callback
https://brainhq.zip/api/admin/oauth/microsoft/callback
https://brainhq.zip/api/admin/oauth/slack/callback
https://brainhq.zip/api/admin/oauth/monday/callback
https://brainhq.zip/api/admin/oauth/vercel/callback
```

BrainHQ should use the Vercel API to create each client's private deployment, set that deployment's env vars, assign a project URL/custom domain, and then store the resulting client URL in the admin database.

## Google: Gmail and Drive

Official docs:

- Google OAuth web server flow: https://developers.google.com/identity/protocols/oauth2/web-server
- Google Drive `files.list`: https://developers.google.com/drive/api/reference/rest/v3/files/list
- Gmail API scopes: https://developers.google.com/gmail/api/auth/scopes

Google Cloud Console setup:

1. Create a project.
2. Enable Gmail API and Google Drive API.
3. Configure OAuth consent screen.
4. Create OAuth Client ID > Web application.
5. Add the Gmail and Drive callback URLs above.
6. Put the client ID and secret into Vercel as `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`.

Scopes used by this app:

```text
openid
email
profile
https://www.googleapis.com/auth/gmail.readonly
https://www.googleapis.com/auth/drive.readonly
```

What sync imports:

- Gmail: recent messages, label-selected messages, headers, plain text body, thread ID.
- Google Drive: recent readable files, selected folders, Google Docs export to text, text/json files.

## Microsoft: Outlook, OneDrive, Teams

Official docs:

- Microsoft identity authorization code flow: https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow
- Microsoft Graph permissions reference: https://learn.microsoft.com/en-us/graph/permissions-reference
- Drive children: https://learn.microsoft.com/en-us/graph/api/driveitem-list-children
- Mail folders: https://learn.microsoft.com/en-us/graph/api/user-list-mailfolders
- Teams joined teams: https://learn.microsoft.com/en-us/graph/api/user-list-joinedteams
- Channel messages: https://learn.microsoft.com/en-us/graph/api/channel-list-messages

Microsoft Entra setup:

1. Create an App Registration.
2. Add platform > Web.
3. Add the Outlook, OneDrive, and Teams callback URLs above.
4. Add delegated Microsoft Graph permissions.
5. Grant admin consent where required, especially Teams channel message permissions.
6. Put the application client ID and client secret into Vercel as `MICROSOFT_OAUTH_CLIENT_ID` and `MICROSOFT_OAUTH_CLIENT_SECRET`.

Scopes used by this app:

```text
offline_access
openid
email
profile
Mail.Read
Calendars.Read
Files.Read.All
Sites.Read.All
ChannelMessage.Read.All
Chat.Read
```

What sync imports:

- Outlook: recent messages, selected mail folders, sender/recipient/body preview/full HTML stripped to text.
- OneDrive: recent files, selected root folders, text/json file content where readable.
- Teams: joined teams, selected teams, channel messages when tenant permissions allow it.

## Slack

Official docs:

- Slack OAuth v2: https://docs.slack.dev/authentication/installing-with-oauth/
- Slack scopes: https://api.slack.com/scopes
- `conversations.list`: https://api.slack.com/methods/conversations.list
- `conversations.history`: https://api.slack.com/methods/conversations.history

Slack app setup:

1. Create a Slack app.
2. OAuth & Permissions > add the Slack callback URL.
3. Add bot token scopes.
4. Install to the workspace once.
5. Put the client ID and secret into Vercel as `SLACK_OAUTH_CLIENT_ID` and `SLACK_OAUTH_CLIENT_SECRET`.

Scopes used by this app:

```text
channels:history
groups:history
im:history
mpim:history
files:read
users:read
```

What sync imports:

- Public channels, private channels, group DMs, DMs where the installed Slack app has access.
- Recent message history for selected channels or all readable conversations.

## Monday.com

Official docs:

- Monday OAuth: https://developer.monday.com/apps/docs/oauth
- Monday API authentication: https://developer.monday.com/api-reference/docs/authentication

Monday developer setup:

1. Create an app in the Monday developer center.
2. Add the Monday callback URL.
3. Add OAuth scopes.
4. Put client ID and secret into Vercel as `MONDAY_OAUTH_CLIENT_ID` and `MONDAY_OAUTH_CLIENT_SECRET`.

Scopes used by this app:

```text
boards:read
updates:read
users:read
```

What sync imports:

- Boards, board descriptions, recent items, selected boards.

## Recommended Next Connectors

These are common sources for future client OS installations:

- Google Calendar: events and meetings.
- Notion: pages and databases. Docs: https://developers.notion.com/docs/authorization
- Dropbox: folders and files. Docs: https://developers.dropbox.com/oauth-guide
- Box: folders and files. Docs: https://developer.box.com/guides/authentication/oauth2/
- Jira: issues, comments, and project status.
- Linear: issues, projects, cycles.
- GitHub: repos, issues, PRs, discussions.
- Zoom/Meet transcripts: meeting context and decisions.
- HubSpot/Salesforce: CRM accounts, deals, notes.

## Daily Assistant Behavior

Tony G should feel like a daily operating assistant, not a static search box.

Current production hooks:

- `GET /api/client/source-sync`: Vercel Cron refreshes connected sources daily.
- `GET /api/client/daily-brief`: Vercel Cron can generate a source-grounded morning brief after sync.
- `POST /api/client/daily-brief`: Tong can manually generate the same brief while logged in.

Daily brief content:

- Current priorities.
- People or organizations to follow up with.
- Open risks.
- Recent decisions.
- Suggested next actions.

Future outbound channels, such as email summaries, push notifications, SMS, or Slack DM delivery, need a delivery provider and user notification preferences before they should be enabled.

## Verification Checklist

1. Run the Supabase schema.
2. Add provider OAuth credentials and secrets to Vercel.
3. Redeploy.
4. Log in with Tong's passphrase.
5. Settings > connect a provider.
6. Choose all sources or selected resources.
7. Click Sync.
8. Confirm the sync result says memories were sent for indexing.
9. Ask Tony G a question that should only be answerable from the newly connected source.
10. Confirm retrieved sources appear in the chat and graph highlights.

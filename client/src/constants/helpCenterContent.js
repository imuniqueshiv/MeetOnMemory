// Help Center FAQ and troubleshooting content (#2241).
// Keep answers aligned with the codebase; see CONTRIBUTING.md Docs vs Routes Checklist.
import { AlertTriangle, Settings, Activity } from "lucide-react";

export const faqs = [
  {
    category: "getting-started",
    q: "How do I create or join an organization?",
    a: "After signing up, open the Organization Hub and choose 'Create Organization' to create a new workspace (you become its Admin), or 'Browse Organizations' to find public workspaces. You can join a public organization directly when its join policy is Open; organizations that require approval accept a membership request, and invite-only organizations require an invitation.",
    links: [
      { to: "/organizations", label: "Organization Hub" },
      { to: "/browse-organizations", label: "Browse Organizations" },
    ],
  },
  {
    category: "getting-started",
    q: "Is there a guest role on MeetOnMemory?",
    a: "Yes. Guest is the lowest role in MeetOnMemory's RBAC hierarchy. Guests have limited, mostly read-only access: they can view public organization profiles and browse the directory, but they cannot create meetings or run AI Search. New accounts have no organization role until they create or join an organization.",
    links: [{ to: "/browse-organizations", label: "Browse Organizations" }],
  },
  {
    category: "account",
    q: "How can I change my password or secure my account?",
    a: "MeetOnMemory uses Clerk for authentication, so passwords are not stored or changed inside the app. Open Settings, scroll to Security, and click 'Manage account security'. This opens the Clerk account portal where you can change your password, update your email, enable two-factor authentication, and review active sessions. If you are signed out and forgot your password, use the 'Forgot password?' link on the Clerk sign-in page.",
    links: [
      { to: "/settings", label: "Open Settings" },
      { to: "/login", label: "Sign In" },
    ],
  },
  {
    category: "account",
    q: "How do roles and permissions work?",
    a: "MeetOnMemory uses server-side Role-Based Access Control (RBAC). Roles from highest to lowest are Owner, Admin, Moderator, Member, Viewer, and Guest. Owners have full control including deleting the organization; Admins can edit organization settings, manage integrations, and invite, remove, or change roles for team members. Moderators and Members can create and edit meetings. Viewers are read-only: they can view meetings and run AI Search, but cannot create or edit meetings. Guests cannot create meetings or run AI Search. Meeting creation requires Owner, Admin, Moderator, or Member. Analytics views are limited to Owner, Admin, or Moderator, and audit logs and the admin panel require Owner or Admin.",
    links: [
      { to: "/organization/settings", label: "Organization Settings" },
      { to: "/team-members", label: "Team Members" },
    ],
  },
  {
    category: "meetings",
    q: "What audio/video file formats are supported?",
    a: "The server accepts MP3, WAV, M4A, OGG, WEBM, FLAC, AAC, MP4, MOV, AVI, and MKV recordings when both the file extension and MIME type pass validation. The upload screen recommends WAV, MP3, or M4A. Uploads are sent in 5 MB chunks and can resume after a failed chunk, so keep the browser tab open until processing finishes.",
    links: [{ to: "/upload-meeting", label: "Upload a Meeting" }],
  },
  {
    category: "meetings",
    q: "How long does transcription take?",
    a: "There is no fixed processing time. It depends on the recording length, audio quality, AI provider latency, and current queue load. After upload, a meeting moves from uploaded to processing and then to completed or failed. You can monitor progress on the meeting page; if a meeting stays in processing or shows failed, retry the upload or contact support with the meeting link.",
  },
  {
    category: "ai-search",
    q: "What is Memory Consolidation?",
    a: "Memory Consolidation is a reviewable maintenance pass over an organization's Decision and ActionItem records. It groups duplicate or near-duplicate memories using embedding similarity with a lexical fallback, merges each group into one canonical record, and preserves aliases, relationships, and version history. Duplicates are marked as superseded rather than deleted, and runs start as a dry run until you confirm. Running consolidation requires Owner, Admin, or Moderator permission.",
    links: [
      { to: "/knowledge/consolidate", label: "Open Memory Consolidation" },
      { to: "/knowledge/conflicts", label: "Review Knowledge Conflicts" },
    ],
  },
  {
    category: "ai-search",
    q: "How does AI Semantic Search differ from text search?",
    a: "Traditional search matches exact keywords. Semantic search embeds your query and compares it against meeting embeddings stored in Pinecone, so it can find meetings about the same concept even when the wording differs (for example, 'who agreed to build the API' can match 'developers accepted the backend tasks'). AI Search also offers hybrid and federated modes that combine semantic results with keyword and graph signals. AI Search requires the AI Search permission, which is available to Viewer and above, and results are limited to organizations you belong to.",
    links: [{ to: "/ai-search", label: "Open AI Search" }],
  },
];

// Troubleshooting Guides Data
export const troubleshootingGuides = [
  {
    title: "Meeting Upload Fails mid-way",
    problem:
      "The file upload progress bar stops or shows a network error when uploading meeting recordings.",
    steps: [
      "Confirm the file format: the server accepts MP3, WAV, M4A, OGG, WEBM, FLAC, AAC, MP4, MOV, AVI, and MKV. Renaming an unsupported file does not pass server validation.",
      "Keep the tab open and retry the failed chunk: uploads use resumable 5 MB chunks, so an interrupted upload can continue from chunks already received.",
      "Check your connection: large recordings need a stable connection. If you are on a VPN or proxy, try disabling it temporarily.",
      "Convert large or unusual recordings to a compressed MP3 or MP4 to reduce upload time and avoid browser timeouts.",
      "Try another browser or incognito window if browser extensions are blocking chunk uploads.",
    ],
    icon: AlertTriangle,
    severity: "warning",
  },
  {
    title: "Slack Notification Integration is not posting updates",
    problem:
      "Meeting alerts or action items are not syncing to your configured Slack channels.",
    steps: [
      "Verify the Slack workspace connection: an Owner or Admin should open Organization Settings > Integrations and confirm the Slack workspace is marked as connected.",
      "Check channel permissions: ensure the MeetOnMemory app has been invited to the target channel. In Slack, type /invite @MeetOnMemory (or the bot name shown when the workspace was connected).",
      "Re-authorize Slack: if the token expired or you need to reconnect, click 'Disconnect' and then 'Connect Slack' under Organization Settings > Integrations.",
    ],
    icon: Settings,
    severity: "info",
  },
  {
    title: "AI Search returns no results",
    problem:
      "When querying the knowledge base, you receive a 'No results found' screen.",
    steps: [
      "Check processing status: confirm the meetings you expect to find have finished processing and show a Completed status.",
      "Confirm your organization: AI Search only searches organizations where you have an active membership, and matches are filtered to meetings you can access.",
      "Check your role: Guest users cannot run AI Search. Ask an organization Admin to assign Viewer, Member, or a higher role if needed.",
      "Simplify the query or change search mode: try a broader phrase, clear filters, or switch between semantic, hybrid, and federated search.",
    ],
    icon: Activity,
    severity: "info",
  },
];

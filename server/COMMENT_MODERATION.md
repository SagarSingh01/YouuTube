# Comment features configuration

The server reads these values from its environment. Restart the API after changing them.

- `GOOGLE_TRANSLATE_API_KEY`: a server-only Google Cloud Translation Basic v2 API key. Enable the Cloud Translation API for its Google Cloud project. Translation buttons show a recoverable setup message until this is configured.
- `COMMENT_MODERATOR_EMAILS`: comma- or pipe-separated verified account emails allowed to use `GET /api/comment/moderation/reports` and the `/admin/comments` page.
- `NEXT_PUBLIC_COMMENT_MODERATOR_EMAILS`: the same email list in the client environment to show the review link in the avatar menu. The server allowlist is the access control.
- `COMMENT_BLOCKED_WORDS`: comma- or pipe-separated blocked words in any language or writing system. Matching is Unicode-aware and ignores case/diacritics.
- `COMMENT_BLOCKED_DOMAINS`: comma- or pipe-separated hostnames to reject in comment links.
- `COMMENT_BLOCKED_SHORTENERS`: extra link-shortener hostnames to reject.
- `COMMENT_EDIT_WINDOW_MINUTES`: edit/delete window in minutes; defaults to 15.

Comments are limited to 2,000 characters. The API rate-limits each signed-in account to 12 attempts per ten-minute window and requires a one-use arithmetic challenge after the fourth attempt. Duplicate comments, abusive language, suspicious links, symbol floods, repeated characters, and mention spam are blocked before publishing. Reports are unique per account/comment and remain in the review queue until a moderator resolves them.

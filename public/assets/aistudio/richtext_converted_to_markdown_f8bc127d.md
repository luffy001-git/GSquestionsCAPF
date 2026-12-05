Audit my application for exposed API keys, secrets, and client-side security flaws, then refactor it so secrets are properly protected.

Context & requirements:

1\. Assume the current API key was publicly exposed—do not reuse it anywhere. Treat all API keys, tokens, database credentials, and private keys as compromised until rotated.

2\. Identify every place in the codebase (frontend, backend, mobile, config files, scripts, tests, git history references) where secrets or sensitive endpoints are hardcoded, bundled into client code, or committed to version control.

3\. Move secret-requiring requests to a backend proxy or serverless route so secret keys stay strictly on the server and never reach browser/client bundles (e.g., avoid exposing secrets via public client env vars like VITE\_\*, NEXT\_PUBLIC\_\*, or REACT\_APP\_\* unless the key is intentionally public and domain/referrer-restricted).

4\. Set up environment variable loading (.env locally, ignored via .gitignore) and provide a safe .env.example template with placeholder values only.

5\. Add practical hardening for a public-facing app:

\- Input validation and strict allowlists on server routes

\- Rate limiting and basic abuse/bot protection

\- CORS configuration restricted to trusted origins

\- Safe error handling that never leaks stack traces, internal paths, or secrets

\- Guidance on provider-side key restrictions (HTTP referrers, IP allowlists, spending caps/quotas) and checking if the key exists in git history.

Before editing files, list every security issue you find in my codebase and explain the exact fix for each. Then apply the changes cleanly and show me the exact steps to rotate the key and verify nothing secret is shipped to the client.
@AGENTS.md

# Steps the user must do themselves

When a task needs the user to act (set an env var in Hostinger, flush the CDN, save a Cloudflare setting, add a key, approve something in a dashboard), keep their work to a minimum:

- Open the exact page for them first: run `start "" "<url>"` so it opens in their default browser, on the deepest page that applies, not a dashboard home page.
- Name the exact field, value and button, in order. Give only the variable name for secrets; never print or ask for the value in chat.
- Do every part you can yourself before handing over, and verify the result yourself afterwards when you can (curl the live site, check headers).

Useful pages:

- Hostinger hPanel (env vars, redeploy, CDN flush for ayahtv.com): https://hpanel.hostinger.com/websites
- Cloudflare R2 (bucket CORS, keys): https://dash.cloudflare.com/?to=/:account/r2/overview
- OpenRouter keys: https://openrouter.ai/settings/keys
- AssemblyAI dashboard: https://www.assemblyai.com/app

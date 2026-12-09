@AGENTS.md

# Steps the user must do themselves

When a task needs the user to act (set an env var in Hostinger, flush the CDN, save a Cloudflare setting, add a key, approve something in a dashboard), keep their work to a minimum:

- Open the exact page for them first: run `start "" "<url>"` so it opens in their default browser, on the deepest page that applies, not a dashboard home page.
- Name the exact field, value and button, in order. Give only the variable name for secrets; never print or ask for the value in chat.
- Do every part you can yourself before handing over, and verify the result yourself afterwards when you can (curl the live site, check headers).

Useful pages (open the deepest one that applies):

Hostinger hPanel lists ayahtv.com under its original domain, quran.haseebadnan.com:

- Environment variables: https://hpanel.hostinger.com/websites/quran.haseebadnan.com/environment-variables
- Deployments (redeploy, build logs): https://hpanel.hostinger.com/websites/quran.haseebadnan.com/node/deployments
- Deployment settings: https://hpanel.hostinger.com/websites/quran.haseebadnan.com/node/deployments/settings
- CDN (flush cache): https://hpanel.hostinger.com/websites/quran.haseebadnan.com/performance/cdn
- Databases: https://hpanel.hostinger.com/websites/quran.haseebadnan.com/databases
- Domains: https://hpanel.hostinger.com/websites/quran.haseebadnan.com/domains

Other services:

- Cloudflare R2 (bucket CORS, keys): https://dash.cloudflare.com/?to=/:account/r2/overview
- OpenRouter keys: https://openrouter.ai/settings/keys
- AssemblyAI dashboard: https://www.assemblyai.com/app

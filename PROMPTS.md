# Swift Courier Network: launch prompts

Brand facts live in `src/config/brand.ts` and `CLAUDE.md` §2. Deploy steps live in `docs/DEPLOYMENT.md`.
This is a new site: new GitHub repo, new Hostinger app, new empty database, new admin credentials.

## 1. New admin password and session secret
```
Set a new admin password and session secret for Swift Courier Network. Configuration only; don't edit auth logic, and never ask me for the password. Give me the commands to run myself (bcrypt hash and random secret), tell me what to put in .env and in Hostinger, then have me confirm the new password works at http://localhost:3000/admin/.
```

## 2. New repo and Hostinger deploy
```
Prepare the deploy of swiftcouriernetwork.com per docs/DEPLOYMENT.md. Don't deploy anything yourself; give me exact steps. Ask me for the new, empty GitHub repo URL (don't guess it) and confirm `git remote -v` shows only that repo before anything is pushed. Then walk me through the Hostinger app, environment variables, domain, SSL, the smoke test and the info@ mailbox.
```

## 3. Owner contact details
```
Here are Swift Courier Network's contact details: [phone / WhatsApp / HQ address / social links / Smartsupp key].
Add them to src/config/brand.ts (and the JSON-LD in index.html), confirm the hidden UI now shows them, update the tracker, build and commit.
```

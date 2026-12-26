# Quran ID pre-live pilot

This standalone Node 24 server runs on a trusted single-user workstation. It is outside all mobile builds. Do not expose it to a network or use production keys. It requests a single read with explicit consent and revokes the access token before displaying a one-use preview. It does not request offline access, save sessions to disk or write to the User APIs.

## Run locally

1. In this directory run `npm ci --ignore-scripts` and `npm test`. The tests use a simulated identity provider and synthetic data.
2. Run one pilot at a time. Both apps use the existing pre-live callback `http://localhost:3000/callback`. Keep all existing registrations intact. If loopback is unavailable, migrate the pilot to a secured HTTPS test host before proceeding.
3. On a trusted Mac run `bash start-local.sh` for hidden prompts. Alternatively, inject `POCKET_PRELIVE_ID` and `POCKET_PRELIVE_SECRET` through the local secret manager, set `POCKET_PILOT=prelive` and run `npm start`. Never paste values into source, terminal commands, logs or chat.
4. Open `http://localhost:3000/` in a private browser on the same machine with a test account. Check consent refusal, empty results and known test data. Confirm revoked access and close the private window. Stop the process before testing the other app. Leave the existing console callback unchanged.

## Preview behavior

Only the selected references are displayed. The pilot checks chapter boundaries against the 6,236-verse index. Unknown verse groups are ignored. The preview is single-use, expires before retrieval after 30 seconds, and may remain visible in an open browser. Run in a private window on a trusted device, clear practice text and close that window after testing.

Pocket Quran loads the matching Arabic text from the adjacent repository dist/arabic.json. If unavailable it shows references only. It does not write local bookmarks or the reading pin.

## Before any mobile release

Verify the pre-live round trip and the actual schema with a seeded test account. This preview uses QCFV2 (mushafId 1), up to 20 records and no pagination. Validate verse mappings and supported scripts before adding reader navigation. Keep local data separate. For mobile, use an authenticated HTTPS backend, secure cookies or one-time app handoff, system browser and verified app links. Exclude sign-in routes from caches and logs. Update privacy notices, revocation and deletion handling and store disclosures. Test guest mode, cancellation, account changes and offline upgrades before enabling the feature.

# Pocket Quran 2.0.0 release candidate verification

8 December 2026 · iOS 32 · Android 220003 · [Web candidate](https://github.com/drusmanbuttar/ProjectQuran/tree/eca1c3dca5cd06beb1e3148efcbd5cd6afa5744c/dist)

The two signed review packages were built from eca1c3d. Subsequent verification changes do not change the native or reader payloads. Production source remains at 9d849ec. The public release decision is on hold.

## Superseded candidates

Builds 32 and 220003 still contained a tip interface. The updated source removes it and the iOS purchase plugin. The privacy page header changed and its policy body is identical. Rebuild and repeat device checks before release. Pocket Quran will remain free and noncommercial.

## Evidence

| Check | Result |
| --- | --- |
| [Production Quran Foundation](https://github.com/drusmanbuttar/ProjectQuran/actions/runs/48060718607) | OAuth with the project credentials, 114 chapters, 146 translation resources, 24 Tafsir resources, bootstrap, complete core snapshot, exact match for all 6,236 QPC Hafs strings and font, unchanged incremental boundary. The first comparison made a second OAuth request which failed. The passing run reused one session. |
| [iOS archive and simulator](https://github.com/drusmanbuttar/ProjectQuran/actions/runs/48059291707) | Signature, entitlement, app identifier and installed name passed. SDK 27.1. The simulator opened 2:38 from a cold start and 114:6 in the foreground. |
| [HTTPS scene delivery](https://github.com/drusmanbuttar/ProjectQuran/actions/runs/48059291884) | The native scene received both browsing activities. Each Ayah was visible and unobstructed over three samples. |
| [Android bundle](https://github.com/drusmanbuttar/ProjectQuran/actions/runs/48059291853) | Release signing, identity and packaged assets passed. A Pixel Launcher dialog interrupted the initial emulator test. |
| [Android rerun](https://github.com/drusmanbuttar/ProjectQuran/actions/runs/48060718548) | Both jobs passed. API 35 preview with data and Wi-Fi disabled handled the custom link to 2:38 and the package-targeted HTTPS intent to 114:6. Production app selection needs a Play-signed installation. |
| Public associations | Google Digital Asset Links confirmed the Play certificate. Apple returned the expected JSON on its CDN. The Apple origin content type is application/octet-stream. The only site change in this round was the [Android file](https://github.com/drusmanbuttar/usmanbuttar.com/commit/74a121f82d110a9bc656ee145014b3ba42bcaabd). |
| Web and accessibility | In Chromium, offline reload, saved progress and 320, 390, 768 and 1,280 pixel layouts passed. Automated axe-core 4.10.3 WCAG 2/2.1 A/AA scans found no violations on reader, settings, comparison, word study, dictionary or Tafsir. Manual review remains open. |
| Recitation | Chromium played actual recordings through curl. A natural end advanced 1:1 to 1:2 on the same media element. Audio at 2:38 and 114:6 started successfully. |
| Data | Original Arabic, English, Urdu and privacy files match main byte for byte. Both scripts were reconstructed from independent sources. Pickthall, Rowwad, Junagarhi, Luqman and Al-Muyassar each matched 6,236 entries. Al-Jalalayn matched all 6,224 available entries after removing markup and normalizing whitespace. |
| Study | 77,429 words, 857 grammar labels, 1,642 roots, 6,264 form senses, seven contextual-only entries, 284 connected study references, 12,472 link round trips. |

## Reproduce

Run from the repository root with Node 22, Python 3.12, curl, Chromium, Python Playwright and axe-core. Provide the executable and JavaScript paths in CHROME_PATH and AXE_PATH. Keep credentials in server-side Actions secrets. The production comparison job runs separately from application builds.

```sh
npm ci
npm run check
sha256sum -c scripts/v2-content-checksums.sha256
node scripts/test-foundation.mjs
python3 scripts/check-script-sources.py
python3 scripts/check-translation-sources.py
python3 scripts/check-study-browser.py
python3 scripts/check-audio-browser.py
python3 scripts/check-live-associations.py
```

Original build fingerprints, SHA-256

- iOS 32 — b3740c5dd67f2ace655d447e7a8c4759e7747e19cd23538fff5d4ef371c2130e
- Android 220003 — 3293208c35e47dffb778d6b42373f1138a7dc75196f80dcb51893505446cac12

## Release decision

Verify operating-system handoff on actual devices, upgrade preservation, audio and manual VoiceOver/TalkBack use. Obtain Arabic review for Indo-Pak numbering and shaping. Review Corpus research-use language, the upstream dictionary conditions and historical content permissions in [development notes](v2-development.md). Neither the live comparison nor a matching checksum is a redistribution licence. Keep store submissions and the public reader on hold pending review.

# Pocket Quran v2 development notes

The build-only branch does not update the website or send an app to a store. Do not run the older TestFlight, Play or release-candidate workflows for private validation because they include upload steps.

## Data and attribution

- The original QPC Hafs edition, its font, the original English and Urdu translations and privacy page are pinned. For independent review, the source DigitalKhatt 15-line text excludes headings and joins reading lines. It maps the opening Basmala to 1:1, the first five numbered passages to 1:2–6 and the final two passages to 1:7 for alignment. Check these choices and typography with an Arabic reviewer. [DigitalKhatt source](https://github.com/DigitalKhatt/digitalkhatt-js/tree/be4e771fe0fd664042c11cc48c0b846e0e548a9b) and the matching font have their notices in dist.
- [QuranEnc terms](https://quranenc.com/en/home/api) govern Rowwad v1.0.21, Muhammad Luqman Salafi v1.0.0 and Al-Muyassar v1.0.1. Retain the original texts, publisher details, version numbers and translator notes. Check for corrections before release.
- [Quranpedia](https://quranpedia.net) supplies [al-Jalalayn book 272](https://api.quranpedia.net/dumps/tafsir-book-272.json.gz), dump version 2026-08-10. Display markup was removed. See the [source terms](https://api.quranpedia.net/dumps/LICENSE.md).
- The unmodified [Quranic Arabic Corpus](https://corpus.quran.com/download/) morphology v0.4 is credited to Kais Dukes. [Quranics](https://quranics.net/en/downloads.html) v5 from 25 November 2026 supplies lexical glosses under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Segment glosses were grouped by word. Of 77,429 words, 76,572 have bilingual lexical glosses and 857 have explicit grammatical labels for pronouns or disconnected letters. The root index is a concordance. It does not provide an original scholarly definition of each root.

## Build checks

Use Node 22 or later, npm ci, npm run check, node scripts/test-foundation.mjs and shasum -a 256 -c scripts/v2-content-checksums.sha256. Capacitor sync copies dist to each platform. The Android debug build has its own .preview suffix. Keep credentials in trusted server settings. The full integration audit requires production QF_CLIENT_ID and QF_CLIENT_SECRET and the appropriate Content read and sync grants. Prelive cannot validate all 114 surahs. No server credentials enter dist.

[Content Sync](https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/) is used for the read-only audit. Per-device Foundation cache refresh is outside the current offline edition. Review Foundation terms and the existing QPC source permissions before release.

The Apple file in signing-review is staged for review only. To prepare domain files locally, provide APPLE_APP_ID_PREFIX and PLAY_SIGNING_SHA256 to node scripts/association-audit.mjs with a new output directory. Use the Google Play app-signing public certificate. The debug and upload keys are not substitutes.

The export workflow checks the registered capability before provisioning and verifies the archive and exported signature. Its temporary encryption recipient is specific to this review. Before a later export, confirm the recipient private key remains available to the authorized reviewer or replace the public recipient and keep the new private key off GitHub. No unencrypted IPA is retained by the public build workflow.

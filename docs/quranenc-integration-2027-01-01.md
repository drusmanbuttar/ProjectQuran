# QuranEnc integration candidate (1 January 2027)
## Source and integrity
QuranEnc.com grants free redistribution subject to attribution, exact content, versioning, updating before release, and free accessibility. Written confirmation covers Pocket Quran and Fahm (1 January 2027); keep correspondence privately. No official partnership is claimed.

| Resource | Website edition | Bulk catalogue / candidate |
| --- | --- | --- |
| English Rowwad | 1.0.22 | Official SQLite downloaded; 6,236 verified references, 2,217 records with footnotes. |
| Urdu Muhammad Junagarhi | 1.1.3 | Official SQLite downloaded; 6,236 verified references, 4,813 records with footnotes. Existing bundled text and all nonempty footnotes are identical. |
| Urdu Luqman As-Salafi | 1.0.0 | Website edition confirmed; omitted from API list and bulk download catalogue. Single-surah API response verified, but full versioned collection not verified. |
| Urdu Tafsir As-Sa'di | 1.0.0 | Website edition confirmed; absent from API catalogue/bulk downloads. Await complete versioned source. |
| Arabic Al-Yaseer | 1.0.22 | Same; await complete versioned source. |
| Arabic Tafsir As-Sa'di | 1.0.0 | Same; await complete versioned source. |
| Arabic Al-Muyassar (King Fahd Complex) | 1.0.1 | Same; await complete versioned source and exact credit. |

The source edition pages and API documentation are linked from the provider's public website. The API's translation-list endpoint returned 79 entries, including Rowwad and Junagarhi, but not the other five. Its Urdu-filtered list returned Junagarhi only; Arabic returned zero. Do not infer that the other resources have been withdrawn or that individual verse endpoints cannot work. Request the complete versioned files or documented method that guarantees their edition identity, complete references and verbatim text/footnotes. Do not scrape or reconstruct from unofficial sources. No API keys, no ads beside source material, no fees.

The Arabic QPC corpus and paired font, Pickthall, existing Junagarhi JSON, bookmark keys, learning catalog, recitation routes, payment/privacy assets, Android and iOS source, default language and settings are retained. New UI offers Rowwad, Pickthall or both, plus inline Junagarhi and Rowwad source credits and expandable footnotes. The only source format conversion is representation of the exact text/footnotes into JSON; escaped line separators are formatted as line breaks visually, not modified in stored data. Search includes the new translation and opens the corresponding edition. The local offline service worker atomically caches the new bundle, with fallback to the original reader if the optional file is unavailable. Data/source checks are pinned in sources.json; no source-provided checksums exist, so these are our own retrieved file digests.

## Test and release gate
- `npm run check`: corpus and font hashes, existing routes/reading position/store bookmarks, complete verse references, both languages and edition comparison, new sources, original footnotes, optional edition rejection, asset verification.
- `python3 scripts/import-quranenc.py /path/to/english_rwwad.sqlite /path/to/urdu_junagarhi.sqlite`: run with the exact downloaded versioned files. The script checks SQLite integrity, pinned source digests and all references, compares old Urdu to the original and round-trips Rowwad JSON.
- `python3 scripts/check-browser.py`: extended actual browser checks including 320–1280px layouts and offline reload. **This gate is still pending** because Chromium is not installed on the current execution environment and its download was unavailable. The existing mobile and store builds were not run. Before any merge/release, run real iPhone and Android offline tests, service-worker upgrade/unavailable bundle regression, captions/RTL zoom, screen reader, audio and bookmark preservation, verify latest source versions with official current catalogue, reconcile current App Store release branch/version, and confirm user approval.
- No new release or workflow dispatch in this candidate. The existing production release stays unchanged.

Provider docs: https://quranenc.com/en/home/api ; https://dev.islamiccontent.org/ ; https://hadeethenc.com/en/home#downloads .

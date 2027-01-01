"""Import the two versioned QuranEnc SQLite editions downloaded from the official catalogue.

No network or normalization. Original translation and footnote strings are preserved.
The Junagarhi bundle already exists; verify all its text and nonempty footnotes rather
than duplicate it. Absent/empty footnotes are equivalent for display only.
Usage: python3 scripts/import-quranenc.py /path/to/english_rwwad.sqlite /path/to/urdu_junagarhi.sqlite
"""
import hashlib, json, sqlite3, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
EXPECTED = {
    "english_rwwad": {
        "title": "English Translation - Rowwad Translation Center",
        "language": "en", "direction": "ltr", "version": "1.0.22",
        "publisher": "Rowwad Translation Center",
        "source": "QuranEnc.com",
        "url": "https://quranenc.com/en/browse/english_rwwad",
        "download_url": "https://quranenc.com/downloads/sqlite/english_rwwad.sqlite",
        "retrieved_utc": "2027-01-01",
        "source_sha256": "40cbefe5caf3fc83724049710d0cbbb23f71fc88298fe557f62779594a84c4bc"
    },
    "urdu_junagarhi": {
        "title": "Urdu Translation - Muhammad Junagarhi",
        "language": "ur", "direction": "rtl", "version": "1.1.3",
        "publisher": "Muhammad Ibrahim Junagarhi; developed under the supervision of Rowwad Translation Center",
        "source": "QuranEnc.com",
        "url": "https://quranenc.com/en/browse/urdu_junagarhi",
        "download_url": "https://quranenc.com/downloads/sqlite/urdu_junagarhi.sqlite",
        "retrieved_utc": "2027-01-01",
        "source_sha256": "20ccc96bd25e481ca248e8a02d354a316bda2b6fc325fd2aeb5cdd26f7fb11bb"
    }
}
sha = lambda data: hashlib.sha256(data).hexdigest()
ar = json.loads((DIST / "arabic.json").read_text(encoding="utf-8"))
refs = [(s, v) for s in range(1, 115) for v in range(1, len(ar[str(s)])+1)]
assert len(refs) == 6236

def read_edition(key, file):
    assert sha(file.read_bytes()) == EXPECTED[key]["source_sha256"], f"{key}: unexpected source bytes; reverify version and digest"
    with sqlite3.connect(file.resolve().as_uri()+"?mode=ro", uri=True) as conn:
        assert conn.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
        rows = conn.execute("SELECT id,sura,aya,translation,footnotes FROM translations ORDER BY sura,aya").fetchall()
    assert [(s,v) for _,s,v,_,_ in rows] == refs, f"{key}: mismatched reference sequence"
    assert len({rid for rid,*_ in rows}) == 6236
    grouped = {str(s): [] for s in range(1,115)}
    for rid,s,v,text,notes in rows:
        assert isinstance(text,str) and text.strip(), (key,s,v)
        assert notes is None or isinstance(notes,str), (key,s,v)
        grouped[str(s)].append({"chapter":s, "verse":v, "id":rid, "text":text, "footnotes":notes})
    return grouped

def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    rowwad, junagarhi = [read_edition(key,Path(path)) for key,path in zip(EXPECTED,sys.argv[1:])]
    original_urdu=json.loads((DIST/"urdu.json").read_text(encoding="utf-8"))
    for s,v in refs:
        old,new=original_urdu[str(s)][v-1],junagarhi[str(s)][v-1]
        assert old["text"]==new["text"], ("Junagarhi text mismatch",s,v)
        assert (old.get("footnotes") or "")== (new["footnotes"] or ""), ("Junagarhi footnote mismatch",s,v)
    out=DIST/"quranenc"/"english_rwwad.json"
    out.write_text(json.dumps({"edition":EXPECTED["english_rwwad"],"verses":rowwad},ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    # JSON decoding must reproduce all published strings, including newlines and spacing.
    assert json.loads(out.read_text(encoding="utf-8"))["verses"]==rowwad
    print("VERIFIED: Rowwad and Junagarhi, 6,236 references each, source SQLite integrity, exact text/footnotes.")
    print("Rowwad JSON SHA-256",sha(out.read_bytes()))
    print("Junagarhi: existing text and all nonempty footnotes identical to official current edition; no replacement needed.")
if __name__ == "__main__":
    main()

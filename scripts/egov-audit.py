"""Fetch e-Gov law XML, compare snapshots; never change exam answers."""
import hashlib
import json
import pathlib
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

LAWS = {
    "325AC0000000131": "電波法",
    "413CO0000000245": "電波法施行令",
    "325M50080000014": "電波法施行規則",
    "325M50080000018": "無線設備規則",
    "325M50080000017": "無線局運用規則",
    "402M50001000018": "無線従事者規則",
}
ROOT = pathlib.Path("audit/egov")
ROOT.mkdir(parents=True, exist_ok=True)
results = []
for law_id, name in LAWS.items():
    url = f"https://laws.e-gov.go.jp/api/1/lawdata/{law_id}"
    entry = {"law_id": law_id, "name": name, "source": url,
             "checked_at": datetime.now(timezone.utc).isoformat(),
             "verification_status": "pending_human_review"}
    try:
        with urllib.request.urlopen(url, timeout=45) as response:
            raw = response.read()
        root = ET.fromstring(raw)
        law = root.find(".//Law")
        if law is None or root.findtext(".//Result/Code") not in (None, "0"):
            raise ValueError("No valid Law element")
        articles = {}
        for a in law.iter("Article"):
            key = a.get("Num")
            if key and key not in articles:
                articles[key] = "".join(a.itertext()).strip()
        if not articles:
            raise ValueError("No articles")
        path = ROOT / f"{law_id}.json"
        old = json.loads(path.read_text()) if path.exists() else None
        changed = None if old is None else sorted(k for k in set(old["articles"]) | set(articles) if old["articles"].get(k) != articles.get(k))
        entry.update({"status": "fetched", "article_count": len(articles),
                      "sha256": hashlib.sha256(raw).hexdigest(),
                      "changed_articles": changed,
                      "effective_date": None,
                      "note": "API response only; effective revision and exam answers require manual verification."})
        path.write_text(json.dumps({"metadata": entry, "articles": articles}, ensure_ascii=False, indent=2))
    except Exception as exc:
        entry.update({"status": "error", "error": str(exc)})
    results.append(entry)
(ROOT / "report.json").write_text(json.dumps(results, ensure_ascii=False, indent=2))
print(json.dumps(results, ensure_ascii=False, indent=2))
if any(r["status"] == "error" for r in results):
    raise SystemExit(1)

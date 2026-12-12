# آپلود فایل‌به‌فایل dist به برنچ gh-pages از طریق Git Data API
# برای شبکه‌های ناپایدار: هر فایل یک درخواست جدا با چند بار تلاش مجدد
import base64, json, subprocess, sys, time, urllib.request, urllib.error
from pathlib import Path

REPO = "AmirW0lf/chare-studio"
BRANCH = "gh-pages"
ROOT = Path(__file__).resolve().parent.parent / "dist"
TOKEN = subprocess.run(["C:/Program Files/GitHub CLI/gh.exe", "auth", "token"],
                       capture_output=True, text=True, check=True).stdout.strip()
API = "https://api.github.com"

def req(method, url, payload=None, tries=4):
    data = json.dumps(payload).encode() if payload is not None else None
    for attempt in range(tries):
        r = urllib.request.Request(API + url, data=data, method=method,
            headers={"Authorization": "Bearer " + TOKEN,
                     "Accept": "application/vnd.github+json",
                     "User-Agent": "chare-deploy"})
        try:
            with urllib.request.urlopen(r, timeout=120) as resp:
                return json.loads(resp.read())
        except Exception as e:
            print(f"  retry {attempt+1} ({e})", flush=True)
            time.sleep(3 * (attempt + 1))
    raise SystemExit(f"FAILED {method} {url}")

ref = req("GET", f"/repos/{REPO}/git/ref/heads/{BRANCH}")
head_sha = ref["object"]["sha"]
head = req("GET", f"/repos/{REPO}/git/commits/{head_sha}")
base_tree = head["tree"]["sha"]
print("base:", head_sha[:8], flush=True)

files = sorted(p for p in ROOT.rglob("*") if p.is_file())
entries = []
for i, path in enumerate(files, 1):
    rel = path.relative_to(ROOT).as_posix()
    raw = path.read_bytes()
    for attempt in range(4):
        try:
            blob = req("POST", f"/repos/{REPO}/git/blobs",
                       {"content": base64.b64encode(raw).decode(), "encoding": "base64"}, tries=1)
            break
        except SystemExit:
            print(f"  blob retry {attempt+1}: {rel}", flush=True)
            time.sleep(3 * (attempt + 1))
    else:
        raise SystemExit("FAILED blob " + rel)
    entries.append({"path": rel, "mode": "100644", "type": "blob", "sha": blob["sha"]})
    print(f"[{i}/{len(files)}] {rel} ({len(raw)//1024} KB)", flush=True)

tree = req("POST", f"/repos/{REPO}/git/trees", {"base_tree": base_tree, "tree": entries})
commit = req("POST", f"/repos/{REPO}/git/commits",
             {"message": "site update", "tree": tree["sha"], "parents": [head_sha]})
req("PATCH", f"/repos/{REPO}/git/refs/heads/{BRANCH}", {"sha": commit["sha"], "force": True})
print("DEPLOYED", commit["sha"][:8], flush=True)

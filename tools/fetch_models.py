#!/usr/bin/env python3
# دانلود مدل‌های Poly Haven (glTF 1K) و بسته‌بندی به GLB + ساخت کارت WebP
import io, json, os, struct, sys, time, urllib.request

ROOT = r"C:\Users\Amirwolf\Desktop\charkhone"
OUT = os.path.join(ROOT, "dist", "models")
UA = {"User-Agent": "chare-studio/1.0"}

IDS = [
    "painted_wooden_sofa", "gallinera_chair", "chinese_armchair", "dining_chair_02",
    "modern_arm_chair_01", "ArmChair_01", "painted_wooden_stool",
    "dining_table", "painted_wooden_table", "industrial_coffee_table", "gothic_coffee_table",
    "metal_office_desk", "metal_stool_01", "metal_stool_02",
    "vintage_day_bed", "old_bed_frame", "painted_wooden_nightstand", "vintage_wooden_drawer_01",
    "modern_wooden_cabinet", "worn_metal_rack",
    "modern_ceiling_lamp_01", "vintage_oil_lamp", "desk_lamp_arm_01",
    "potted_plant_01", "antique_ceramic_vase_01", "industrial_storage_cart", "wicker_basket_01",
]

def get(url, binary=True, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
            return data if binary else data.decode("utf-8")
        except Exception as e:
            if i == retries - 1: raise
            time.sleep(2 * (i + 1))

def pad4(b, pad=b"\x00"):
    return b + pad * ((4 - len(b) % 4) % 4)

def pack_glb(gltf: dict, files: dict[str, bytes]) -> bytes:
    # buffers: اولین بافر = فایل bin اصلی؛ تصاویر به انتها اضافه می‌شوند
    bin_uri = gltf["buffers"][0]["uri"]
    blob = bytearray(files[bin_uri])
    for img in gltf.get("images", []):
        uri = img.get("uri")
        if uri is None: continue
        data = files[uri]
        off = len(blob)
        blob += pad4(data)
        gltf.setdefault("bufferViews", []).append(
            {"buffer": 0, "byteOffset": off, "byteLength": len(data)})
        img["bufferView"] = len(gltf["bufferViews"]) - 1
        img["mimeType"] = "image/jpeg"
        del img["uri"]
    gltf["buffers"] = [{"byteLength": len(blob)}]
    js = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    bn = pad4(bytes(blob))
    total = 12 + 8 + len(js) + 8 + len(bn)
    out = io.BytesIO()
    out.write(struct.pack("<III", 0x46546C67, 2, total))
    out.write(struct.pack("<II", len(js), 0x4E4F534A)); out.write(js)
    out.write(struct.pack("<II", len(bn), 0x004E4942)); out.write(bn)
    return out.getvalue()

def main():
    only = sys.argv[1:] or IDS
    report = []
    for mid in only:
        dest = os.path.join(OUT, mid)
        os.makedirs(dest, exist_ok=True)
        glb_path = os.path.join(dest, "model.glb")
        try:
            meta = json.loads(get(f"https://api.polyhaven.com/files/{mid}", binary=False))
            g1 = meta["gltf"]["1k"]["gltf"]
            gltf = json.loads(get(g1["url"], binary=False))
            files = {}
            for rel, info in g1["include"].items():
                files[rel] = get(info["url"])
            glb = pack_glb(gltf, files)
            with open(glb_path, "wb") as f:
                f.write(glb)
            # کارت: رندر رسمی همان مدل
            thumb = get(f"https://cdn.polyhaven.org/asset_img/thumbs/{mid}.png?width=640")
            with open(os.path.join(dest, "preview.png"), "wb") as f:
                f.write(thumb)
            report.append((mid, len(glb), "ok"))
            print(f"[ok] {mid} glb={len(glb)//1024}KB", flush=True)
        except Exception as e:
            report.append((mid, 0, f"FAIL {e}"))
            print(f"[FAIL] {mid}: {e}", flush=True)
    with open(os.path.join(ROOT, ".fetch_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print("DONE", sum(1 for r in report if r[2] == "ok"), "/", len(report))

if __name__ == "__main__":
    main()

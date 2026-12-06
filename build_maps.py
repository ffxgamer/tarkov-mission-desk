"""Build the map artwork and coordinate index for the PvE mission desk."""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CUSTOMS = "56f40101d2720b2a4d8b45d6"
LANDMARKS = {
    "Dorms": "宿舍", "3-Story Dorms": "三层宿舍", "2-Story Dorms": "两层宿舍",
    "Big Red": "红仓", "New Gas Station": "新加油站", "Old Gas Station": "旧加油站",
    "Fortress": "堡垒", "Construction": "工地", "Skeleton": "骨架楼",
    "Health Resort": "疗养院", "Weather Station": "气象站", "Bunker": "地堡",
    "Power Station": "发电站", "Village": "村庄",
}


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def game_projection(metadata):
    angle = math.radians(metadata.get("coordinateRotation", 180) - 180)
    sin, cos = math.sin(angle), math.cos(angle)

    def rotate(x, z):
        return cos * x - sin * z, -sin * x - cos * z

    first, second = metadata["bounds"]
    corners = [rotate(x, z) for x in [first[0], second[0]] for z in [first[1], second[1]]]
    min_x, max_x = min(x for x, _ in corners), max(x for x, _ in corners)
    min_y, max_y = min(y for _, y in corners), max(y for _, y in corners)

    def project(x, z):
        rx, ry = rotate(x, z)
        return [round(100 * (rx-min_x)/(max_x-min_x), 3), round(100 * (ry-min_y)/(max_y-min_y), 3)]

    return project


def main():
    if len(sys.argv) != 5:
        raise SystemExit("Usage: build_maps.py map-layouts.json pve-maps.json pve-tasks.json svg-folder")
    layouts, maps, tasks = read(sys.argv[1]), read(sys.argv[2])["data"]["maps"], read(sys.argv[3])["data"]["tasks"]
    originals = Path(sys.argv[4])
    output = ROOT / "dist" / "maps"
    output.mkdir(exist_ok=True)
    assets, projections, points = {}, {}, {}
    map_names = {mid: m["normalizedName"].replace("ground-zero-21", "ground-zero") for mid, m in maps.items()}

    for layout in layouts:
        name = layout["normalizedName"]
        base = layout["maps"][0]
        url = base.get("svgPath")
        if not url or not base.get("bounds"):
            continue
        source = originals / url.rsplit("/", 1)[-1]
        if not source.is_file():
            continue
        svg = source.read_text(encoding="utf-8-sig")
        view_box = re.search(r'viewBox="([^"]+)"', svg)
        if not view_box:
            continue
        _, _, width, height = map(float, view_box[1].split())
        hidden = [layer["svgLayer"] for layer in base.get("layers", []) if "svgLayer" in layer]
        if hidden:
            css = ",".join("#"+layer for layer in hidden)+"{display:none!important}"
            svg = re.sub(r"(<svg[^>]*>)", lambda m: m[1] + "<style>" + css + "</style>", svg, count=1)
        (output / (name+".svg")).write_text(svg, encoding="utf-8")
        project = game_projection(base)
        projections[name] = project
        labels = []
        for label in base.get("labels", []):
            title = label.get("text","")
            if title not in LANDMARKS and (label.get("size",0)<85 or len(labels)>=18):
                continue
            x,z = label["position"]
            labels.append([*project(x,z),LANDMARKS.get(title,title)])
        assets[name] = {"src":"maps/"+name+".svg","ratio":width/height,"author":base.get("author","Shebuka"),"labels":labels}
    if "factory" in assets:
        assets["night-factory"] = assets["factory"]
        projections["night-factory"] = projections["factory"]

    def add(quest, goal, mid, position):
        name = map_names.get(mid)
        if name not in projections or not position or "x" not in position or "z" not in position:
            return
        px, py = projections[name](position["x"],position["z"])
        if 0 <= px <= 100 and 0 <= py <= 100:
            result = [quest,goal,px,py]
            entries = points.setdefault(name,[])
            if result not in entries:
                entries.append(result)

    for task in tasks.values():
        for goal in task.get("objectives", []):
            for zone in goal.get("zones",[]):
                pos = zone.get("position")
                if not pos and zone.get("outline"):
                    outline = zone["outline"]
                    pos = {axis:sum(v[axis] for v in outline)/len(outline) for axis in ("x","z")}
                add(task["id"],goal["id"],zone.get("map"),pos)
            for location in goal.get("possibleLocations", []):
                for pos in location.get("positions", []):
                    add(task["id"],goal["id"],location.get("map"),pos)

    data = {"assets":assets,"points":points}
    (ROOT / "dist" / "map-data.js").write_text("window.TARKOV_MAPS = "+json.dumps(data,ensure_ascii=False,separators=(",",":"))+";\n", encoding="utf-8")
    print(f"Built {len(assets)} map views with {sum(map(len,points.values()))} objective positions")


if __name__ == "__main__":
    main()

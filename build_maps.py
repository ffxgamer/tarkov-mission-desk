"""Build the map artwork and coordinate index for the PvE mission desk."""
import json
import math
import re
import sys
from xml.etree import ElementTree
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


LANDMARKS.update({
    "Streamer House": "主播房", "Main Bridge": "大桥", "Sniper Hill": "狙击山",
    "Storage": "仓储区", "Trailer Park": "拖车停车场", "Junk Bridge": "废桥",
    "Repair Shop": "修理厂", "Old Construction": "旧工地", "Bus Station": "公交站",
    "Warehouse 17": "17号仓库", "Warehouse 4": "4号仓库", "Warehouse 7": "7号仓库",
    "Dorms": "宿舍区", "New Gas": "新加油站", "Old Gas": "老加油站",
    "Crackhouse": "毒品屋", "Skeleton": "骨架楼", "Military Checkpoint": "军事检查站",
    "Depot": "仓库区", "Health Resort": "疗养院", "West Wing": "西楼", "East Wing": "东楼",
})
LANDMARKS.update({
    "Cardinal Apartments":"红衣主教公寓","Construction":"工地","Lexos":"雷克索斯车行",
    "Cinema":"电影院","Pinewood Hotel":"松林酒店","Concordia":"和谐公寓","Post Office":"邮局",
    "Abandon Factory":"废弃工厂","TerraGroup":"泰拉集团大楼","Skyside":"天际大楼",
    "Empire":"帝国大厦","Nakatani":"中谷大楼","Science Office":"科研办公室",
    "Office Building":"办公楼","Main Office":"主办公室","Breach Room":"可踹门房间",
    "Med Tent":"医疗帐篷","Silos":"筒仓","Heli Crash":"直升机坠毁点","Boilers":"锅炉区",
    "Garage A":"车库甲区","Garage B":"车库乙区","Garage C":"车库丙区","Garage D":"车库丁区",
    "IDEA":"家具大卖场","Goshan":"高尚超市","OLI":"家居建材超市","Scav Camp":"拾荒者营地",
    "Train Yard":"铁路货场","Water Treatment":"水处理厂","Drug Lab":"制药工厂",
    "Plant 1":"一号厂房","Plant 2":"二号厂房","Plant 3":"三号厂房","Lightkeeper Island":"灯塔岛",
    "White Queen":"白后楼","White Pawn":"白兵楼","Black Bishop":"黑象楼",
    "White Bishop":"白象楼","Black Knight":"黑马楼","White Knight":"白马楼",
    "Dome":"圆顶雷达站","Train Station":"火车站","Buried Bunkers":"地下地堡",
    "Sawmill":"伐木场","Scav Town":"拾荒者村庄","Old Sawmill":"旧伐木场",
    "Cultist Village":"邪教徒村庄","USEC Camp":"雇佣兵营地","Military Camp":"军事营地",
    "Sniper Rock":"狙击岩","Convoy":"车队","Cabins":"木屋","Cottages":"别墅区",
    "Resort":"疗养院","Weather Station":"气象站","Radio Tower":"无线电塔","Tank Bridge":"坦克桥",
    "Pier":"码头","Swamp":"沼泽","Crane":"起重机工地","Admin":"行政楼",
})
CUSTOMS_EXITS = {
    "ex_customs_pmc_rail_milbase":"通往储备站的铁路","ex_customs_pmc_crossroads":"十字路口",
    "RUAF Roadblock":"俄军路障","ex_customs_coop_boiler":"地下锅炉房（合作撤离）",
    "ex_customs_pmc_flare":"铁路通道（信号弹）","ex_customs_pmc_zb1013":"地堡 ZB-1013",
    "ex_customs_pmc_zb1011":"地堡 ZB-1011","ex_customs_pmc_trailerpark":"拖车停车场",
    "ex_customs_pmc_auto":"宿舍载具撤离点","ex_customs_pmc_gasstation":"老加油站",
    "ex_customs_secret_voron_boat":"走私者的船","ex_customs_secret_voron_bunker":"走私者地堡（ZB-1012）",
}
CUSTOMS_CONDITIONS = {
    "ex_customs_coop_boiler":"合作撤离，需行动人员与拾荒者同时到场",
    "ex_customs_pmc_flare":"信号弹撤离，在提示区域使用对应信号弹",
    "ex_customs_pmc_auto":"付费载具撤离，车辆须在场",
    "ex_customs_pmc_zb1013":"需供电并打开地堡门",
    "ex_customs_secret_voron_boat":"秘密撤离，需本局满足对应交付条件",
    "ex_customs_secret_voron_bunker":"秘密撤离，需本局满足对应交付条件",
}

def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def game_projection(metadata):
    angle = math.radians(metadata.get("coordinateRotation", 180))
    sin, cos = math.sin(angle), math.cos(angle)

    def rotate(x, z):
        return cos * x - sin * z, -sin * x - cos * z

    first, second = metadata.get("svgBounds") or metadata["bounds"]
    corners = [rotate(x, z) for x in [first[0], second[0]] for z in [first[1], second[1]]]
    min_x, max_x = min(x for x, _ in corners), max(x for x, _ in corners)
    min_y, max_y = min(y for _, y in corners), max(y for _, y in corners)

    def project(x, z):
        rx, ry = rotate(x, z)
        return [round(4 + 92 * (rx-min_x)/(max_x-min_x), 3), round(4 + 92 * (ry-min_y)/(max_y-min_y), 3)]

    return project


def main():
    if len(sys.argv) not in (5, 7):
        raise SystemExit("Usage: build_maps.py map-layouts.json pve-maps.json pve-tasks.json svg-folder [labels-zh.json maps-zh.json]")
    layouts, maps, tasks = read(sys.argv[1]), read(sys.argv[2])["data"]["maps"], read(sys.argv[3])["data"]["tasks"]
    originals = Path(sys.argv[4])
    labels_zh = read(sys.argv[5]) if len(sys.argv) == 7 else {}
    maps_zh = read(sys.argv[6]).get("data", {}) if len(sys.argv) == 7 else {}
    output = ROOT / "dist" / "maps"
    output.mkdir(exist_ok=True)
    assets, projections, points, exits = {}, {}, {}, {}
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
        base_layer = base["svgLayer"]
        hidden = [layer.attrib["id"] for layer in ElementTree.fromstring(svg)
                  if layer.tag.endswith("}g") and layer.get("id")
                  and layer.get("id") != base_layer
                  and layer.get("data-keep-with-group") != base_layer]
        if hidden:
            css = ",".join("#"+layer for layer in hidden)+"{display:none!important}"
            svg = re.sub(r"(<svg[^>]*>)", lambda m: m[1] + "<style>" + css + "</style>", svg, count=1)
        (output / (name+".svg")).write_text(svg, encoding="utf-8")
        project = game_projection(base)
        projections[name] = project
        labels = []
        for label in base.get("labels", []):
            title = label.get("text","")
            title_zh = LANDMARKS.get(title) or labels_zh.get(title)
            if not title_zh or not re.search(r"[\u4e00-\u9fff]", title_zh):
                continue
            if title not in LANDMARKS and (label.get("size") or 0)<85:
                continue
            x,z = label["position"]
            labels.append([*project(x,z),title_zh])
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

    exit_ids = set()
    for mid, map_record in maps.items():
        name = map_names[mid]
        if name not in projections:
            continue
        for entry in map_record.get("extracts",[]):
            if entry.get("faction") not in {"pmc", "shared"} or not entry.get("position"):
                continue
            if (name,entry["id"]) in exit_ids:
                continue
            exit_ids.add((name,entry["id"]))
            key = entry["name"]
            title = CUSTOMS_EXITS.get(key) or maps_zh.get(key) or labels_zh.get(key)
            if title and re.fullmatch(r"(?:ZB-\d+|D-\d+)",title):
                title = "地堡 "+title
            if not title:
                title = "撤离点 " + str(len(exits.get(name,[]))+1)
            position = entry["position"]
            x,y = projections[name](position["x"],position["z"])
            if not (0<=x<=100 and 0<=y<=100):
                continue
            condition = CUSTOMS_CONDITIONS.get(key) or ("需要合作撤离" if entry["faction"]=="shared" else "开放情况与条件以本局撤离列表为准")
            exits.setdefault(name,[]).append([entry["id"],x,y,title,condition])
    data = {"assets":assets,"points":points,"exits":exits}
    (ROOT / "dist" / "map-data.js").write_text("window.TARKOV_MAPS = "+json.dumps(data,ensure_ascii=False,separators=(",",":"))+";\n", encoding="utf-8")
    print(f"Built {len(assets)} map views with {sum(map(len,points.values()))} objective positions")


if __name__ == "__main__":
    main()

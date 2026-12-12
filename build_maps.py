"""Build the map artwork and coordinate index for the PvE mission desk."""
import json
import math
import re
import sys
from xml.etree import ElementTree
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HIDDEN_MAPS = {"night-factory", "the-labyrinth", "terminal", "icebreaker", "ground-zero-tutorial",
               "the-lab-dark", "infected-lab", "infected-factory"}
LAB_FLOORS = {"technical": ("Technical_Level", "地下层"), "first": ("First_Level", "一楼"),
              "second": ("Second_Level", "二楼")}
LAB_EXITS = {
    "lab_Hangar_Gate": "机库大门", "lab_Elevator_Med": "医疗区电梯",
    "lab_Vent": "通风井", "lab_Elevator_Cargo": "货运电梯",
    "lab_Elevator_Main": "主电梯", "lab_Parking_Gate": "停车场大门",
    "lab_Under_Storage_Collector": "排污通道",
}
LAB_CONDITIONS = {
    "lab_Hangar_Gate": "二楼 B24 操作闸门，前往机库闸门撤离",
    "lab_Parking_Gate": "二楼 Y21 操作闸门，前往 Y11 停车场闸门撤离",
    "lab_Elevator_Cargo": "到地下层 G1 恢复供电，再到二楼呼叫货运电梯",
    "lab_Elevator_Main": "恢复供电后呼叫主电梯",
    "lab_Elevator_Med": "恢复供电后呼叫医疗区电梯",
    "lab_Vent": "需卸下背包",
    "lab_Under_Storage_Collector": "启动排水装置后撤离",
}
LAB_LABELS = {
    "Parking": "停车场", "Main Working Area": "主工作区", "Infirmary Lvl 1": "一楼医疗区",
    "Test Room": "测试室", "Server Room": "服务器室", "Warehouse": "仓库",
    "Lecture Hall": "阶梯教室", "Recreation Area": "休息区", "Gym": "健身房",
    "Boiler Room": "锅炉房", "Reception": "接待处", "Administrative Office": "行政办公室",
    "Security Office": "安保办公室", "Conference Room": "会议室", "Cafeteria": "餐厅",
    "Infirmary Lvl 2": "二楼医疗区", "Sterile Laboratory": "无菌实验室", "Control Room": "控制室",
}
MAP_ALIASES = {"ground-zero-21": "ground-zero"}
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
LANDMARKS.update({
    "Warehouse 3":"3号仓库", "Powerline Tower":"高压电塔", "Sniper Ridge":"狙击坡",
    "Fusion":"融合大楼", "Capital Insight":"资本大楼", "Elemental Global":"环球大楼",
    "Oasis":"绿洲大楼", "ASAP Winery":"酒庄", "Tarbank":"塔尔银行",
    "GAGRIN Hotel":"加加林酒店", "M Showroom":"汽车展厅",
    "Kilmov Shopping Mall":"克里莫夫商场", "Beluga":"白鲸餐厅", "Sparja Grocery":"斯帕超市",
    "Shestyorochka":"六元店", "Cardinal Bank":"红衣主教银行", "LERM Expo":"展览馆",
    "Sparja Express":"斯帕便利店", "Burger Spot":"汉堡店", "Corner Restaurant":"街角餐厅",
    "Pharmacy 1":"一号药房", "Pharmacy 2":"二号药房", "Pharmacy 3":"三号药房",
    "School":"学校", "Vet Clinic":"兽医诊所", "Hive":"蜂巢", "Family Market":"家庭超市",
    "Marked Hotel":"记号酒店", "South Hotel":"南酒店", "Diner":"小餐馆",
    "Primorskij 49":"滨海大道49号", "Prestigio Cafe":"尊享咖啡馆", "Bilbo Coffee":"比尔博咖啡",
    "Locked Office":"上锁办公室", "North Stairs":"北楼梯", "South Stairs":"南楼梯",
    "Sky Bridge":"天桥", "Connector":"连接通道", "Locker Rooms":"更衣室", "Sinks":"洗手池",
    "Hole":"破洞", "Platform":"平台", "Servers":"服务器", "Pit":"大坑",
    "Underground Stash":"地下藏匿点", "Scav Bunker":"拾荒者地堡", "Blue Containers":"蓝集装箱",
    "Wood Room":"木板房", "Glass Hall":"玻璃走廊", "Pumping Station":"泵房",
    "East Halls":"东侧大厅", "Forklifts":"叉车区", "Rafters":"房梁",
    "Go Kart":"卡丁车场", "Cargo Containers":"集装箱区", "Wall Break":"破墙",
    "Ramps":"坡道", "Oli Tower":"绿超塔", "Idea Tower":"蓝超塔",
    "EMERCOM":"应急部医疗站", "Mantis":"螳螂医疗店", "Kiba":"基巴店",
    "The National":"国家商店", "Book Store":"书店", "Rasmussen":"拉斯穆森电子店",
    "Texho":"一楼电器店", "TECHLIGHT":"二楼电器店", "Generic":"通用商店",
    "Pipes":"管道区", "Island":"小岛", "Convenience":"便利店", "Red Brick":"红砖楼",
    "Hillside":"山坡小屋", "Boathouses":"船屋", "Dead Tree":"枯树",
    "Pikes Peak Resort":"山峰度假村", "Grand Chalet":"大别墅", "Tennis Court":"网球场",
    "Crash Site":"坠机点", "K Buildings":"列车库区", "White King":"白王楼",
    "White Rook":"白车楼", "Black Pawn":"黑兵楼", "Barracks":"兵营",
    "E1 Bunkers":"一号地堡", "E2 Bunkers":"二号地堡", "Garage":"车库",
    "Mechanic":"维修间", "Gas Station":"加油站", "Shipping Yard":"货运场",
    "Tarmac":"停机坪", "Scav Island":"拾荒者岛", "Bus Stop":"公交站",
    "Scav Farm":"拾荒者农场", "Ponds":"池塘", "Checkpoint":"检查站",
    "Shack":"小棚屋", "Lumber":"木材堆", "Jaeger's Camp":"猎人营地",
})
LAB_LABELS.update({"Negotiation Room":"谈判室","Warehouse Tunnels":"仓库隧道",
    "Warehouse Gate":"仓库大门","Men's Locker Room":"男更衣室","Women's Locker Room":"女更衣室",
    "Security Barracks":"安保宿舍","Offices #1":"一号办公区","Offices #2":"二号办公区",
    "Security #1":"一号安保室","Security #2":"二号安保室"})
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


def game_projection(metadata, inset=4):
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
        span = 100 - 2 * inset
        return [round(inset + span * (rx-min_x)/(max_x-min_x), 3),
                round(inset + span * (ry-min_y)/(max_y-min_y), 3)]

    return project


def lab_floor(position):
    height = position.get("y", 0)
    if height < -0.9:
        return "technical"
    # The second floor occupies only the central section. The hangar and
    # parking gates are on raised parts of the first-floor footprint.
    if height >= 3 and -271 <= position["x"] <= -101 and -422 <= position["z"] <= -270:
        return "second"
    return "first"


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
    map_names = {mid: MAP_ALIASES.get(m["normalizedName"],m["normalizedName"]) for mid, m in maps.items()}

    for layout in layouts:
        name = layout["normalizedName"]
        if name in HIDDEN_MAPS:
            continue
        base = layout["maps"][0]
        if name == "the-lab":
            source = originals / "Labs.svg"
            if source.is_file():
                svg = source.read_text(encoding="utf-8-sig")
                # SVG calibration published in TarkovTracker/tarkovdata maps.json.
                project = game_projection({"coordinateRotation": 270, "bounds": [[-91,-477],[-287,-193]]}, inset=0)
                projections[name] = project
                floors = {}
                for floor, (layer, label) in LAB_FLOORS.items():
                    css = ",".join("#" + group for group, _ in LAB_FLOORS.values() if group != layer)
                    variant = re.sub(r"(<svg[^>]*>)", lambda m: m[1]+"<style>"+css+"{display:none!important}</style>", svg, count=1)
                    filename = f"the-lab-{floor}.svg"
                    (output / filename).write_text(variant, encoding="utf-8")
                    labels = [[*project(*poi["position"]), LAB_LABELS[poi["text"]]]
                              for poi in base.get("labels", []) if poi["text"] in LAB_LABELS
                              and ("second" if poi.get("bottom", 0) >= 3 else "first") == floor]
                    if floor == "technical":
                        labels = [[*project(-259,-366), "锅炉房"]]
                    floors[floor] = {"name": label, "src": "maps/"+filename, "labels": labels}
                assets[name] = {"ratio": 720/586, "author": "Shebuka", "floors": floors}
            continue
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
            css += ",".join("#"+layer+":target" for layer in hidden)+"{display:inline!important}"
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
        levels={"Underground_Level":"地下层","Basement":"地下层","Bunkers":"地堡",
                "First_Floor":"商场一楼","Second_Floor":"二楼","Third_Floor":"三楼",
                "Fourth_Floor":"四楼","Fifth_Floor":"五楼"}
        assets[name]["layers"]={key:levels[key] for key in hidden if key in levels}
    def add(quest, goal, mid, position):
        name = map_names.get(mid)
        if name not in projections or not position or "x" not in position or "z" not in position:
            return
        px, py = projections[name](position["x"],position["z"])
        if 0 <= px <= 100 and 0 <= py <= 100:
            result = [quest,goal,px,py]
            if name == "the-lab":
                result.append(lab_floor(position))
            entries = points.setdefault(name,[])
            if result not in entries:
                entries.append(result)

    corrected_centres = 0
    alternate_records = 0
    for task in tasks.values():
        for goal in task.get("objectives", []):
            zones = goal.get("zones",[])
            # The map uses the standard Center Zone layout. Prefer its record
            # when the same objective/zone also has a 21+ variant.
            standard_zones = {(map_names.get(z.get("map")),z["id"]) for z in zones
                              if maps.get(z.get("map"),{}).get("normalizedName") not in MAP_ALIASES}
            for zone in zones:
                mid = zone.get("map")
                if maps.get(mid,{}).get("normalizedName") in MAP_ALIASES and (map_names.get(mid),zone["id"]) in standard_zones:
                    alternate_records += 1
                    continue
                pos = zone.get("position")
                outline = zone.get("outline") or []
                # A supplied centre can be stale even when the trigger polygon is current.
                if outline and (not pos or any(not min(v[axis] for v in outline)-2 <= pos[axis] <= max(v[axis] for v in outline)+2 for axis in ("x","z"))):
                    pos = {**(pos or {}), **{axis:sum(v[axis] for v in outline)/len(outline) for axis in ("x","z")}}
                    corrected_centres += 1
                add(task["id"],goal["id"],mid,pos)
            locations = goal.get("possibleLocations", [])
            standard_item_maps = {map_names.get(loc.get("map")) for loc in locations
                                  if maps.get(loc.get("map"),{}).get("normalizedName") not in MAP_ALIASES}
            for location in locations:
                mid = location.get("map")
                if maps.get(mid,{}).get("normalizedName") in MAP_ALIASES and map_names.get(mid) in standard_item_maps:
                    alternate_records += 1
                    continue
                for pos in location.get("positions", []):
                    add(task["id"],goal["id"],mid,pos)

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
            title = CUSTOMS_EXITS.get(key) or LAB_EXITS.get(key) or maps_zh.get(key) or labels_zh.get(key)
            if title and re.fullmatch(r"(?:ZB-\d+|D-\d+)",title):
                title = "地堡 "+title
            if not title:
                title = "撤离点 " + str(len(exits.get(name,[]))+1)
            position = entry["position"]
            x,y = projections[name](position["x"],position["z"])
            if not (0<=x<=100 and 0<=y<=100):
                continue
            condition = CUSTOMS_CONDITIONS.get(key) or LAB_CONDITIONS.get(key) or ("需要合作撤离" if entry["faction"]=="shared" else "开放情况与条件以本局撤离列表为准")
            result = [entry["id"],x,y,title,condition]
            if name == "the-lab":
                result.append(lab_floor(position))
            exits.setdefault(name,[]).append(result)
    data = {"assets":assets,"points":points,"exits":exits}
    (ROOT / "dist" / "map-data.js").write_text("window.TARKOV_MAPS = "+json.dumps(data,ensure_ascii=False,separators=(",",":"))+";\n", encoding="utf-8")
    print(f"Built {len(assets)} map views with {sum(map(len,points.values()))} objective positions")
    print(f"Corrected {corrected_centres} inconsistent zone centres and skipped {alternate_records} redundant variant records")
    for name in assets:
        print(f"{name}: {len(points.get(name,[]))} objective positions, {len(exits.get(name,[]))} exits")


if __name__ == "__main__":
    main()

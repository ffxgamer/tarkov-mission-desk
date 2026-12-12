"""Build the public task catalogue in dist from Tarkov.dev's PvE feeds."""
import json
import re
import sys
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
MAP_NAMES = {
    "customs": "海关", "shoreline": "海岸线", "streets-of-tarkov": "塔科夫街区",
    "woods": "森林", "interchange": "立交桥", "factory": "工厂", "night-factory": "夜间工厂",
    "ground-zero": "中心区", "reserve": "储备站", "lighthouse": "灯塔", "the-lab": "实验室",
    "the-labyrinth": "迷宫", "terminal": "终点站", "icebreaker": "破冰船",
    "ground-zero-tutorial": "中心区教程", "the-lab-dark": "黑暗实验室",
    "infected-lab": "感染实验室", "infected-factory": "感染工厂",
}
TRADERS = {
    "54cb50c76803fa8b248b4571": "Prapor", "54cb57776803fa99248b456e": "Therapist",
    "579dc571d53a0658a154fbec": "Fence", "58330581ace78e27b8b10cee": "Skier",
    "5935c25fb3acc3127c3d8cd9": "Peacekeeper", "5a7c2eca46aef81a7ca2145d": "Mechanic",
    "5ac3b934156ae10c4430e83c": "Ragman", "5c0647fdd443bc2504c2d371": "Jaeger",
    "638f541a29ffd1183d187f57": "Lightkeeper", "6617beeaa9cfa777ca915b7c": "Ref",
}
MARKER = "5991b51486f77447b112d44f"
CAMERA = "5b4391a586f7745321235ab2"
JAMMER = "5ac78a9b86f7741cca0bbd8d"
GOLD = "5734758f24597738025ee253"
MRE = "590c5f0d86f77413997acfab"
GEAR = {
    MARKER: "MS2000 标记器", CAMERA: "无线摄像机", JAMMER: "信号干扰器",
    GOLD: "金链", MRE: "单兵口粮", "machinery": "机械钥匙（Machinery key）",
    "dorm114": "两层宿舍 114 钥匙", "west306": "疗养院西楼 306 钥匙",
    "blue-tape": "疗养院蓝胶带钥匙", "director": "公司主管办公室钥匙",
    "aks74u": "AKS-74U 或任务认可的同系列枪", "aug": "任务认可的 Steyr AUG",
    "wetjob-rifle": "湿活任务认可的武器", "rub": "卢布",
}
TYPE_NAMES = {
    "visit": "到达任务区域", "mark": "标记或安装道具", "plantItem": "放置物资",
    "findQuestItem": "取得任务物品", "giveQuestItem": "交付任务物品",
    "findItem": "取得指定物资", "giveItem": "交付物资", "shoot": "达成击杀目标",
    "extract": "满足撤离条件", "plantQuestItem": "放置任务物品",
}
# Descriptions and access requirements checked against the PvE catalogue and linked guides.
FIELD_TIPS = {
    "5a68665c86f774255929b4c7": "在森林按地图标记找医疗负责人的车。到车边后还要提取血样，确认取得样本再撤离，最后交给医生。",
    "5ac346cf86f7741d63233a02": "去海岸线前准备 3 个信号干扰器。每处放一个，核对完成提示后再去下一处。已放过的点可在列表勾掉，清单会扣除对应数量。",
    "5a68667486f7742607157d28": "先耗尽腿部耐力，看到疲劳状态后再开始计时。目标要求持续至少 8 分钟，注意观察状态有没有中断。",
    "5a68669a86f774255929b4d4": "选工厂夜间时段，带 3 份火药。找到交货点后在同一位置逐份埋藏，确认数量达到 3/3 再离开。",
    "5c0d4e61d09282029f53920e": "按下方五组地图规划，每组任选一张并以“幸存”状态撤离。每局结束核对对应组的进度，另外单独记录累计目标数量。",
    "669fa3a3ad7f1eac2607ed48": "分两张图完成。先去工厂找工人取得血样，再去实验室二层 Sanitar 办公室藏样本。另需交付战局中找到的 LEDX，可单独准备。",
    "5a68661a86f774500f48afb0": "海岸线有四辆救护车。想一局跑完就带齐 4 个 MS2000。两处标记靠得很近，离开前分别核对第一、第二辆的进度。",
    "6179ad56c760af5ad2053587": "在灯塔按标记寻找线人的公文包。拾取后检查任务物品，带包撤离，回到商人界面完成交付。"
}
BASE_TYPES = {'giveQuestItem', 'traderLevel', 'dialogue', 'giveItem', 'buildWeapon', 'taskStatus', 'skill', 'sellItem', 'experience', 'traderStanding'}
DETAILS = {
    "Background_Check": ("背景调查", "三层宿舍二楼 205 房的蓝夹克可找机械钥匙。去工地油罐车驾驶室取铜怀表，撤离交给俄商。", [
        ("工地油罐车驾驶室取铜怀表", "machinery", True),
        ("取得机械钥匙（可在三层宿舍 205 房搜）", None, False),
        ("撤离后交铜怀表给俄商", None, False)]),
    "Pharmacist": ("药剂师", "两层宿舍一楼 114 房取设备箱。军事检查站蓝车后备厢的蓝夹克有概率出钥匙。", [
        ("在 114 房取设备箱", "dorm114", True), ("找到检查站的车辆", None, False),
        ("进入两层宿舍 114 房", "dorm114", True), ("撤离后交设备箱给医生", None, False)]),
    "Every_Hunter_Knows_This": ("猎人必修课", "海关三层宿舍一楼到二楼的窗边平台触发。工厂还需去办公区三楼的可踹门房间。", [
        ("进入工厂办公区三楼的可踹门房间", None, False), ("踩海关三层宿舍的窗边楼梯平台", None, False)]),
    "Provide_Viewership": ("扩大收视（Provide Viewership）", "工业厂区内累计 15 个击杀。摄像机在北楼三层、一层、车库及南楼二层。", [
        (f"放置第 {i} 台 无线摄像机", CAMERA, False) for i in range(1, 5)] + [("在工业厂区内击杀目标", None, False)]),
    "The_Punisher_-_Part_1": ("惩罚者 · 第 1 部分", "在海关用 AKS-74U 或任务认可的型号击杀 Scav，厂区内可同步推进裁判的任务。", [
        ("在海关用指定武器击杀 Scav", "aks74u", True)]),
    "Chumming": ("收买（Chumming）", "海关把金链放在三层宿舍三楼厨房微波炉；森林是伐木场中间木屋。", [
        ("放置金链", GOLD, False), ("放置金链", GOLD, False)]),
    "Scrap_Metal": ("废金属（Scrap Metal）", "海岸线三辆坦克分别在发电站附近坦克桥、疗养院北侧地堡边和村庄。", [
        (f"用 MS2000 标记坦克 {i}", MARKER, False) for i in range(1, 4)]),
    "Humanitarian_Supplies": ("人道主义物资", "标记疗养院北侧球场旁和南部沿海起重机工地的 联合国卡车。另交 5 份单兵口粮。", [
        ("标记第一辆 联合国卡车", MARKER, False), ("找到第一辆 联合国卡车", None, False),
        ("标记第二辆 联合国卡车", MARKER, False), ("找到第二辆 联合国卡车", None, False),
        ("取得单兵口粮", None, False), ("交付单兵口粮", MRE, False)]),
    "Health_Care_Privacy_-_Part_2": ("医疗隐私 · 第 2 部分", "疗养院西楼三层 306 拿 0060 文件，带出后交给医生。", [
        ("在西楼 306 取 0060 文件", "west306", True), ("撤离后交文件给医生", None, False)]),
    "Chemistry_Closet": ("化学密室（Chemistry Closet）", "去疗养院东楼一层 110 室开门并进入。", [
        ("进入疗养院东楼 110", "blue-tape", True)]),
    "Ill-Wisher": ("恶意环伺", "气象站、疗养院西楼屋顶各装一个信号干扰器。", [
        ("找到信号源", None, False), ("安装信号干扰器", JAMMER, False),
        ("找到另一处信号源", None, False), ("安装信号干扰器", JAMMER, False)]),
    "Shipment_Tracking": ("货物追踪（Shipment Tracking）", "到海关锅炉区的公司主管办公室找运输报告，带出后交给医生。", [
        ("拿到运输报告", "director", True), ("撤离后交报告给医生", None, False)]),
    "Balancing_-_Part_1": ("平衡 · 第 1 部分", "用任务认可的 Steyr AUG 击杀 5 个 Scav。", [
        ("使用指定 AUG 击杀 Scav", "aug", True)]),
    "Wet_Job_-_Part_1": ("湿活 · 第 1 部分", "在海岸线使用任务认可的武器击杀 10 个 Scav。", [
        ("在海岸线用指定武器击杀 Scav", "wetjob-rifle", True)]),
    "Shady_Contractor": ("影子雇员", "中心区汽车展厅旁、靠加加林酒店一侧找到经理的车。日志可能在仪表台、驾驶座或后备厢，拿到后撤离交给机械师。", [
        ("找到经理的汽车", None, False), ("在同一辆车里找到经理的日志", None, False),
        ("撤离后把日志交给机械师", None, False)]),
    "Eagle_Eye": ("鹰眼", "海岸线东、西两处坠机各取一块 SAS 硬盘并带出。", []),
    "The_Cult": ("邪教（The Cult）", "海岸线西侧沼泽教堂附近找线人的废屋，触发后撤离。", []),
    "Chemical_-_Part_4": ("化学品 · 第 4 部分", "ZB-1012 附近的仓库内标记货车，三条分支只能交一条。", []),
    "Out_of_Curiosity": ("出于好奇（Out of Curiosity）", "化学品标车的 医生分支。", []),
    "Big_Customer": ("大客户（Big Customer）", "化学品标车的 俄商分支。", []),
    "Thirsty_-_Hounds": ("渴猎（Thirsty – Hounds）", "海岸线游戏时间 22:00–07:00 击杀 Scav。", []),
    "Loyalty_Buyout": ("买回忠诚（Loyalty Buyout）", "交 100 万卢布恢复 滑雪者声望。", [
        ("交付卢布", "rub", False)]),
    "Revision_-_Streets_of_Tarkov": ("修订 · 塔科夫街区", "在塔科夫街区标记三辆目标车辆。", []),
    "Corporate_Perks": ("企业福利（Corporate Perks）", "到访任务标出的办公室位置并撤离。", []),
}


HIDDEN_MAPS = {"night-factory", "the-labyrinth", "terminal", "icebreaker", "ground-zero-tutorial",
               "the-lab-dark", "infected-lab", "infected-factory"}


def get_feed(name):
    if len(sys.argv) in (4,5):
        return json.loads(Path(sys.argv[{"tasks": 1, "maps": 2, "tasks_zh": 3}[name]]).read_bytes())["data"]
    with urlopen(f"https://json.tarkov.dev/pve/{name}", timeout=35) as response:
        return json.load(response)["data"]


def main():
    public_maps = get_feed("maps")["maps"]
    map_by_id = {mid: data.get("normalizedName", "").replace("ground-zero-21", "ground-zero")
                 for mid, data in public_maps.items()}
    chinese = get_feed("tasks_zh")
    item_names = json.loads(Path(sys.argv[4]).read_bytes())["data"] if len(sys.argv)==5 else get_feed("items_zh")
    aliases = {"5937ee6486f77408994ba448":"machinery","59387a4986f77401cc236e62":"dorm114",
               "5a13f46386f7741dd7384b04":"west306","5eff09cd30a7dc22fd1ddfed":"blue-tape",
               "6761a6f90575f25e020816a4":"director","5449016a4bdc2d6f028b456f":"rub"}
    output = []
    for task in get_feed("tasks")["tasks"].values():
        wiki = task.get("wikiLink") or ""
        if not wiki.startswith("https://escapefromtarkov.fandom.com/wiki/"):
            wiki = ""
        slug = wiki.rsplit("/", 1)[-1]
        name = slug.replace("_", " ") or task["id"]
        display, guide, curated = DETAILS.get(slug, (name, "", []))
        guide = FIELD_TIPS.get(task["id"], guide)
        display = chinese.get(task["name"]) or display
        if task["id"] == "5ae448bf86f7744d733e55ee":
            display = "重振乌尔特拉商场"
        goals = []
        overall_maps = set()
        for index, source in enumerate(task.get("objectives", [])):
            goal_type = source["type"]
            count = max(1, source.get("count") or 1)
            goal_maps = sorted({map_by_id[mid] for mid in source.get("maps", []) if mid in map_by_id and map_by_id[mid]})
            overall_maps.update(goal_maps)
            label, item, reusable = (curated[index] if index < len(curated)
                                     else (chinese.get(source.get("description")) or TYPE_NAMES.get(goal_type, "查看攻略中的任务条件"), source.get("markerItem"), False))
            if not item and goal_type=="giveItem" and len(source.get("items",[]))==1:
                raw=source["items"][0]
                if raw+" Name" in item_names:
                    item=aliases.get(raw,raw)
                    GEAR.setdefault(item,item_names[raw+" Name"])
            if item and item not in GEAR:
                GEAR[item] = f"任务标记道具 {item[-6:]}"
            known = (index < len(curated) or (bool(item) and goal_type == "mark"))
            goals.append({"id": source["id"], "text": label, "count": count, "optional": source.get("optional", False),
                          "maps": goal_maps, "known": known,
                          "requires": [{"item": item, "count": 1 if reusable else count, "reusable": reusable}] if item else []})
            if goal_type in BASE_TYPES:
                goals[-1]["base"] = True
        if task.get("map") in map_by_id and map_by_id[task["map"]]:
            overall_maps.add(map_by_id[task["map"]])
        quest_id = task["id"]
        if not re.fullmatch(r"[a-f0-9]{24}", quest_id):
            continue
        keys=[]
        for group in task.get("neededKeys") or []:
            place=map_by_id.get(group.get("map"))
            for raw in group["keys"]:
                key=aliases.get(raw,raw)
                GEAR.setdefault(key,item_names.get(raw+" Name","钥匙 "+raw[-6:]))
                if {"map":place,"item":key} not in keys:
                    keys.append({"map":place,"item":key})
        output.append({"id": quest_id, "keys":keys,"xp":task.get("experience") or 0,
                       "level":task.get("minPlayerLevel") or 0,"kappa":bool(task.get("kappaRequired")),
                       "previous":[r["task"] for r in task.get("taskRequirements") or []], "name": display, "en": name, "trader": TRADERS.get(task.get("trader"), ""),
                       "maps": sorted(overall_maps), "goals": goals, "wiki": wiki, "guide": guide})
        conditions = {r["task"]:r["status"] for r in task.get("taskRequirements") or [] if r.get("status") != ["complete"]}
        if conditions:
            output[-1]["conditions"] = conditions
    data = {"tasks": output, "maps": {name: label for name,label in MAP_NAMES.items() if name not in HIDDEN_MAPS}, "items": GEAR}
    (ROOT / "dist" / "catalog.js").write_text("window.TARKOV = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"Built {len(output)} public PvE tasks")


if __name__ == "__main__":
    main()

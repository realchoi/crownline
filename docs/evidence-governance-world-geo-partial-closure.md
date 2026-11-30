# 阶段 6 · 数据证据治理收口（三）：全库地理快照 100% 全引用定位闭环与关键迁都分期精修审查记录

本文件记录阶段 6 第三批全库数据证据治理工作，承接[数据证据治理收口（一）](evidence-governance-world-geo-vacancies.md)与[数据证据治理收口（二）](evidence-governance-china-geo-closure.md)，履行 [`ROADMAP.md`](../ROADMAP.md)「清零全库地理快照部分定位并持续完善迁都分期地理」目标及 [`docs/data-contract.md`](./data-contract.md) 第 6、7 节口径约束。

本批新增 **`45`** 项经在线核验的来源写入 [`src/data/source/sources/evidence-governance-world-geo-partial-closure.json`](../src/data/source/sources/evidence-governance-world-geo-partial-closure.json)（总来源由 `729` 增至 **`774`**，零悬空未使用条目、零重复 URL），包括：

- **7 项学术专著与同行评议论文/章节 DOI**：Stewart Gordon *The Marathas 1600–1818*（CUP `10.1017/CHOL9780521268837`）、Burton Stein *Vijayanagara*（CUP `10.1017/CHOL9780521266932`）、Helen Perlstein Pollard *A Model of the Emergence of the Tarascan State*（*Ancient Mesoamerica* `10.1017/S0956536108000369`）、C. Gaffney, G. Hughes & J. Gater *Geophysical surveys at King Lobengula's Palace KoBulawayo, Zimbabwe*（*Archaeological Prospection* `10.1002/arp.241`）、Kent D. Fowler & Leonard O. van Schalkwyk *The amakhanda settlement system of the Zulu kingdom*（*Azania* `10.1080/0067270X.2025.2479337`）、Kyung Moon Hwang *A History of Korea*（Macmillan Education UK `10.1057/978-1-137-57359-9`）与 R. C. C. Law *North Africa in the Hellenistic and Roman periods, 323 BC to AD 305*（*The Cambridge History of Africa* Vol. 2, CUP `10.1017/CHOL9780521215923.005`）；
- **12 项 UNESCO World Heritage Centre 官方遗产说明与预备名录**（Ref. 452 廷梅勒清真寺、Ref. 688 古京都、Ref. 366 昌昌、Ref. 816 昌德宫、Ref. 1199 库尼亚乌尔根奇、Ref. 1346 大不里士巴扎、Ref. 1073 杰贝尔巴尔卡勒、Ref. 1336 麦罗埃岛、Ref. 1739 马拉塔军事景观、Ref. 972 琉球王国城迹、Ref. 976 庆州历史遗迹区、Ref. 241 亨比古迹群；另复用既有 Marrakesh Ref. 331、Bukhara Ref. 602、Samarkand Ref. 603、Kaesong Ref. 1278、Kilwa Ref. 144 与 Silk Roads Ref. 1442）；
- **13 项 UNESCO World Heritage Centre `/maps/` 坐标对象**（`whc001` 组件级官方 WGS 84 坐标）；
- **13 项 OpenStreetMap / GeoNames Feature ID / Pleiades 具体历史遗址或城址坐标对象**。

核心收口成果如下：

1. **全库 26 条世界政权「部分定位」地理快照彻底清零（`SOURCE_EVIDENCE_PARTIAL_BUDGET.geographicSnapshots: 26 → 0`）**：全库全部 **`254`** 条地理快照实现 **100% 全引用已定位**（`recordsWithLocatedSourceRefs: 254 / 254`、`recordsWithAllSourceRefsLocated: 254 / 254`、无定位 `0`、部分定位 `0`），全库零生产记录再引用通用 `source-geonames` 首页；同步补足原仅挂接三级维基来源的 5 条世界点位（花剌子模 3 条、马拉塔浦那、毗奢耶那伽罗佩努贡达）的权威机构/学术来源。
2. **多处世界遗址坐标与适用年代纠偏**：纠正阿弗拉西阿卜古城（萨曼/花剌子模撒马尔罕）、麦罗埃王城（由金字塔墓地迁回王城遗址 `1336-001`）、旧布拉瓦约（恩德贝莱）、昂迪尼王都（祖鲁）、钦聪灿亚卡塔斯遗址（普雷佩查）、沙尼瓦尔瓦达宫堡（马拉塔浦那）、佩努贡达山堡（毗奢耶那伽罗）、库尼亚乌尔根奇南部核心区（花剌子模古尔干赤）、庆州月城宫址（统一新罗）、首尔昌德宫（朝鲜汉城）、京都鹿苑寺北山殿（足利幕府）、杰贝尔巴尔卡勒（库施纳帕塔）、亨比王城核心（毗奢耶那伽罗）与廷梅勒大清真寺（穆瓦希德）等坐标偏差；同步按权威学术专著校订马拉塔赖加德（`1674—1689`）、浦那（`1720—1818`）与毗奢耶那伽罗佩努贡达（`1565—1592`）适用年代。
3. **中国关键迁都分期精修与留白补全**：校订十六国时期照抄政权存续期或造成同城重叠的 5 条点位（汉赵平阳 `309—318`、前秦长安 `351—385`、后秦长安 `386—417`、后赵襄国 `319—335; 350—351`、北凉张掖 `398—412`，彻底消除 `386—394` 年前秦与后秦同时以长安为在用都城之冲突）；依据《晋书》《魏书》《新唐书》《金史》《资治通鉴》与权威研究新增 5 条迁都后关键阶段点位——西晋长安（`313—316`）、南诏羊苴咩城（`779—902`）、金末蔡州（`1233—1234`）、后赵邺城（`335—350`）与北凉姑臧（`412—439`），中国历史点位由 `100` 增至 **`105`** 条且全部一步达成全引用已定位。

---

## 一、26 条世界政权「部分定位」点位清零与坐标/年代校订明细

### 1. 关键核验修正与口径披露

- **西辽巴拉沙衮（`geo-qara-khitai-balasagun`）**：在线核验 UNESCO WHC Ref. `1442` 官方组件表，确认吉尔吉斯斯坦巴拉沙衮城/布拉纳遗址（*City of Balasagun / Site of Burana*）官方组件编号为 **`1442-009`**（官方坐标 `N42 44 48 E75 15 01` → `42.7467, 75.2503`，而 `1442-008` 为碎叶/阿克贝希姆、`1442-010` 为新城/红河遗址，非草案所称 `1442-025`）。
- **穆瓦希德廷梅勒（`geo-almohad-tinmel`）**：核验 UNESCO 预备名录确认 *Mosquée de Tinmel* 登记号为 **`Ref. 452`**（1995 年提交），坐标锚定 OSM `relation/7122105`（Wikidata `Q12192954`，`30.9848, -8.2284`），精度由 `regional` 升至 `approximate`。
- **琉球首里城（`geo-ryukyu-shuri`）**：在线核验 UNESCO WHC Ref. `972-007`（*Shuri-jô site*）与 `972-008`（*Shikinaen*）发现 2000 年首批序列登录表将两者均整分取整至 `N26 12 0.00 E127 40 60.00`（偏西南落入现代那霸城区约 3.7 km），故在保留 UNESCO Ref. `972` 遗产说明的同时，坐标采用精确落在首里城山丘的 OSM `node/4828423125`（`26.2170, 127.7194`）并在 `positionNote` 如实披露。
- **萨曼与花剌子模撒马尔罕（`geo-samanid-samarkand`、`geo-khwarazmian-samarkand`）**：1220 年蒙古破城前的撒马尔罕古城位于今撒马尔罕东北的阿弗拉西阿卜遗址台地；两条前蒙古时期点位统一纠偏约 `2.5 km` 锚定 UNESCO WHC Ref. **`603rev-001`**（*Afrosiab Archaeological Area*，`39.6667, 66.9833`），与帖木儿及布哈拉汗国时期南迁后的城区自然区隔。
- **库施麦罗埃（`geo-kush-meroe`）与纳帕塔（`geo-kush-napata`）**：麦罗埃旧坐标 `16.9378, 33.7483` 实为东侧金字塔墓地区（`1336-002`），现向西纠偏约 `3.4 km` 锚定 UNESCO **`1336-001`**（*Meroe 1 – Meroe Town Site*，`16.9333, 33.7167`）；纳帕塔向西纠偏约 `1.15 km` 离现代卡里马市区、锚定 UNESCO **`1073-001`**（*Gebel Barkal*，`18.5370, 31.8280`），精度升为 `approximate`。
- **马拉塔赖加德与浦那（`geo-maratha-raigad`、`geo-maratha-pune`）**：赖加德锚定 2025 年新入选之 UNESCO WHC Ref. **`1739-005`**（*Maratha Military Landscapes of India: Raigad*，`18.2361, 73.4444`），并据 Stewart Gordon (*The Marathas 1600–1818*, Ch. 3–4) 将终年由 `1700` 校订为莫卧儿攻占赖加德之 **`1689`** 年；浦那锚定 OSM `way/1145089204`（沙尼瓦尔瓦达宫堡 *Shaniwar Wada*，`18.5194, 73.8553`），起年由沙胡萨塔拉加冕年 `1708` 校订为巴吉·拉奥一世任佩什瓦确立浦那中枢之 **`1720`** 年（`1690—1719` 多堡抗战与萨塔拉过渡期诚实留白）。
- **毗奢耶那伽罗亨比与佩努贡达（`geo-vijayanagara-hampi`、`geo-vijayanagara-penukonda`）**：亨比锚定 UNESCO Ref. **`241`** 王城核心区（`15.3144, 76.4717`，较旧北侧市镇点南移约 `2.6 km`）；佩努贡达锚定 OSM `node/245626213` / GeoNames `1259905` 山堡片区（`14.0847, 77.5967`，纠偏约 `1.5 km`），并据 Burton Stein (*Vijayanagara*, Ch. 4) 将适用期由 `1565—1646` 收窄为阿拉维杜王系实际驻都佩努贡达之 **`1565—1592`** 年、角色细化为 `capital`、精度升为 `approximate`（`1593—1646` 昌德拉吉里与韦洛尔后期阶段诚实留白）。
- **南部非洲与美洲遗址纠偏**：北恩德贝莱纠偏约 `22 km` 至旧布拉瓦约遗址（OSM `node/4618726589`，`-20.3394, 28.6530`，保留 `Bulawayo` 展示名与 `representative-center` / `regional` 口径）；祖鲁纠偏约 `4.8 km` 至昂迪尼丘地遗址区（GeoNames `968027`，`-28.3237, 31.4634`，保留 `Ulundi` 展示名与 `representative-center` / `regional` 口径）；普雷佩查钦聪灿由现代镇中心纠偏约 `0.7 km` 至亚卡塔斯考古大台基（OSM `way/26797083`，`19.6232, -101.5734`）。

- **既有机构 URL 实测复核与误配清理**：实测核验旧批复用的机构网页后，发现 `source-maratha-history` 所挂 Met Museum 编号 `747584` 实为 1902 年法国花卉版画（*Roses, pl. 6*），已从 `geo-maratha-raigad` 移除该误链引用（保留 Gordon 1993 与 UNESCO 1739/1739-005 三项核验来源）；发现 `source-joseon-history`（NMK 馆藏 519684）仅记李成桂据开京建国（1392）而不含 1394 年迁汉城或 1897 年大韩帝国，发现 `source-numidia-history`（Larousse *Numides*）记马西尼萨前 203 年据锡尔塔并止于前 105 年而不含前 46 年朱巴一世，故补入经 Crossref 核验的 Hwang (2017) 与 Law (*CHA* Vol. 2, 1979) 学术 DOI 并将 NMK、Larousse、SAHO 与 INAH 的 `locator` 严格收窄至实测网页实际记载范围。

### 2. 全量 26 条世界政权点位核验明细表

| 快照 ID | 政权 / 地点 | 坐标变化（旧 → 新） | 适用年代变化（旧 → 新） | 角色 / 精度 | 替换后核心来源 |
| --- | --- | --- | --- | --- | --- |
| `geo-almohad-tinmel` | 穆瓦希德 · Tinmel | `30.9800, -8.2300` → `30.9848, -8.2284` | `1130—1147`（不变） | `political-center` / `approximate` | Met TOAH; UNESCO TL 452; OSM rel 7122105 |
| `geo-almohad-marrakesh` | 穆瓦希德 · Marrakesh | `31.6295, -7.9811` → `31.6314, -7.9867` | `1147—1269`（不变） | `capital` / `approximate` | Met TOAH; UNESCO 331-001 |
| `geo-ashikaga-kyoto` | 足利幕府 · Kyoto | `35.0116, 135.7681` → `35.0395, 135.7295` | `1336—1573`（不变） | `political-center` / `approximate` | Met TOAH; UNESCO 688-013 (Rokuon-ji) |
| `geo-chimu-chan-chan` | 奇穆 · Chan Chan | `-8.1060, -79.0740` → `-8.1078, -79.0747` | `1000(c)—1470(c)`（不变） | `capital` / `approximate` | Met Golden Kingdoms; UNESCO 366 |
| `geo-joseon-gaegyeong` | 朝鲜 · Gaegyeong | `37.9708, 126.5544` → `37.9718, 126.5565` | `1392—1394`（不变） | `capital` / `approximate` | NMK 519684; Hwang 2017; UNESCO 1278rev-003 (Namdae Gate) |
| `geo-joseon-hanseong` | 朝鲜 · Hanseong | `37.5665, 126.9780` → `37.5789, 126.9911` | `1394—1897`（不变） | `capital` / `approximate` | Hwang 2017; UNESCO 816 (Changdeokgung) |
| `geo-khwarazmian-gurganj` | 花剌子模 · Gurganj | `42.3272, 59.1544` → `42.3053, 59.1417` | `1097—1212`（不变） | `capital` / `approximate` | Iranica (Bosworth); UNESCO 1199-001 |
| `geo-khwarazmian-samarkand` | 花剌子模 · Samarkand | `39.6542, 66.9597` → `39.6667, 66.9833` | `1212—1220`（不变） | `capital` / `approximate` | Iranica (Bosworth); UNESCO 603rev-001 (Afrosiab) |
| `geo-khwarazmian-tabriz` | 花剌子模 · Tabriz | `38.0800, 46.2919` → `38.0814, 46.2931` | `1225—1231`（不变） | `political-center` / `approximate` | Iranica (Bosworth); UNESCO 1346-001 |
| `geo-kilwa-kisiwani` | 基尔瓦 · Kilwa Kisiwani | `-8.9578, 39.5228`（一致） | `1000(c)—1505`（不变） | `capital` / `approximate` | UNESCO doc 7787; UNESCO 144-001 |
| `geo-kush-napata` | 库施 · Napata | `18.5362, 31.8389` → `18.5370, 31.8280` | `-760(c)—-250(c)`（不变） | `political-center` / `approximate` | Met TOAH; UNESCO 1073-001 (Gebel Barkal) |
| `geo-kush-meroe` | 库施 · Meroe | `16.9378, 33.7483` → `16.9333, 33.7167` | `-250(c)—350(c)`（不变） | `capital` / `approximate` | Met TOAH; Oxford RE; UNESCO 1336-001 (Town Site) |
| `geo-maratha-raigad` | 马拉塔 · Raigad | `18.2350, 73.4403` → `18.2361, 73.4444` | `1674—1700` → **`1674—1689`** | `capital` / `approximate` | Gordon 1993; UNESCO 1739-005 |
| `geo-maratha-pune` | 马拉塔 · Pune | `18.5204, 73.8567` → `18.5194, 73.8553` | `1708—1818` → **`1720—1818`** | `political-center` / `approximate` | Gordon 1993; OSM way 1145089204 (Shaniwar Wada); GeoNames 1259229 |
| `geo-ndebele-bulawayo` | 北恩德贝莱 · Bulawayo | `-20.1500, 28.5800` → `-20.3394, 28.6530` | `1840(c)—1893`（不变） | `representative-center` / `regional` | SAHO; Gaffney et al. 2005; OSM node 4618726589 (Old Bulawayo) |
| `geo-numidia-cirta` | 努米底亚 · Cirta | `36.3650, 6.6147` → `36.3682, 6.6126` | `-202(c)—-46`（不变） | `capital` / `approximate` | Larousse; Law (CHA v2, 1979); Pleiades 305064 (DARE Location); GeoNames 2501152 |
| `geo-purepecha-patzcuaro` | 普雷佩查 · Patzcuaro | `19.5130, -101.6090` → `19.5132, -101.6100` | `1325(c)—1450(c)`（不变） | `political-center` / `approximate` | INAH; Pollard 2008; GeoNames 3993179 |
| `geo-purepecha-tzintzuntzan` | 普雷佩查 · Tzintzuntzan | `19.6280, -101.5780` → `19.6232, -101.5734` | `1450(c)—1530`（不变） | `capital` / `approximate` | INAH; Pollard 2008; OSM way 26797083 (Las Yácatas) |
| `geo-qara-khitai-balasagun` | 西辽 · Balasagun | `42.7460, 75.2500` → `42.7467, 75.2503` | `1134(c)—1218`（不变） | `representative-center` / `approximate` | Iranica (Vásáry); Biran 2020; UNESCO 1442-009 |
| `geo-ryukyu-shuri` | 琉球 · Shuri | `26.2170, 127.7195` → `26.2170, 127.7194` | `1429—1879`（不变） | `capital` / `approximate` | Shurijo Park; UNESCO 972-007; OSM node 4828423125 |
| `geo-samanid-samarkand` | 萨曼 · Samarkand | `39.6542, 66.9597` → `39.6667, 66.9833` | `819—892`（不变） | `political-center` / `approximate` | Iranica; UNESCO 603rev-001 (Afrosiab) |
| `geo-samanid-bukhara` | 萨曼 · Bukhara | `39.7747, 64.4286`（一致） | `892—999`（不变） | `capital` / `approximate` | Iranica; UNESCO 602 |
| `geo-unified-silla-gyeongju` | 统一新罗 · Gyeongju | `35.8562, 129.2247` → `35.8300, 129.2200` | `668—935`（不变） | `capital` / `approximate` | Met; UNESCO 976-002 (Wolseong Belt) |
| `geo-vijayanagara-hampi` | 毗奢耶那伽罗 · Hampi | `15.3350, 76.4600` → `15.3144, 76.4717` | `1336—1565`（不变） | `capital` / `approximate` | Karnataka Govt; Stein 1989; UNESCO 241 |
| `geo-vijayanagara-penukonda` | 毗奢耶那伽罗 · Penukonda | `14.0833, 77.5833` → `14.0847, 77.5967` | `1565—1646` → **`1565—1592`** | `capital` / `approximate` | Stein 1989; Karnataka Govt; OSM node 245626213; GeoNames 1259905 |
| `geo-zulu-ulundi` | 祖鲁 · Ulundi | `-28.3352, 31.4162` → `-28.3237, 31.4634` | `1816—1879`（不变） | `representative-center` / `regional` | SAHO; Fowler & van Schalkwyk 2025; GeoNames 968027 (oNdini) |

---

## 二、中国关键迁都分期精修与留白补全明细

### 1. 既有点位年代校订（5 条）

| 快照 ID | 政权 / 地点 | 年代校订（旧 → 新） | 史料依据与留白处理 |
| --- | --- | --- | --- |
| `geo-han-zhao-pingyang` | 汉赵 · 平阳 | `304—318` → **`309—318`** | 《晋书·卷一百一·刘元海》《资治通鉴·卷八十七》：永嘉三年（河瑞元年，309）正月自蒲子徙都平阳；`304—308` 年左国城/离石/蒲子早期流动期诚实留白 |
| `geo-former-qin-changan` | 前秦 · 长安 | `351—394` → **`351—385`** | 《晋书·卷一百一十二/一百一十四》《资治通鉴·卷一百六》：351 年苻健置百官于长安，385 年五月慕容冲攻长安、苻坚奔五将山，六月西燕入据长安；`386—394` 年苻丕晋阳与苻登南安残部期留白，彻底消除 `386—394` 年前秦—后秦长安重叠 |
| `geo-later-qin-changan` | 后秦 · 长安 | `384—417` → **`386—417`** | 《晋书·卷一百一十六/一百一十九》《资治通鉴·卷一百六》：太元十一年（建初元年，386）姚苌入据长安即皇帝位，417 年刘裕克长安出降；`384—385` 年北地起兵期诚实留白 |
| `geo-later-zhao-xiangguo` | 后赵 · 襄国 | `319—334` → **`319—335; 350—351`** | 《资治通鉴·卷九十五/九十八/九十九》：335 年九月石虎迁邺（迁都年按闭区间保留两地），350 年三月石祗复于襄国称帝至 351 年四月遇弑 |
| `geo-northern-liang-zhangye` | 北凉 · 张掖 | `398—411` → **`398—412`** | 《晋书·卷一百二十九》《资治通鉴·卷一百一十六》：义熙八年（412）沮渠蒙逊自张掖迁都姑臧，按闭区间口径保留迁都年 `412` |

### 2. 新增迁都后关键阶段点位（5 条，全部一步达成全引用定位）

| 快照 ID | 政权 / 地点 | 适用年代 | 角色 / 精度 | 坐标与实测对象 | 核心史料依据 |
| --- | --- | --- | --- | --- | --- |
| `geo-western-jin-changan` | 西晋 · 长安 | `313—316` | `capital` / `approximate` | `34.3044, 108.8572`（UNESCO `1442-001` 未央宫遗址） | 《晋书·卷五·孝愍帝纪》；CHC v2 Ch. 4；`312` 年过渡期继续诚实留白 |
| `geo-nanzhao-yangjumie` | 南诏 · 羊苴咩城 | `779—902` | `capital` / `approximate` | `25.7011, 100.1458`（OSM `node/9883580615` 阳苴咩城遗址） | 《新唐书·卷二百二十二上/中》《资治通鉴·卷二百二十六》；Hayashi 1999；南诏地理年份覆盖达 `100%` |
| `geo-jin-caizhou` | 金 · 蔡州 | `1233—1234` | `political-center` / `regional` | `33.0059, 114.3434`（OSM `node/244081674` Runan / 古蔡州城址） | 《金史·卷十八·哀宗本纪下》；CHC v6 Ch. 3；金朝地理年份覆盖达 `100%` |
| `geo-later-zhao-yecheng` | 后赵 · 邺城 | `335—350` | `capital` / `approximate` | `36.2883, 114.4142`（OSM `way/587955769` 邺城博物馆遗址区） | 《晋书·卷一百六》《资治通鉴·卷九十五/九十八》；CHC v2 Ch. 6；后赵地理年份覆盖达 `100%` |
| `geo-northern-liang-guzang` | 北凉 · 姑臧 | `412—439` | `capital` / `approximate` | `37.9277838, 102.6348615`（OSM `node/244082207` 武威历史城心） | 《晋书·卷一百二十九》《资治通鉴·卷一百一十六》《魏书·卷九十九》；`397` 年早期建康段继续诚实留白 |

---

## 三、证据门禁收紧与年份覆盖变化核对

[`scripts/check-source-evidence.ts`](../scripts/check-source-evidence.ts) 非回归预算同步收紧如下：

| 维度 | 收紧前上限 | 收紧后上限 | 净变化 | 备注 |
| --- | ---: | ---: | ---: | --- |
| `geographicSnapshots`（无定位） | `0` | **`0`** | `0` | 全库 254 条地理快照持续保持零无定位 |
| `geographicSnapshots`（部分定位） | `26` | **`0`** | **`-26`** | **全库 254 条地理快照（105 条中国 + 149 条世界）100% 全引用已定位** |
| `regions` / `reignVacancies` / `relationships` / `events` | `0` | `0` | `0` | 持续保持零无定位 |

覆盖报告中如实记录地理未知年份的政权数由 `42` 增至 **`43`**（净 `+1`）：金（`1234 → []`）、南诏（`780—902 → []`）与后赵（`335—351 → []`）3 个政权实现 100% 年份覆盖（`-3`），同时汉赵（`304—308`）、前秦（`386—394`）、后秦（`384—385`）与毗奢耶那伽罗（`1593—1646`）4 个政权因停止照抄存续期外推而如实显露未知期（`+4`）；西晋（`312—316 → 312`）与北凉（`397, 412—439 → 397`）的未知区间显著收窄，马拉塔（`1701—1707 → 1690—1719`）如实反映赖加德陷落后与浦那佩什瓦兴起前的过渡期。

# 阶段 6 · 数据证据治理收口（一）：地区/空位无定位清零、33 条世界点位闭环与桑海勘误审查记录

本文件记录阶段 6 五大全球覆盖扩充优先级收口后的第一批全库数据证据治理工作，履行 [`ROADMAP.md`](../ROADMAP.md)“持续收紧来源定位预算与核查历史遗留点位”目标与 [`docs/data-contract.md`](./data-contract.md) 第 5、6、7 节口径约束。本批工作全部基于实测核验的 Crossref / 出版社目录学术 DOI（57 项新增唯一学术文献，全部排除书评与短讯，另复用既有 `source-cambridge-ancient-china` 等条目）、UNESCO World Heritage Centre Open Data 官方坐标（11 处遗产地，20 项机构/坐标来源）及 OSM / GeoNames 实测对象（22 项坐标来源），共新增 `99` 项来源（总来源由 `577` 增至 `676`，零悬空未使用来源），实现以下三项闭环：

1. **`regions`（`12 → 0`）与 `reignVacancies`（`11 → 0`）无定位预算双清零**，同步完成 11 条既有 `reignVacancies` 历史空位语义审计（保留 5 条有来源支撑的真实空位/间歇期，迁出 6 条将“无文字/资料缺口”误写成空位的早期伪空位记录）；
2. **全部 33 条世界政权既有无定位地理快照一次性闭环**（`geographicSnapshots` 无定位由 `58 → 25`，剩余 25 条全部为中国历史点位；部分定位预算维持 `54`，零新增 `partial` 债；全部引用已定位由 `136 → 169`），同步纠正多处重大坐标偏差与适用年代失真；
3. **桑海帝国（`polity-songhai-empire`）既有史实勘误与来源定位收口**，将末代君主由误记的「阿斯基亚·伊沙克三世」统一勘误为「阿斯基亚·伊沙克二世（Askia Ishaq II）」，补齐被漏记的「阿斯基亚·伊斯梅尔（1537—1539）」并校正「阿斯基亚·伊沙克一世（1539—1549）」，同步收紧 `entities`（`102 → 101`）、`persons`（`1067 → 1060`）与 `reigns`（`1103 → 1096`）无定位预算。

---

## 一、12 个既有历史地区来源定位清零（`regions: 12 → 0`）

既有 14 个历史地区中，前序批次新增的 `region-central-africa` 与 `region-oceania` 已具备可核查学术 `locator`，其余 12 个地区长期仅挂载无定位通用百科条目。本批逐条升级为经实测核验的权威区域通史专著/剑桥或牛津百科条目并按实测目录补齐章节页码定位：

| 地区 ID | 地区名称 | 升级后的实测核验来源（含 DOI）与定位摘要 |
| --- | --- | --- |
| `region-east-asia` | 东亚 | Holcombe 2025 (`10.1017/9781009504829`, Intro & Ch. 1–6); Holcombe 2015 (`10.1017/cbo9781139059251.017`, Ch. 15 pp. 407–434) |
| `region-china` | 中国历史范围 | Loewe & Shaughnessy 1999 (`10.1017/CHOL9780521470308`, Intro pp. 1–36，复用已有来源); Mote 1999 (`10.2307/j.ctv1cbn3m5`, Preface & Parts I–V); Ebrey 2022 (`10.1017/9781009151436`, Ch. 1–10) |
| `region-south-asia` | 南亚 | Kulke & Rothermund 2016 (`10.4324/9781315628806`, Ch. 2–5); Asher & Talbot 2006 (`10.1017/cbo9780511808586`, Ch. 2–8) |
| `region-southeast-asia` | 东南亚 | Tarling 1993 (`10.1017/chol9780521355056`, Ch. 3–4 & Ch. 7); Lieberman 2003 (`10.1017/cbo9780511512087`, Ch. 1–4) |
| `region-central-asia` | 中亚 | Soucek 2000 (`10.1017/cbo9780511991523`, Intro & Ch. 1–12); Subtelny 2007 (`10.1163/ej.9789004160316.i-422`, Intro & Ch. 1) |
| `region-west-asia` | 西亚 | Kuhrt 2020 (`10.4324/9780203436257`, Intro & Ch. 2–13); Robinson 2010 (`10.1017/chol9780521838238`, Intro pp. 1–16 & Part II) |
| `region-europe` | 欧洲 | Wickham 2020 (`10.12987/9780300222210`, Ch. 1–12); McKitterick 1995 (`10.1017/chol9780521362924`, Parts I–II) |
| `region-north-africa` | 北非 | Shaw 2000 (`10.1093/oso/9780198150343.001.0001`, Ch. 1 & 5–14); Abun-Nasr 1987 (`10.1017/CBO9780511608100`, Ch. 1–5) |
| `region-west-africa` | 西非 | Gomez 2019 (`10.23943/princeton/9780691196824.001.0001`, Prologue & Parts I–IV); Oxford RE Ghana (`10.1093/acrefore/9780190277734.013.396`) |
| `region-americas` | 美洲 | Adams & MacLeod 2000 (`10.1017/chol9780521351652`, Ch. 5–6, Ch. 8 & Ch. 11); Salomon & Schwartz 1999 (`10.1017/chol9780521630757`, Ch. 5–6 & Ch. 10) |
| `region-east-africa` | 东非 | Oxford RE Meroe & Aksum (`10.1093/acrefore/9780190277734.013.1083`); Oxford RE Medieval Ethiopia (`10.1093/acrefore/9780190277734.013.1082`); Wynne-Jones & LaViolette 2017 (`10.4324/9781315691459`, Ch. 1 pp. 1–14) |
| `region-southern-africa` | 南部非洲 | Huffman 2000 (`10.2307/3858043`, pp. 14–29); Hamilton et al. 2009 (`10.1017/chol9780521517942`, Ch. 1–6) |

`SOURCE_EVIDENCE_BUDGET.regions` 已由 `12` 收紧至 `0`，14 个地区全部实现 `allSourceRefsLocated`。

---

## 二、11 条既有 `reignVacancies` 语义审计与定位清零（`reignVacancies: 11 → 0`）

依据 [`docs/data-contract.md`](./data-contract.md) 第 5 节：

> `reignVacancies` 只记录有来源明确支持的无在位统治者时段，不能与任期或同政权的其他空位重叠。没有任期且没有空位记录的年份表示“资料尚未校订”，不得推断为历史上的空位。

全量审计结果显示，原 12 条 `reignVacancies` 中除已定位的西周「共和行政」（`vacancy-cn-western-zhou-gonghe`，前 841—前 828 年）外，其余 11 条世界政权无定位空位记录中，**5 条属于有充分史料支撑的真实历史空位/间歇期**，**6 条属于早期将“无文字/文献缺失/抽样未录”误写成空位的伪空位记录**。

### 1. 保留并补齐学术 DOI 与精确 `locator` 的 5 条真实空位/间歇期

| 空位 ID | 政权 | 区间 | 审计结论与实测核验出处 |
| --- | --- | --- | --- |
| `vacancy-frankish-738-742` | 法兰克王国 | `738—742` | **保留（`high`）**：737 年墨洛温国王狄乌德里克四世去世后，宫相查理·马特及其子不立新王直至 743 年立希尔德里克三世，738—742 年为完整无王年。据 Wood 2014 (`10.4324/9781315836539`, Ch. 16) 与 Fouracre 2016 (`10.4324/9781315845647`, Ch. 6 & Conclusion)。 |
| `vacancy-fatimid-interregnum-1131` | 法蒂玛王朝 | `1131` | **保留（`high`）**：1130 年 10 月哈里发阿米尔遇刺无子，堂弟哈菲兹先任摄政旋被维齐尔库泰法特监禁并宣称改奉十二伊玛目派隐遁伊玛目，直至 1132 年初哈菲兹复位自立称哈里发，1131 年全年无在位法蒂玛哈里发。据 Stern 1951 (`10.2307/1579511`, pp. 193–255)、Daftary 2007 (`10.1017/cbo9780511497551`, Ch. 4 *Mustaʿlian Ismāʿīlism*) 与 Brett 2017 (`10.1515/9781474421515`, Ch. 11 *The Final Failure*)。 |
| `vacancy-ottoman-interregnum` | 奥斯曼帝国 | `1403—1412` | **保留（`high`）**：1402 年 7 月安卡拉之战巴耶济德一世被俘后进入奥斯曼大空位期（Fetret Devri），诸皇子内战至 1413 年 7 月穆罕默德一世统一，1403—1412 年为完整无统一苏丹年。据 Kastritsis 2007 (`10.1163/ej.9789004158368.i-250`, Intro & Ch. 1–5 pp. 1–194) 与 Imber 2009 (`10.1007/978-1-137-01406-1`, Ch. 1 *Chronology: The Ottoman Emirate: civil war and recovery, 1402–1451*)。 |
| `vacancy-mughal-sur-interregnum` | 莫卧儿帝国 | `1541—1554` | **保留（`high`）**：1540 年卡瑙季战败后胡马雍流亡波斯，舍尔沙及其继承人建立苏尔王朝统治北印度，直至 1555 年 7 月胡马雍复归德里，1541—1554 年为莫卧儿王位完整失位/间歇年。据 Richards 1993 (`10.1017/cbo9780511584060`, Ch. 1 *Conquest and stability*) 与 Asher & Talbot 2006 (`10.1017/cbo9780511808586`, Ch. 5 *Sixteenth-century north India: empire reformulated*)。 |
| `vacancy-hre-1741` | 神圣罗马帝国 | `1741` | **保留（`high`）**：1740 年 10 月 20 日查理六世逝世至 1742 年 1 月 24 日巴伐利亚选帝侯查理七世当选加冕之间，1741 年全年帝位明确空缺。据 Whaley 2011 (`10.1093/acprof:oso/9780199693078.001.0001`, Part IV, Ch. 39 & Ch. 41) 与 Wilson 2016 (`10.4159/9780674915909`, Ch. 7 *Kingship*, Appendix 1 & Chronology)。 |

审计后全库共保留 `6` 条高证据 `reignVacancies`（累计 `45` 个明确空位政权年：`14 + 5 + 1 + 10 + 14 + 1 = 45`），全部 6 条均已定位，`SOURCE_EVIDENCE_BUDGET.reignVacancies` 收紧至 `0`。

### 2. 按契约迁出 `reignVacancies` 的 6 条早期伪空位记录

| 原空位 ID | 政权 | 原区间 | 迁出原因与替代诚实披露 |
| --- | --- | --- | --- |
| `vacancy-great-zimbabwe-named-succession-gap` | 大津巴布韦王国 | `1220—1450` | **违背契约**：大津巴布韦无原生文字记载，缺乏可核查具名王表并非“231 年无人统治”。已迁出 `reignVacancies`，全期 `231` 年诚实显示为「资料尚未校订（`unknown`）」，并保留 `coverage-review.json` 中 `rulerDetails: reviewed-unavailable` 审查结论与实体 `chronologyNote` 说明。 |
| `vacancy-teotihuacan-named-succession-gap` | 特奥蒂瓦坎 | `150—550` | **违背契约**：特奥蒂瓦坎缺乏可释读的连续王名碑铭，学界对神圣王权与集体议事治理模式仍有讨论，绝非“401 年王位空缺”。已迁出 `reignVacancies`，全期 `401` 年诚实显示为「资料尚未校订（`unknown`）」，并保留 `coverage-review.json` 中 `rulerDetails: reviewed-unavailable`。 |
| `vacancy-ethiopian-1413-1434-gap` | 埃塞俄比亚帝国 | `1414—1433` | **史实错误**：1413—1434 年间所罗门王朝存在连续在位君主（特沃德罗斯一世、叶沙克一世、安德烈亚斯、塔克拉·马里亚姆、萨尔韦·伊亚苏斯、阿姆达·伊亚苏斯等），仅因本库早期抽样王表未逐一录入，绝非历史空位。已迁出 `reignVacancies`，并在实体 `chronologyNote` 说明抽样留白语义。 |
| `vacancy-mali-mid-15th-century-gap` | 马里帝国 | `1441—1459` | **资料缺口非空位**：马里帝国 15 世纪中叶阿拉伯文献与口传谱系记载稀疏，但马里王统并未中断。已迁出 `reignVacancies`，该段留作「资料尚未校订」。 |
| `vacancy-mali-late-16th-century-gap` | 马里帝国 | `1560—1589` | **资料缺口非空位**：16 世纪后期马里虽已式微，仍有马哈茂德四世等曼萨见于《廷巴克图编年史》，并非无主空位。已迁出 `reignVacancies`，并在实体 `chronologyNote` 明确交代资料稀疏边界。 |
| `vacancy-toltec-mid-11th-century-gap` | 托尔特克 | `984—1121` | **文献传说分歧非空位**：托尔特克中期王表在西班牙征服后编年史（如《库奥蒂特兰编年史》）中存在高度分歧与神话化叙述，但并非 138 年无君空位。已迁出 `reignVacancies`，留作「资料尚未校订」并在 `chronologyNote` 说明。 |

---

## 三、33 条世界政权既有点位证据闭环（`geographicSnapshots` 无定位 `58 → 25`）

本批逐条核查 `coverage-report.json` 中全部 33 条尚无任何 `locator` 的世界政权历史点位，补齐历史地点学术文献定位（Crossref / 出版社目录实测 DOI、UNESCO WHC 官方遗产说明）与现代坐标对象（UNESCO WHC Open Data `/maps/` 官方坐标、OSM 实测节点/面/关系或 GeoNames RDF 实测要素），确保 33 条全部一步进入「全部引用已定位（`allSourceRefsLocated`）」，不产生任何新的 `partial` 债；同步更新 [`src/data/source/reviews/geography-locator-evidence-review.json`](../src/data/source/reviews/geography-locator-evidence-review.json)（100 条基线记录现为 `75` 条 `verified`、`25` 条 `pending-evidence`，剩余 `25` 条全部为中国历史点位）。

### 1. 重大坐标偏差与适用年代失真纠正汇总

本次逐条实测核验共纠正 **12 处重大坐标或适用年代错误**（另有精度或站点坐标细化若干）：

1. **卡涅姆-博尔努 · 恩加扎尔加穆（`geo-kanem-bornu-ngazargamu`）**：
   - **坐标纠偏（>200 km）**：旧坐标 `12.6847, 14.2039` 误落在乍得湖东侧偏东逾 200 公里处；现据 OSM relation `3698627`（今尼日利亚约贝州 `Degaltura` 选区，包含科马杜古约贝河流域比尔尼·恩加扎尔加穆砖城遗址）修正为 `13.0111, 12.2839`，并将 `positionPrecision` 由 `approximate` 诚实调降为 `regional`。
   - **年代纠偏**：旧区间 `1380(circa)—1893(exact)` 将建城前近百年与焚毁后近百年全部错归该城；据 Bivar & Shinnie (1962) 与 Dewière (2017)，麦·阿里·加吉于约 `1472` 年建比尔尼·恩加扎尔加穆，至 `1808` 年富拉尼圣战军攻陷废弃（此后博尔努迁治库卡瓦），适用期修正为 `1472(circa)—1808(exact)`。
2. **占婆 · 毗阇耶（`geo-champa-vijaya`）**：
   - **坐标纠偏（~22 km）**：旧坐标 `13.782, 109.219` 落在现代海滨城市归仁（Quy Nhơn），偏离古都城址约 22 公里；现改为实测 OSM way `252581205`（平定省安仁市社图磐城 / 皇帝城 `Thành Hoàng Đế / Đồ Bàn` 遗址核心，`13.9265, 109.0710`），依据 Southworth (2022) 与 Vickery (2011)。
3. **第一保加利亚帝国 · 普雷斯拉夫（`geo-first-bulgarian-preslav`）**：
   - **年代纠偏**：旧终点 `1018` 错误延续至帝国灭亡；971 年拜占庭皇帝约翰一世攻占普雷斯拉夫，此后 972—1018 年撒母耳政权活动中心西移普雷斯帕与奥赫里德（暂留未知不虚构），适用期修正为 `893—971`（Fine 1991；Curta 2006），坐标锚定 OSM way `194280459`（大普雷斯拉夫统治者大教堂遗址 `43.1465, 26.8136`）。
4. **法蒂玛王朝 · 马赫迪耶与曼苏里亚（`geo-fatimid-mahdia`, `geo-fatimid-mansuriya`）**：
   - **年代纠偏**：马赫迪耶旧区间 `909—947` 将 909—920 年凯鲁万拉卡达（Raqqada）早期驻跸期混入马赫迪耶；据 Halm (1996) 与 Brett (2017)，马赫迪于 `921` 年 2 月迁入马赫迪耶，曼苏尔于 `948` 年迁都曼苏里亚，适用期修正为 `921—948`（909—920 诚实留空）。
   - **坐标细化**：曼苏里亚由凯鲁万老城中心微调至南郊萨布拉片区（OSM node `2105795919`，`35.6574, 10.0901`；Cressier & Rammah 2006；Halm 1996）。
5. **卡斯蒂利亚 · 布尔戈斯与托莱多（`geo-castile-burgos`, `geo-castile-toledo`）**：
   - **年代纠偏**：旧交接年误作 `1087`；阿方索六世于 `1085` 年 5 月收复托莱多并确立为王城（O'Callaghan 2013；Barton 2004），修正为布尔戈斯 `1037—1085`（GeoNames `3127461`）、托莱多 `1085—1230`（UNESCO Ref. `379` 官方坐标 `39.8569, -4.0244`）。
6. **莫卧儿 · 阿格拉、拉合尔与德里（`geo-mughal-agra`, `geo-mughal-lahore`, `geo-mughal-delhi`）**：
   - **阿格拉排除苏尔间歇期**：旧区间 `1526—1570` 未剔除 `1541—1554` 苏尔王朝空位期，且终点与法泰赫普尔西格里/沙贾汗纳巴德交接略偏；现按 Richards (1993) 修正为三段 `1526—1540`、`1555—1571`、`1598—1648`，坐标锚定阿格拉红堡（UNESCO Ref. `251`，`27.1798, 78.0215`）。
   - **拉合尔与德里坐标纠偏**：拉合尔由南郊现代市区（偏离 ~8.5 km）修正至拉合尔古堡（UNESCO Ref. `171`，`31.5884, 74.3154`），适用期延至 `1585—1598`；德里由新德里现代中心（偏离 ~5.6 km）修正至沙贾汗纳巴德红堡（UNESCO Ref. `231`，`28.6556, 77.2408`），并联合 Richards (1993) 与 Blake (1991) 支撑 1648—1857 年全期。
7. **穆塔帕 · 兹翁贡贝（`geo-mutapa-zvongombe`）**：
   - **坐标与年代纠偏**：旧坐标 `-16.5, 31.2` 为粗估整数位且偏北约 23 km；现改用 GeoNames `894460`（津巴布韦 Centenary，`-16.7229, 31.1146`，遗址以西约 10 km 区域锚点）并将 `positionPrecision` 调整为 `regional`。旧区间 `1430(circa)—1760(circa)` 过度延伸至 18 世纪后期，据 Pwiti (2004) 与 Pikirayi & Pwiti (1999) 考古断代，兹翁贡贝作为早期穆塔帕核心聚落主要活跃于 15—16 世纪，修正为 `1430(circa)—1600(circa)`（1601—1760 后期赞比西低地迁徙中心诚实留白）。
8. **塞尔柱帝国五处都城/中心（`geo-seljuk-nishapur`, `ray`, `isfahan`, `merv`, `hamadan`）**：
   - 据 Peacock (2015) 与 Bosworth (1968) 重校全序列分段：内沙布尔 `1038—1043`（图赫里勒 1038 年 5 月入城，1037 年诚实留白）、雷伊 `1043—1073`、伊斯法罕 `1073—1118`（UNESCO Ref. `1397` 伊斯法罕聚礼清真寺 `32.6697, 51.6853`）、梅尔夫 `1118—1157`（UNESCO Ref. `886` 古梅尔夫 `37.6648, 62.1749`）、哈马丹 `1118—1194`（反映 1118 年后西部伊拉克塞尔柱与东部桑贾尔双中心格局，而非 1158 年才开始）。
9. **其余精度与遗址级坐标统一实测对齐**：
   - 普利斯卡（`681(circa)—893`，OSM way `370028066`）、贝格拉姆（`50(circa)—230(circa)`，`regional → approximate`，OSM node `10920136479`）、华氏城孔雀/笈多（孔雀 `-322(circa)—-185`，锚定库姆拉尔遗址 OSM way `387137623`）、满者伯夷特罗乌兰（`1293—1527(circa)`，GeoNames `1623224`）、马里尼亚尼（`1235(circa)—1610`，OSM node `3095123995`）、奥斯曼瑟于特（`1299(circa)—1326`，OSM relation `1238966`）；
   - 伦敦（UNESCO Ref. `426` / OSM relation `1567699` 威斯敏斯特宫）、温彻斯特（OSM node `1610961669`）、法兰克与神圣罗马亚琛（UNESCO Ref. `3` 亚琛主教座堂）、基辅（UNESCO Ref. `527` 圣索菲亚大教堂）、莱昂（GeoNames `3118532`）、哈拉和林（UNESCO Ref. `1081` 鄂尔浑河谷 / OSM way `245259484`）、桑海加奥（UNESCO Ref. `1139` 阿斯基亚陵）、帖木儿赫拉特（GeoNames `1140026`）、托尔特克图拉（OSM way `27120537`）。

### 2. 全量 33 条世界点位修订明细表

| 快照 ID | 地点 | 坐标变化（旧 → 新） | 适用年代变化（旧 → 新） | 角色 / 精度 | 主要核验来源 |
| --- | --- | --- | --- | --- | --- |
| `geo-castile-burgos` | Burgos | `42.3439, -3.6969` → `42.3411, -3.7018` | `1037—1087` → `1037—1085` | `capital` / `approximate` | O'Callaghan 2013; Barton 2004; GeoNames 3127461 |
| `geo-castile-toledo` | Toledo | `39.8628, -4.0273` → `39.8569, -4.0244` | `1087—1230` → `1085—1230` | `capital` / `approximate` | O'Callaghan 2013; UNESCO Ref. 379 |
| `geo-champa-vijaya` | Vijaya | `13.7820, 109.2190` → `13.9265, 109.0710` | `1000(c)—1471`（不变） | `capital` / `approximate` | Southworth 2022; Vickery 2011; OSM way 252581205 |
| `geo-england-london` | London | `51.5074, -0.1278` → `51.4994, -0.1245` | `1066—1649; 1660—1707`（不变） | `capital` / `approximate` | Palliser 2000; UNESCO Ref. 426; OSM rel 1567699 |
| `geo-england-winchester` | Winchester | `51.0632, -1.3080` → `51.0613, -1.3132` | `927—1065`（不变） | `political-center` / `approximate` | Barlow, Biddle et al. 2022; Palliser 2000; OSM node 1610961669 |
| `geo-fatimid-mahdia` | Mahdia | `35.5047, 11.0622`（不变） | `909—947` → `921—948` | `capital` / `approximate` | Halm 1996; Brett 2017; GeoNames 2473572 |
| `geo-fatimid-mansuriya` | Mansuriya | `35.6714, 10.0990` → `35.6574, 10.0901` | `948—972`（不变） | `capital` / `approximate` | Cressier & Rammah 2006; Halm 1996; OSM node 2105795919 |
| `geo-first-bulgarian-pliska` | Pliska | `43.3833, 27.1333` → `43.3986, 27.1390` | `681—893` → `681(c)—893` | `capital` / `approximate` | Curta 2006; Fine 1991; OSM way 370028066 |
| `geo-first-bulgarian-preslav` | Preslav | `43.1472, 26.8142` → `43.1465, 26.8136` | `893—1018` → `893—971` | `capital` / `approximate` | Curta 2006; Fine 1991; OSM way 194280459 |
| `geo-frankish-aachen` | Aachen | `50.7753, 6.0839` → `50.7747, 6.0839` | `794—843`（不变） | `representative-center` / `approximate` | McKitterick 2008; UNESCO Ref. 3 |
| `geo-gupta-pataliputra` | Pataliputra | `25.5941, 85.1376` → `25.5991, 85.1847` | `320(c)—550(c)`（不变） | `representative-center` / `approximate` | Kulke & Rothermund 2016; OSM way 387137623 |
| `geo-hre-aachen` | Aachen | `50.7753, 6.0839` → `50.7747, 6.0839` | `962—1024`（不变） | `representative-center` / `approximate` | Reuter 2014; Wilson 2016; UNESCO Ref. 3 |
| `geo-kanem-bornu-ngazargamu` | Ngazargamu | `12.6847, 14.2039` → `13.0111, 12.2839` | `1380(c)—1893` → `1472(c)—1808` | `capital` / `approximate → regional` | Bivar & Shinnie 1962; Dewière 2017; OSM rel 3698627 |
| `geo-kievan-rus-kiev` | Kiev | `50.4501, 30.5234` → `50.4529, 30.5143` | `882—1240`（不变） | `capital` / `approximate` | Franklin & Shepard 2014; Martin 2007; UNESCO Ref. 527 |
| `geo-kushan-begram` | Begram | `34.9667, 69.3000` → `34.9926, 69.3105` | `50—230` → `50(c)—230(c)` | `representative-center` / `regional → approximate` | Bivar (Encyclopaedia Iranica); Mehendale 2001; OSM node 10920136479 |
| `geo-leon-capital` | León | `42.5987, -5.5671` → `42.6000, -5.5703` | `910—1230`（不变） | `capital` / `approximate` | O'Callaghan 2013; Barton 2004; GeoNames 3118532 |
| `geo-majapahit-trowulan` | Trowulan | `-7.5599, 112.3800` → `-7.5609, 112.3777` | `1293—1527` → `1293—1527(c)` | `political-center` / `approximate` | Gomperts, Haag & Carey 2012; Tarling 1993; GeoNames 1623224 |
| `geo-mali-niani` | Niani | `11.3667, -8.4167` → `11.3775, -8.3849` | `1235—1610` → `1235(c)—1610` | `representative-center` / `regional` | Conrad 1994; Gomez 2019; OSM node 3095123995 |
| `geo-maurya-pataliputra` | Pataliputra | `25.5941, 85.1376` → `25.5991, 85.1847` | `-322—-185` → `-322(c)—-185` | `capital` / `approximate` | Thapar 2012; Kulke & Rothermund 2016; OSM way 387137623 |
| `geo-mongol-karakorum` | 哈拉和林 | `47.1970, 102.8250` → `47.2147, 102.8488` | `1235—1260`（不变） | `capital` / `approximate` | Bemmann & Reichert 2020; Bemmann et al. 2022; UNESCO Ref. 1081; OSM way 245259484 |
| `geo-mughal-agra` | Agra | `27.1767, 78.0081` → `27.1798, 78.0215` | `1526—1570; 1598—1647` → `1526—1540; 1555—1571; 1598—1648` | `capital` / `approximate` | Richards 1993; UNESCO Ref. 251 |
| `geo-mughal-delhi` | Delhi | `28.6139, 77.2090` → `28.6556, 77.2408` | `1648—1857`（不变） | `capital` / `approximate` | Richards 1993; Blake 1991; UNESCO Ref. 231 |
| `geo-mughal-lahore` | Lahore | `31.5204, 74.3587` → `31.5884, 74.3154` | `1585—1597` → `1585—1598` | `political-center` / `approximate` | Richards 1993; UNESCO Ref. 171 |
| `geo-mutapa-zvongombe` | Zvongombe | `-16.5000, 31.2000` → `-16.7229, 31.1146` | `1430(c)—1760(c)` → `1430(c)—1600(c)` | `political-center` / `approximate → regional` | Pwiti 2004; Pikirayi & Pwiti 1999; GeoNames 894460 |
| `geo-ottoman-sogut` | Söğüt | `40.0153, 30.1817` → `40.0156, 30.1814` | `1299—1325` → `1299(c)—1326` | `political-center` / `approximate` | Imber 2009; Lindner 2009; OSM rel 1238966 |
| `geo-seljuk-hamadan` | Hamadan | `34.7980, 48.5150` → `34.7993, 48.5152` | `1158—1194` → `1118—1194` | `political-center` / `approximate` | Peacock 2015; Bosworth 1968; OSM rel 8188090 |
| `geo-seljuk-isfahan` | Isfahan | `32.6546, 51.6680` → `32.6697, 51.6853` | `1074—1117` → `1073—1118` | `capital` / `approximate` | Peacock 2015; Bosworth 1968; UNESCO Ref. 1397 |
| `geo-seljuk-merv` | Merv | `37.6621, 62.1911` → `37.6648, 62.1749` | `1118—1157`（不变） | `political-center` / `approximate` | Peacock 2015; Bosworth 1968; UNESCO Ref. 886 |
| `geo-seljuk-nishapur` | Nishapur | `36.2141, 58.7961` → `36.2106, 58.7922` | `1037—1050` → `1038—1043` | `political-center` / `approximate` | Peacock 2015; Bosworth 1968; OSM rel 9518162 |
| `geo-seljuk-ray` | Ray | `35.5960, 51.4393` → `35.5904, 51.4367` | `1051—1073` → `1043—1073` | `political-center` / `approximate` | Peacock 2015; Bosworth 1968; OSM rel 8775293 |
| `geo-songhai-gao` | Gao | `16.2719, -0.0447` → `16.2898, -0.0446` | `1464(c)—1591`（不变） | `capital` / `approximate` | Hunwick 1999; Kaba 1981; UNESCO Ref. 1139 |
| `geo-timurid-herat` | Herat | `34.3529, 62.2040` → `34.3482, 62.1997` | `1405—1507`（不变） | `political-center` / `approximate` | Manz 2007; Subtelny 2007; GeoNames 1140026 |
| `geo-toltec-tula` | Tula | `20.0637, -99.3414` → `20.0638, -99.3411` | `900(c)—1150(c)`（不变） | `capital` / `approximate` | Healan 2012; OSM way 27120537 |

由于上述年代纠偏停止将马赫迪耶、普雷斯拉夫、莫卧儿阿格拉、穆塔帕兹翁贡贝与塞尔柱内沙布尔过度外推至无据年份，覆盖报告中如实记录未知地理年份的政权数由 `31` 增至 `36`（符合本库“宁留未知、不以单点伪造连续覆盖”的原则）。

---

## 四、桑海帝国（`polity-songhai-empire`）既有史实勘误与证据收口

审查 [`src/data/source/entities/world/polity-songhai-empire.json`](../src/data/source/entities/world/polity-songhai-empire.json) 时发现三处早期遗留史实错误，现据 Hunwick (1999)《苏丹编年史（*Taʾrīkh al-Sūdān*）》译注、Kaba (1981) 通迪比战役专论及 Gomez (2019) 统一勘误并完成全实体/人物/任期来源定位：

1. **末代君主世序勘误**：原记录误将 1588—1591 年在位、于通迪比战役迎战萨阿德远征军的末代阿斯基亚记作「阿斯基亚·伊沙克三世」（`person-songhai-askia-ishaq-iii` / `reign-songhai-askia-ishaq-iii`）。实际上阿斯基亚王朝仅有伊沙克一世（1539—1549）与伊沙克二世（1588—1591），并不存在“伊沙克三世”。现已更正为 **`person-songhai-askia-ishaq-ii` / `reign-songhai-askia-ishaq-ii`（「阿斯基亚·伊沙克二世」，Askia Ishaq II）**，全库检索确认无残留旧 ID 引用。
2. **1537—1549 年任期错位修复**：原记录将阿斯基亚·伊沙克一世误标为 `1537—1539` 年在位，遗漏了真正于 1537—1539 年在位的阿斯基亚·伊斯梅尔，导致 `1540—1548` 年被错误空缺。现新增 **`person-songhai-askia-ismail` / `reign-songhai-askia-ismail`（「阿斯基亚·伊斯梅尔」，1537—1539）**，并将 **`reign-songhai-askia-ishaq-i` 校正为 `1539—1549` 年**，同时清除原 `reign-songhai-askia-dawud` 备注中关于“前任伊沙克二世未单列”的错误描述。桑海帝国未录的短暂过渡统治者区间（1532—1536 阿斯基亚·穆罕默德·本坎、1583—1587 阿斯基亚·哈吉与穆罕默德·巴尼）诚实留作「资料尚未校订」（`unknownYears: 10`，正式统治者覆盖 `118 / 128 = 92.19%`）。
3. **实体校订说明纠错与全量定位**：清除原 `chronologyNote` 中误译的「《塔奇丁·法蒂玛》」字样，改为规范学术口径《苏丹编年史（*Taʾrīkh al-Sūdān*）》，并为 `polity-songhai-empire` 实体及全部 8 位人物、8 条任期按实测目录补齐 Hunwick (1999)（Ch. 12–17、Ch. 20–22）、Gomez (2019)（Parts III–IV、Ch. 8 & Ch. 10–13）与 Kaba (1981)（pp. 457–475）精确 `locator`。

---

## 五、预算收紧与质量门禁结果

[`scripts/check-source-evidence.ts`](../scripts/check-source-evidence.ts) 非回归预算同步收紧如下：

| 维度 | 收紧前无定位上限 | 收紧后无定位上限 | 净变化 | 备注 |
| --- | ---: | ---: | ---: | --- |
| `regions` | `12` | `0` | `-12` | **全部 14 个历史地区清零** |
| `reignVacancies` | `11` | `0` | `-11` | **全部 6 条保留空位清零（6 条伪空位已按契约迁出）** |
| `geographicSnapshots` | `58` | `25` | `-33` | **全部 33 条世界点位清零，仅余 25 条中国历史点位** |
| `geographicSnapshots (partial)` | `54` | `54` | `0` | 零新增部分定位债（全部定位由 `136 → 169`） |
| `entities` | `102` | `101` | `-1` | `polity-songhai-empire` 完成实体定位 |
| `persons` | `1067` | `1060` | `-7` | 桑海 7 位既有 + 1 位新增人物全部定位 |
| `reigns` | `1103` | `1096` | `-7` | 桑海 7 条既有 + 1 条新增任期全部定位 |

# 阶段 6 · 数据证据治理收口（七）：南亚、东南亚、东亚、非洲与美洲余下 22 个世界政权人物与任期 100% 闭环暨全库全维度零无定位终局记录

本文件记录阶段 6 第七批（终局批次）全库数据证据治理工作，承接[数据证据治理收口（四）](evidence-governance-entities-closure.md)、[数据证据治理收口（五）](evidence-governance-china-rulers-closure.md)与[数据证据治理收口（六）](evidence-governance-world-rulers-eu-mena-closure.md)，履行 [`ROADMAP.md`](../ROADMAP.md) 与 [`docs/data-contract.md`](./data-contract.md) 第 7 节来源口径约束，正式完成**全库全维度零无定位、零部分定位的 100% 证据闭环**。

本批新增 **`19`** 项经 Crossref API 实测核验的权威学术专著、百科与编年史 DOI 写入 [`src/data/source/sources/evidence-governance-world-rulers-final-closure.json`](../src/data/source/sources/evidence-governance-world-rulers-final-closure.json)，同时永久移除经在线实测确认 HTTP 404 失效、非完整王表、低阶论坛维基或无剩余引用的 **`15`** 项旧来源（删除已清零的 `src/data/source/sources/champa-kingdom.json`、`kanem-bornu-empire.json`、`toltec-state.json`，并清理 `chalukya-dynasty.json`、`delhi-sultanate.json`、`ethiopian-empire.json`、`gupta-empire.json`、`mutapa-empire.json`、`pagan-kingdom.json` 与 `sources.json` 中的退役条目）；全库总来源由 `812` 调整为 **`816`** 项（`+19 / -15`；`primary: 43`、`secondary: 273`、`tertiary: 62`、`dataset: 164`、`institutional: 274`），继续维持**全库零重复 URL**与**本批新增 19 项来源零悬空未使用条目**。

核心收口成果如下：

1. **余下 22 个世界政权共 270 位无定位人物与 281 条无定位任期 100% 全引用已定位**：
   - **南亚（含跨中亚贵霜）7 个政权（105 人物 / 115 任期）**：`polity-delhi-sultanate`（`33 / 33`）、`polity-chola-empire`（`24 / 34`）、`polity-mughal-empire`（`14 / 14`）、`polity-gupta-empire`（`11 / 11`）、`polity-maurya-empire`（`9 / 9`）、`polity-chalukya-dynasty`（`8 / 8`）、`polity-kushan-empire`（`6 / 6`）；
   - **东南亚 6 个政权（85 人物 / 85 任期）**：`polity-khmer-empire`（`35 / 35`）、`polity-ayutthaya-kingdom`（余下 `12/33` 人物与 `12/33` 任期，与同文件既有 21 位保持大城府王表口径一致，并同步补齐 `reign-ayutthaya-suea` 的 `source-thai-monarchs` 具名条目定位）、`polity-majapahit`（`11 / 11`）、`polity-pagan-kingdom`（`10 / 10`）、`polity-champa-kingdom`（`9 / 9`）、`polity-sukhothai-kingdom`（`8 / 8`）；
   - **东亚 1 个政权（15 人物 / 15 任期）**：`polity-tokugawa-shogunate`（`15 / 15`，保持既有 `source-cambridge-japan-v4-1991` / `source-cambridge-japan-v5-1989` 卷次分配并补齐 Crossref 核验章节页码定位）；
   - **非洲 5 个政权（46 人物 / 46 任期）**：`polity-mali-empire`（`22 / 22`）、`polity-ethiopian-empire`（`10 / 10`）、`polity-kanem-bornu-empire`（`5 / 5`）、`polity-mutapa-empire`（`5 / 5`）、`polity-aksumite-kingdom`（`4 / 4`）；
   - **美洲 3 个政权（19 人物 / 20 任期）**：`polity-aztec-empire`（`8 / 8`）、`polity-inca-empire`（`8 / 9`）、`polity-toltec-state`（`3 / 3`）；
   - 全部 270 位目标人物与其 281 条目标任期均保持 `sourceRefs` 严格同步，且未改动任何既有 `periods` 或 `existencePeriods` 历史口径；实体 JSON 分片保留原有局部排版格式（`polity-tokugawa-shogunate.json` 保留单行紧凑排版，`polity-ayutthaya-kingdom.json` 保留 21 条既有紧凑条目原貌，其余 20 份保留 2 空格多行排版）。
2. **全库全维度证据预算归零锁定**：[`scripts/check-source-evidence.ts`](../scripts/check-source-evidence.ts) 将 `SOURCE_EVIDENCE_BUDGET.persons` 由 `270` 收紧至 **`0`**、`SOURCE_EVIDENCE_BUDGET.reigns` 由 `281` 收紧至 **`0`**，并将 `SOURCE_EVIDENCE_PARTIAL_BUDGET` 补全至与 `SOURCE_EVIDENCE_BUDGET` 完全对等的全部 **9** 个维度；至此 `SOURCE_EVIDENCE_BUDGET` 与 `SOURCE_EVIDENCE_PARTIAL_BUDGET` 全部 9 个维度均永久锁定为 **`0`**。
3. **具名王表防回退门禁扩展**：将本批保留并经 MediaWiki API 正文逐王核验的 **`13`** 项 Wikipedia 王表来源（`source-delhi-sultanate-ruler-list`、`source-mughal-rulers`、`source-gupta-rulers`、`source-maurya-rulers`、`source-khmer-rulers`、`source-majapahit-rulers`、`source-thai-monarchs`、`source-mali-rulers`、`source-ethiopian-empire-rulers`、`source-mutapa-rulers`、`source-aksum-rulers`、`source-aztec-rulers`、`source-inca-rulers`）全部纳入 [`tests/source-evidence-rules.test.ts`](../tests/source-evidence-rules.test.ts) 的 `NAMED_ENTRY_RULER_LISTS` 具名条目门禁。

---

## 一、新增 19 项在线核验权威来源清单

全部写入 [`src/data/source/sources/evidence-governance-world-rulers-final-closure.json`](../src/data/source/sources/evidence-governance-world-rulers-final-closure.json)，零悬空未使用条目、全库零重复 URL。**核验边界说明**：对受出版社付费墙限制的专著与辞书条目，本批未直读付费墙内单页，严格仅引用 Crossref API 返回的正式章节标题与起止页码；对 Crossref 未注册单页页码的著作（`source-ricklefs-indonesia-2008` 及牛津研究百科 `source-fisher-mughal-oreah-2019`、`source-canos-donnay-mali-oreah-2019`）仅引用经 Crossref 核验的精确章名或篇名，绝不凭记忆编造页码。

| 来源 ID | 书名 / 篇名 | DOI（Crossref API 实测 200） | 核验章节/页码范围与主要用途 |
| --- | --- | --- | --- |
| `source-mahalakshmi-chola-2016` | Rakesh Mahalakshmi, *Chola (Cola) Empire*, *The Encyclopedia of Empire*, Wiley-Blackwell (2016) | `10.1002/9781118455074.wbeoe366` | pp. 1–7；中世纪朱罗帝国 24 位君主世系与太子共治传统 |
| `source-benjamin-ancient-eurasia-2018` | Craig Benjamin, *Empires of Ancient Eurasia: The First Silk Roads Era, 100 BCE – 250 CE*, CUP (2018) | `10.1017/9781316335567` | Ch. 7 (*The Kushan Empire*, pp. 176–203)；贵霜 6 位君主世系与丝路时代框架 |
| `source-fisher-mughal-oreah-2019` | Michael H. Fisher, *The Mughal Empire*, OREAH, OUP (2019) | `10.1093/acrefore/9780190277727.013.357` | 篇名级 DOI 实测核验（无单页页码）；莫卧儿 14 位皇帝全期互证 |
| `source-metcalf-modern-india-2012` | Barbara D. Metcalf & Thomas R. Metcalf, *A Concise History of Modern India*, 3rd ed., CUP (2012) | `10.1017/cbo9781139207805` | Ch. 2 (pp. 29–55)、Ch. 3 (pp. 56–91)、Ch. 4 (pp. 92–122)；1707—1857 晚期莫卧儿诸帝 |
| `source-chandler-cambodia-2018` | David Chandler, *A History of Cambodia*, 4th ed., Routledge (2018) | `10.4324/9780429495519` | Ch. 3 (pp. 35–64)、Ch. 4 (pp. 65–90)、Ch. 5 (pp. 91–118)；吴哥高棉 35 位君主分期互证 |
| `source-ricklefs-indonesia-2008` | M. C. Ricklefs, *A History of Modern Indonesia since c. 1200*, 4th ed., Bloomsbury (2008) | `10.5040/9781350394582` | Ch. 2 & Ch. 4 章节 DOI 实测核验（Crossref 无页码，不编造页码）；满者伯夷 11 位君主 |
| `source-aung-thwin-pagan-1985` | Michael Aung-Thwin, *Pagan: The Origins of Modern Burma*, Univ. of Hawaii Press (1985 / JSTOR 2019) | `10.2307/j.ctv9zck80` | *The Historical Framework* (pp. 15–29)、*The Arrangement of Political Power* (pp. 128–164)、*The Decline of Pagan* (pp. 182–199)；蒲甘 10 位君主 |
| `source-lockhart-cham-vietnam-2011` | Trần Kỳ Phương & Bruce M. Lockhart (eds.), *The Cham of Vietnam: History, Society and Art*, NUS Press (2011) | `10.2307/j.ctv1qv2rd` | Lockhart (pp. 1–53)、Momoki Shiro (pp. 120–137)、Wade (pp. 138–167)、Whitmore (pp. 168–203)；占婆 9 位君主及制蓬峨专章 |
| `source-baker-thailand-2014` | Chris Baker & Pasuk Phongpaichit, *A History of Thailand*, 3rd ed., CUP (2014) | `10.1017/cbo9781139656993` | Ch. 1 (*Before Bangkok*, pp. 1–24)；素可泰王国 8 位君主与早期泰族王权 |
| `source-canos-donnay-mali-oreah-2019` | Sirio Canós-Donnay, *The Empire of Mali*, OREAH Africa, OUP (2019) | `10.1093/acrefore/9780190277734.013.266` | 篇名级 DOI 实测核验（无单页页码）；马里帝国 22 位曼萨全期与证据边界 |
| `source-marcus-ethiopia-1994` | Harold G. Marcus, *A History of Ethiopia*, Univ. of California Press (1994) | `10.1525/9780520925427` | Ch. 2 (pp. 17–29, to 1500)、Ch. 3 (pp. 30–47, to 1769)；埃塞俄比亚 10 位所罗门—贡德尔皇帝 |
| `source-cambridge-africa-v2-1979` | J. D. Fage (ed.), *The Cambridge History of Africa, Vol. 2: From c. 500 BC to AD 1050*, CUP (1979) | `10.1017/chol9780521215923` | Ch. 4 Shinnie (*The Nilotic Sudan and Ethiopia, c. 660 BC to c. AD 600*, pp. 210–271)；严格限于公元 600 年前阿克苏姆 3 王 |
| `source-cambridge-africa-v5-1977` | John E. Flint (ed.), *The Cambridge History of Africa, Vol. 5: From c. 1790 to c. 1870*, CUP (1977) | `10.1017/chol9780521207010` | Ch. 4 Hiskett (*The nineteenth-century jihads in West Africa*, pp. 125–169)；严格用于 19 世纪末期卡涅姆-博尔努 `person-kanem-bornu-ali-dunama` |
| `source-palmer-bornu-diwan-2019` | Ahmad ibn Fartua (trans. H. R. Palmer), *History of the First Twelve Years of the Reign of Mai Idris Alooma of Bornu (1571–1583)*, Routledge (2019) | `10.4324/9780429026782` | *History of the First Twelve Years...* (pp. 8–55) 与 *Diwan of the Sultans of Bornu* (pp. 84–91)；卡涅姆-博尔努 1603 年前 4 位麦伊 |
| `source-pikirayi-zimbabwe-culture-2001` | Innocent Pikirayi, *The Zimbabwe Culture: Origins and Decline of Southern Zambezian States*, AltaMira Press (2001) | `10.5040/9798216417873` | Ch. 5 (pp. 123–156)、Ch. 6 (pp. 157–196)、Ch. 8 (pp. 221–244)；穆塔帕 5 位代表君主分期互证 |
| `source-berdan-aztec-2014` | Frances F. Berdan, *Aztec Archaeology and Ethnohistory*, CUP (2014) | `10.1017/cbo9781139017046` | Ch. 5 (*City-States and Imperial Rule*, pp. 135–175)；阿兹特克 8 位帝国大特拉托阿尼 |
| `source-julien-inca-history-2009` | Catherine Julien, *Reading Inca History*, Univ. of Iowa Press (2000 / ebook 2009) | `10.2307/j.ctt20q1xg1` | Ch. 3 (*Genealogy*, pp. 49–90)、Ch. 4 (*Life History*, pp. 91–165)、Ch. 5 (*Composition*, pp. 166–232)；印加 8 位统治者（含阿马鲁共治文献） |
| `source-healan-cobean-toltecs-2012` | Dan M. Healan & Robert H. Cobean, *Tula and the Toltecs*, *Oxford Handbook of Mesoamerican Archaeology*, OUP (2012) | `10.1093/oxfordhb/9780195390933.013.0026` | pp. 372–384；图拉考古年代与托尔特克王表文献边界 |
| `source-carrasco-quetzalcoatl-2001` | Davíd Carrasco, *Quetzalcoatl and the Irony of Empire*, rev. ed., Univ. Press of Colorado (2001) | `10.5876/9781607321323` | Ch. 1 (pp. 11–62)、Ch. 2 (pp. 63–103)、Ch. 4 (pp. 148–204)；托尔特克羽蛇神、图兰世系与韦马克纳瓦文献传统 |

---

## 二、余下 22 个世界政权（270 人物 + 281 任期）闭环明细

### 1. 南亚与贵霜 7 个政权（105 人物 / 115 任期）

| 实体 ID | 政权名称 | 目标人物 | 目标任期 | 核验后采用来源（人物与任期严格同步） |
| --- | --- | ---: | ---: | --- |
| `polity-delhi-sultanate` | 德里苏丹国 | 33 | 33 | `source-bosworth-new-islamic-dynasties-2019`（Ch. 16 pp. 296–343）、`source-new-cambridge-islam-v3-2010`（Ch. 3 Jackson pp. 100–127）、`source-asher-talbot-india-2006`（1351 前引 Ch. 2 pp. 25–52，1351 起引 Ch. 4 pp. 84–114）；`source-delhi-sultanate-ruler-list` 严格仅附于表内确有独立行的 32 位苏丹（`person-delhi-sultanate-nasir-ud-din-nusrat-shah` 无独立表行，不伪引该页） |
| `polity-chola-empire` | 朱罗帝国 | 24 | 34 | 纯学术二级 DOI 支撑：`source-mahalakshmi-chola-2016`（pp. 1–7）与 `source-kulke-rothermund-india-2016`（Ch. 3 pp. 77–120 覆盖中世纪盛期；Ch. 4 pp. 121–150 覆盖 13 世纪晚期衰落）；10 位双段太子共治+在位君主人物与两条任期同步标明共治与正式在位区间 |
| `polity-mughal-empire` | 莫卧儿帝国 | 14 | 14 | `source-bosworth-new-islamic-dynasties-2019`（Ch. 16 pp. 296–343）、`source-fisher-mughal-oreah-2019`、`source-mughal-rulers`（14/14 具名条目）；分期专著严守时间界限：`source-richards-mughal-empire-1993` 仅限巴布尔至穆罕默德·沙（1526—1720 叙事及 Conclusion，不越界附于 1748 后 5 帝），`source-metcalf-modern-india-2012`（Ch. 2–4）与 `source-blake-shahjahanabad-1991`（Ch. 6 1739–1857）支撑 18—19 世纪晚期诸帝 |
| `polity-gupta-empire` | 笈多帝国 | 11 | 11 | `source-agrawal-gupta-2016`（pp. 1–11）、`source-kulke-rothermund-india-2016`（Ch. 2 pp. 27–76）、`source-gupta-rulers`（11/11 具名条目，并列呈现五套学界纪年方案） |
| `polity-maurya-empire` | 孔雀帝国 | 9 | 9 | `source-thapar-asoka-2012`（Ch. 1–2 / Ch. 2 & 5 / Ch. 6–7 分期定位）、`source-kulke-rothermund-india-2016`（Ch. 2 pp. 27–76）、`source-maurya-rulers`（9/9 具名条目） |
| `polity-chalukya-dynasty` | 遮娄其王朝 | 8 | 8 | 纯学术二级 DOI 支撑：`source-mahalakshmi-chalukya-2016`（pp. 1–3）与 `source-kulke-rothermund-india-2016`（Ch. 3 pp. 77–120） |
| `polity-kushan-empire` | 贵霜帝国 | 6 | 6 | 经 Playwright 无头 Chromium 实测 HTTP 200 的 `source-kushan-history`（Encyclopaedia Iranica *i. Dynastic History*）、`source-liu-kushan-oreah-2020` 与 `source-benjamin-ancient-eurasia-2018`（Ch. 7 pp. 176–203） |

### 2. 东南亚 6 个政权（85 人物 / 85 任期）

| 实体 ID | 政权名称 | 目标人物 | 目标任期 | 核验后采用来源（人物与任期严格同步） |
| --- | --- | ---: | ---: | --- |
| `polity-khmer-empire` | 高棉帝国 | 35 | 35 | `source-jacobsen-khmer-2016`（pp. 1–12）、`source-chandler-cambodia-2018`（Ch. 3 pp. 35–64 / Ch. 4 pp. 65–90 / Ch. 5 pp. 91–118 分期）、`source-cambridge-sea-vol1-1993`（Ch. 3 Taylor pp. 137–182，严格限于 802—1336 碑铭时代 27 王）、`source-khmer-rulers`（35/35 具名条目） |
| `polity-ayutthaya-kingdom` | 阿瑜陀耶王国 | 12（共 33） | 12（共 33） | `source-ayutthaya-provincial-kings`（HTTP 200 实测 33 王表精确项号、泰名与佛历区间，与既有 21 王保持一致）、`source-baker-phongpaichit-ayutthaya-2017`（Ch. 2/3/4/6 分期）、`source-thai-monarchs`（12/12 具名条目，并同步补全 `reign-ayutthaya-suea` 具名别名 `Suea`） |
| `polity-majapahit` | 满者伯夷 | 11 | 11 | `source-hall-majapahit-2016`（pp. 1–3）、`source-ricklefs-indonesia-2008`（Ch. 2；末王 Girindrawardhana 增引 Ch. 4；依 Crossref 章节目录定位，不编造页码）、`source-majapahit-rulers`（11/11 具名条目） |
| `polity-pagan-kingdom` | 蒲甘王朝 | 10 | 10 | 纯学术二级 DOI 支撑：`source-aung-thwin-pagan-1985`（pp. 15–29、128–164 及晚期 pp. 182–199）、`source-lieberman-strange-parallels-2003`（Ch. 2 pp. 85–211）、`source-cambridge-sea-vol1-1993`（Ch. 3 Taylor pp. 137–182） |
| `polity-champa-kingdom` | 占婆王国 | 9 | 9 | 纯学术二级 DOI 支撑：`source-vickery-champa-revised-2011`（pp. 363–420）、`source-southworth-champa-2022`（pp. 732–747）、`source-lockhart-cham-vietnam-2011`（Lockhart pp. 1–53 / Momoki Shiro pp. 120–137 / Wade pp. 138–167；Whitmore 14 世纪制蓬峨专章 pp. 168–203 严格限于 14 世纪脉络，不越界附于 1446—1471 年末王 `person-champa-jaya-simhavarman-vi`） |
| `polity-sukhothai-kingdom` | 素可泰王国 | 8 | 8 | `source-baker-thailand-2014`（Ch. 1 pp. 1–24）、`source-lieberman-strange-parallels-2003`（Ch. 3 pp. 212–337）、`source-thai-monarchs`（8/8 具名条目并披露玛哈·探玛拉差顺延一世编号差异） |

### 3. 东亚 1 个政权（15 人物 / 15 任期）

| 实体 ID | 政权名称 | 目标人物 | 目标任期 | 核验后采用来源（人物与任期严格同步） |
| --- | --- | ---: | ---: | --- |
| `polity-tokugawa-shogunate` | 德川幕府 | 15 | 15 | 保持既有卷次边界：第 1—10 代将军引 `source-cambridge-japan-v4-1991`（Ch. 1 Hall pp. 1–39、Ch. 2 Asao/Susser pp. 40–95、Ch. 4 Hall pp. 128–182、Ch. 9 Tsuji/Bolitho pp. 425–477）；第 11 代 `person-tokugawa-ienari`（1787—1837）双引 `v4` Ch. 9 与 `source-cambridge-japan-v5-1989` Ch. 1 Jansen pp. 50–115；第 12—15 代引 `source-cambridge-japan-v5-1989`（Ch. 2 Bolitho pp. 116–167、Ch. 4 Beasley pp. 259–307、Ch. 5 Jansen pp. 308–366） |

### 4. 非洲 5 个政权（46 人物 / 46 任期）

| 实体 ID | 政权名称 | 目标人物 | 目标任期 | 核验后采用来源（人物与任期严格同步） |
| --- | --- | ---: | ---: | --- |
| `polity-mali-empire` | 马里帝国 | 22 | 22 | `source-canos-donnay-mali-oreah-2019`、`source-cambridge-africa-v3-1977`（Ch. 5 Levtzion pp. 331–462；末王 `person-mali-mahmud-iv` 增引 `source-cambridge-africa-v4-1975` Ch. 3 Levtzion pp. 142–222）、`source-mali-rulers`（22/22 具名条目）；`source-gomez-african-dominion-2019`（Ch. 5–7 pp. 61–166）严格限于前 17 位曼萨（约 1235—1404），不越界附于 1404 年后的 5 位晚期曼萨 |
| `polity-ethiopian-empire` | 埃塞俄比亚帝国 | 10 | 10 | `source-marcus-ethiopia-1994`（前 4 帝 Ch. 2 pp. 17–29，后 6 帝 Ch. 3 pp. 30–47）、`source-ethiopian-empire-rulers`（10/10 具名条目）；中世纪与近代分卷严守时间界限：`source-kelly-medieval-ethiopia-2020`（Ch. 3 / Ch. 16）与 `source-cambridge-africa-v3-1977`（Ch. 2 Tamrat pp. 98–182）严格限于 1270—1559 前 6 帝，`source-cambridge-africa-v4-1975`（Ch. 8 Abir pp. 537–577）严格限于 1607—1755 后 4 帝 |
| `polity-kanem-bornu-empire` | 卡涅姆-博尔努帝国 | 5 | 5 | 纯学术二级 DOI 支撑：`source-dewiere-kanem-borno-oreah-2024`（5/5）；1603 年前 4 位麦伊引 `source-cambridge-africa-v3-1977`（Ch. 4 Fisher pp. 232–330）与 `source-palmer-bornu-diwan-2019`（pp. 84–91；伊德里斯·阿拉乌马增引 pp. 8–55 及 `source-cambridge-africa-v4-1975` Ch. 2 pp. 58–141）；19 世纪 `person-kanem-bornu-ali-dunama` 严格改引 `source-cambridge-africa-v5-1977`（Ch. 4 Hiskett pp. 125–169），不越界引用早于 18 世纪的分卷或王表 |
| `polity-mutapa-empire` | 穆塔帕帝国 | 5 | 5 | `source-pikirayi-zimbabwe-oxford-2013`、`source-pikirayi-zimbabwe-culture-2001`（Ch. 5/6/8 分期）、`source-mutapa-rulers`（5/5 具名条目并披露重大年代/合并差异）；`source-cambridge-africa-v3-1977`（Ch. 8 pp. 567–620）严格限于 1600 年前 3 王，`source-cambridge-africa-v4-1975`（Ch. 6 pp. 384–468）严格限于 17—18 世纪 2 王 |
| `polity-aksumite-kingdom` | 阿克苏姆王国 | 4 | 4 | `source-phillipson-aksum-2012`（Ch. 7/8/9/14/15/16 逐王定位）、`source-aksum-rulers`（4/4 具名条目）；`source-cambridge-africa-v2-1979`（Ch. 4 Shinnie, c. 660 BC to c. AD 600, pp. 210–271）严格限于公元 600 年前 3 王，不越界附于 7 世纪初的 `person-aksum-armah` |

### 5. 美洲 3 个政权（19 人物 / 20 任期）

| 实体 ID | 政权名称 | 目标人物 | 目标任期 | 核验后采用来源（人物与任期严格同步） |
| --- | --- | ---: | ---: | --- |
| `polity-aztec-empire` | 阿兹特克帝国 | 8 | 8 | `source-smith-aztecs-oxford-2011`、`source-berdan-aztec-2014`（Ch. 5 pp. 135–175）、`source-adams-macleod-mesoamerica-2000`（Ch. 11 Charlton pp. 500–558）、`source-aztec-rulers`（8/8 具名条目） |
| `polity-inca-empire` | 印加帝国 | 8 | 9 | `source-salomon-schwartz-south-america-1999`（Ch. 10 Rostworowski & Morris pp. 769–863 覆盖全部 8 位；Ch. 12 Spalding 1500–1580 pp. 904–972 严格限于 1500 年后 5 位，不越界附于前 3 位）、`source-julien-inca-history-2009`（Ch. 3 *Genealogy* / Ch. 4 *Life History* / Ch. 5 *Composition*）；`source-inca-rulers` 严格仅附于 `Sapa Inca` 正表确载的 7 位（`person-inca-amaru-inca-yupanqui` 未载于该页，不伪引） |
| `polity-toltec-state` | 托尔特克 | 3 | 3 | 纯学术二级 DOI 支撑：`source-healan-tula-2012`（pp. 53–115）、`source-healan-cobean-toltecs-2012`（pp. 372–384）、`source-adams-macleod-mesoamerica-2000`（Ch. 6 Cowgill pp. 250–317）、`source-carrasco-quetzalcoatl-2001`（Ch. 1/2/4），明示图拉考古年代与后征服时期纳瓦编年史王表之证据边界 |

---

## 三、旧来源在线实测审计、退役清理与剥离明细

### 1. 彻底移除的 15 项失效 / 非完整王表 / 低阶退役来源（零残留引用）

| 来源 ID | 原所在文件 | 在线实测结论 | 处置方式 |
| --- | --- | --- | --- |
| `source-champa-rulers` | `champa-kingdom.json` | Wikipedia MediaWiki API 实测页面 **MISSING（HTTP 404）** | **永久移除**（并删除已清空的 `champa-kingdom.json`），占婆 9 王改由 Vickery / Southworth / Lockhart DOI 支撑 |
| `source-champa-history` | `champa-kingdom.json` | Britannica 短篇概览，原已无任何引用 | **永久移除** |
| `source-kanem-bornu-rulers` | `kanem-bornu-empire.json` | Wikipedia MediaWiki API 实测页面 **MISSING（HTTP 404）** | **永久移除**（并删除已清空的 `kanem-bornu-empire.json`），卡涅姆-博尔努 5 王改由 Dewière / CHA v3–v5 / Palmer DOI 支撑 |
| `source-kanem-bornu-history` | `kanem-bornu-empire.json` | Britannica 短篇概览，不含完整世系且无其他引用 | **永久移除** |
| `source-pagan-rulers` | `pagan-kingdom.json` | Wikipedia MediaWiki API 实测页面 **MISSING（HTTP 404）** | **永久移除**，蒲甘 10 王改由 Aung-Thwin / Lieberman / CHSEA DOI 支撑 |
| `source-toltec-rulers` | `toltec-state.json` | Wikipedia MediaWiki API 实测页面 **MISSING（HTTP 404）** | **永久移除**（并删除已清空的 `toltec-state.json`），托尔特克 3 位统治者改由 Healan / Cobean / Cowgill / Carrasco DOI 支撑 |
| `source-toltec-history` | `toltec-state.json` | Britannica 短篇概览，无其他引用 | **永久移除** |
| `source-kushan-rulers` | `sources.json` | Forum Ancient Coins NumisWiki，HTTP 202 WAF 且属业余钱币论坛维基 | **永久移除**，贵霜 6 王改由 Iranica（Playwright HTTP 200 实测）+ Liu OREAH + Benjamin DOI 支撑 |
| `source-maurya-history` | `sources.json` | National Geographic Education 教学概览，实测缺载 5/9 位孔雀皇帝且无其他引用 | **永久移除**，改由 Thapar + Kulke & Rothermund DOI + `source-maurya-rulers` 支撑 |
| `source-wikipedia-chola-dynasty` | `sources.json` | Wikipedia 概览条目，无王表且正文缺载 10/24 位朱罗君主 | **永久移除**，朱罗 24 王 / 34 任期改由 Mahalakshmi + Kulke & Rothermund DOI 支撑 |
| `source-chalukya-rulers` | `chalukya-dynasty.json` | Wikipedia 概览条目，无王表且缺载 `Kirtivarman I`、`Vikramaditya I` | **永久移除**，遮娄其 8 王改由 Mahalakshmi + Kulke & Rothermund DOI 支撑 |
| `source-delhi-sultanate-britannica` | `delhi-sultanate.json` | Britannica 短篇概览，不含完整 33 位苏丹王表且无其他引用 | **永久移除** |
| `source-ethiopian-empire-history` | `ethiopian-empire.json` | Britannica 泛化国别页 `/place/Ethiopia`，不含完整帝王表且无其他引用 | **永久移除** |
| `source-gupta-history` | `gupta-empire.json` | Britannica 短篇概览，无其他引用 | **永久移除** |
| `source-mutapa-history` | `mutapa-empire.json` | Britannica 短篇概览，无其他引用 | **永久移除** |

### 2. 保留于政权实体 / 地理 / 关系、但从人物与任期精准剥离的 8 项旧来源

- `source-mali-history`（National Geographic Education，实测缺载 19/22 位马里曼萨）：仅保留于既有关系记录，彻底剥离马里 22 位人物与 22 条任期。
- `source-mughal-history`（Victoria and Albert Museum 艺术概览，实测仅涉前 6 帝）：仅保留于 `polity-mughal-empire` 实体概述，彻底剥离莫卧儿 14 位人物与 14 条任期。
- `source-inflibnet-chola`（INFLIBNET e-PG Pathshala 讲义，实测缺载 9/24 位朱罗君主与全部 10 段共治任期）：仅保留于 `polity-chola-empire` 实体与既有地理快照，彻底剥离朱罗 24 位人物与 34 条任期。
- `source-chalukya-history`、`source-pagan-history`、`source-aksum-history`、`source-aztec-history`、`source-inca-history`：保留于既有政权实体、地理快照、关系或事件引用，不再充当单人王表证据。

---

## 四、在位纪年、编号与史料口径差异透明披露记录

遵循「不改变既有 `periods` 历史口径、透明披露本库与来源差异」原则，本批经在线接口实测核出的全部显著口径差异均已写入对应人物与任期的 `locator`：

1. **德里苏丹国**：`person-delhi-sultanate-nasir-ud-din-nusrat-shah`（1395—1398）在 `source-delhi-sultanate-ruler-list` 中无独立表行（仅附注于 #24 Mahmud II 条下），故不引用该维基页而专由 Bosworth / Jackson / Asher & Talbot 支撑；同时在 `locator` 中透明披露维基表的跨朝统一编号差异（`Firuz I / II / III`、`Masud I`、`Mahmud I / II`、`Muhammad I / II / III / IV`、`Mubarak I / II`、`Sikandar I / II` 及未编号的 `Rukn ud-Din Ibrahim`）。
2. **莫卧儿帝国**：贾汉吉尔（`person-mughal-jahangir`）维基与 Richards 均记 `1605` 年 11 月即位（本库主区间作 `1606—1627`）；巴哈杜尔·沙一世（`person-mughal-bahadur-shah-i`）维基表列作 `#8 Bahadur Shah`；沙·阿拉姆二世（`person-mughal-shah-alam-ii`）维基表因 1788 年 `#18 Jahan Shah` 短暂篡位拆作两段（本库合记连续 `1760—1806`）；阿克巴二世（`person-mughal-akbar-ii`）维基表作 `#19 Akbar Shah II`。
3. **笈多帝国与孔雀帝国**：笈多 11 位君主在 `source-gupta-rulers` 中并列呈现 Altekar (1957)、Chhabra (1986)、Goyal (2005)、Thaplyal (2010) 与 Kumar (2024) 五套年代方案，并披露 `person-gupta-narasimhagupta` 在学界一世/二世（Balāditya）合分争议；孔雀阿育王（`person-maurya-ashoka`）维基作 `268–232 BCE` 加冕纪年（本库作约 `前273—前232`），末王布里哈德拉塔（`person-maurya-brihadratha`）维基表栏作 `187–184 BCE` 而同栏注释记前 185 年被巽伽推翻（本库作 `前187—前185`）。
4. **高棉、阿瑜陀耶与满者伯夷**：高棉 `#12` 维基拼作 `Jayavirahvarman`，`#16 Nripatindravarman` 本库未单列，1336 年后 8 王（`#29–#36`）注明后碑铭编年史王统且 `person-khmer-borom-reachea-i` 止于 1431 年吴哥陷落；阿瑜陀耶大城府王表第 7 项 `1967–1991` 括号内存在“16 ปี”原表误印（实为 24 年）、第 31 项佛历 `2275–2301` 按泰国旧历四月岁首折合公历 `1733–1758` 且原表第 30 项泰沙误重印为“2275 - 2301”，巴沙通（`person-ayutthaya-prasat-thong`）维基表卒年作 `1655` 而大城府表作佛历 2199 / 公历 `1656`；满者伯夷披露 `Hayam Wuruk`（`1350s–1389/1399`）、`Wikramawardhana`（`1389/1399–1429`）及 `1453–1456` 王位空悬。
5. **素可泰王国（重大顺延编号差异）**：在 `source-thai-monarchs` § `Sukhothai Kingdom` 中，`#4 Loe Thai` 止于 `1323`（其后另列本库未单列的 `#5 Ngua Nam Thum 1323–1347`），`#6` 将 `person-sukhothai-lithai`（Li Thai，`1347–1368`）编号为 `Maha Thammaracha I`，由此导致本库的 `person-sukhothai-maha-thammaracha-i`（`1368—1399`）、`person-sukhothai-maha-thammaracha-ii`（`1399—1419`）与 `person-sukhothai-maha-thammaracha-iii`（`1419—1438`）在年代与人物上分别对应维基王表 `#7 Maha Thammaracha II`（`1368–1400`）、`#8 Maha Thammaracha III`（`1400–1419`）与 `#9 Maha Thammaracha IV`（`1419–1438`），已逐条透明披露。
6. **蒲甘王朝与占婆王国**：蒲甘披露 `person-pagan-naratheinkha`（`1170—1171` vs 学界通行 `1170/1171—1173/1174`）、`person-pagan-narapati-sithu`（`1171—1211` vs `1173/1174—1211`）及 `person-pagan-narathihapate`（`1250—1287` vs `1254/1256—1287`，其间乌扎纳 Uzana 未单列）；占婆对照 Vickery (2011) 与 Southworth (2022) 透明披露本库既有 5 条综合王表编号/年代偏移（`person-champa-simhavarman-ii`、`person-champa-jaya-indravarman-i`、`person-champa-jaya-paramesvaravarman-i`、`person-champa-indravarman-vi` 与 `person-champa-jaya-simhavarman-vi`）。
7. **马里、埃塞俄比亚、卡涅姆-博尔努、穆塔帕与阿克苏姆**：马里披露苏莱曼（`1341—1359` vs `1341—1360`）、玛里·贾塔二世（`1361—1374` vs `1360—1374`）、马哈茂德一世（维基作 `Maghan Keita III / Mahmud Keita I`）、乌利二世与马哈茂德二世跨年分歧；埃塞俄比亚披露莱布纳·登格尔（维基作 `Dawit II or Libne Dengel`）与苏塞尼奥斯一世（维基起年 `1606` vs `1607`）；卡涅姆-博尔努披露 `person-kanem-bornu-umari`（约 `1382—1387` vs `1372—1380`）、`person-kanem-bornu-ali-gazi`（学界约 `1465/1472—1503` vs 本库约 `1503—1538`，约三十年偏移）与 `person-kanem-bornu-ali-dunama`（末代赛法瓦麦伊实于 `1846` 年短暂在位 vs 本库宽泛区间约 `1835—1853`）；穆塔帕透明披露 `person-mutapa-matope`（维基 `c. 1450–1480` vs 本库 `c. 1480–1520`）、`person-mutapa-chikuyo-chivere`（将 `Chikuyo Chisamarengu 1494–c.1530` 与 `Chivere Nyasoro c.1550–1560` 合并称谓）及 `person-mutapa-siti-kazuru`（维基 `Siti Kazurukamusapa 1652–1663`，而 `1740–1759` 实列 `Dehwe Mapunzaguta`，存在近九十年口径偏移）；阿克苏姆披露 4 王约年差异及 `Armah` 与伊斯兰传统 `Najashi`（`614–630`）分列口径。
8. **阿兹特克、印加与托尔特克**：阿兹特克逐条披露维基表 `1427–1440`、`1440–1466`（另列 `Atotoztli 1466–1472`）、`1472–1481`、`1481–1486`、`1486–1502`、`1502–1520`、`1520–1525` 与本库既有帝国主线起讫年之 1—3 年差异；印加将 `person-inca-amaru-inca-yupanqui` 剥离出 `source-inca-rulers`（仅由 Rostworowski & Morris 及 Julien 学术著作支撑），并披露阿塔瓦尔帕双段（contender `1529—1531` + ruler `1532—1533`）与曼科·印加（`1533` vs 含维尔卡班巴的 `1533–1544`）；托尔特克明确区隔图拉遗址考古测年与后征服时期纳瓦编年史王表传统（含 `Matlatzincatl / Matlacxochitl` 异写与末王韦马克传说）。

---

## 五、阶段 6 全库 100% 证据定位终局汇总

经过阶段 6 连续七个批次（收口一至七）的系统治理，Crownline 全库所有业务记录维度已实现 **100% 全引用已定位（零无定位、零部分定位）**，并由 [`scripts/check-source-evidence.ts`](../scripts/check-source-evidence.ts) 与测试门禁永久锁定：

| 数据维度 | 总记录数 | 全部引用已定位 | 部分定位 | 完全无定位 | `SOURCE_EVIDENCE_BUDGET` | `SOURCE_EVIDENCE_PARTIAL_BUDGET` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `entities`（含替代口径） | 171 | 171 (100%) | 0 | 0 | **0** | **0** |
| `persons` | 1608 | 1608 (100%) | 0 | 0 | **0** | **0** |
| `reigns` | 1647 | 1647 (100%) | 0 | 0 | **0** | **0** |
| `reignVacancies` | 6 | 6 (100%) | 0 | 0 | **0** | **0** |
| `regions` | 14 | 14 (100%) | 0 | 0 | **0** | **0** |
| `relationships` | 190 | 190 (100%) | 0 | 0 | **0** | **0** |
| `events` | 58 | 58 (100%) | 0 | 0 | **0** | **0** |
| `geographicSnapshots` | 254 | 254 (100%) | 0 | 0 | **0** | **0** |
| `boundarySnapshots` | 0 | 0 | 0 | 0 | **0** | **0** |
| **全库业务记录合计** | **3948** | **3948 (100%)** | **0** | **0** | **全维度 0** | **全维度 0** |

- **来源库健康基线**：`816` 项来源（`primary: 43`、`secondary: 273`、`tertiary: 62`、`dataset: 164`、`institutional: 274`；`withUrl: 815`、`withAccessedAt: 815`），**全库 0 重复 URL**，阶段 6（四）（五）（六）（七）新增学术与原典来源全部 **0 悬空未使用条目**，生产数据零 `source-cn-chronology-table` 残留、零退役 404/误链旧源残留。
- **阶段 6 全程治理脉络**：
  - 收口（一）：`regions`（12→0）、`reignVacancies`（11→0，清出 6 条伪空位）、世界无定位点位（58→25）；
  - 收口（二）：中国无定位与部分定位点位全部清零（25→0、部分定位 54→26）；
  - 收口（三）：世界余下 26 条部分定位点位清零（26→0），全库 254 条地理快照 100% 全引用已定位；
  - 收口（四）：全库 171 个实体（含替代口径）100% 全引用已定位（101→0、部分定位 11→0），清理 14 处问题机构/博物馆来源；
  - 收口（五）：71 个中国政权全部 470 位人物与 470 条任期 100% 闭环（1055→590、1091→626），清零全库 5 对历史重复 URL；
  - 收口（六）：欧洲/西亚/北非/帖木儿 15 个世界政权 320 位人物与 345 条任期 100% 闭环（590→270、626→281）；
  - 收口（七）：南亚/东南亚/东亚/非洲/美洲余下 22 个世界政权 270 位人物与 281 条任期 100% 闭环（270→0、281→0），全库 3948 条业务记录正式达成 **100% 全引用已定位**。

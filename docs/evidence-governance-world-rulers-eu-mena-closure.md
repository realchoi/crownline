# 阶段 6 · 数据证据治理收口（六）：欧洲、西亚与北非 15 个世界政权人物与任期 100% 证据定位闭环记录

本文件记录阶段 6 第六批全库数据证据治理工作，承接[数据证据治理收口（四）](evidence-governance-entities-closure.md)与[数据证据治理收口（五）](evidence-governance-china-rulers-closure.md)，履行 [`ROADMAP.md`](../ROADMAP.md) 持续压降世界政权人物与任期无定位债务及 [`docs/data-contract.md`](./data-contract.md) 第 7 节来源口径约束。

本批新增 **`13`** 项经 Crossref API 实测核验的权威学术专著与王表参考书 DOI 写入 [`src/data/source/sources/evidence-governance-world-rulers-eu-mena-closure.json`](../src/data/source/sources/evidence-governance-world-rulers-eu-mena-closure.json)，同时移除经在线实测确认 404 失效、漏录大量君主或仅作博物馆词汇表/镜像站的 **`9`** 项旧来源（删除已清零的 `src/data/source/sources/kievan-rus.json`，清理 `umayyad-caliphate.json` 与 `sources.json` 中失效/退役条目），并修正 `source-safavid-rulers`（Wikipedia `List of Safavid monarchs`）历史误标等级（`secondary → tertiary`）；全库总来源由 `808` 调整为 **`812`**（`+13 / -9`），继续实现**全库零重复 URL**与**本批新增 13 项来源零悬空未使用条目**。

核心收口成果如下：

1. **欧洲、西亚、北非与帖木儿 15 个世界政权全部 320 位人物与 345 条任期实现 100% 全引用已定位**：
   - 欧洲 7 个政权（**161 人物 / 186 任期**）：神圣罗马帝国（`48 / 66`）、英格兰王国（`44 / 47`）、法兰克王国（`27 / 31`）、基辅罗斯（`12 / 12`）、第一保加利亚帝国（`10 / 10`）、卡斯蒂利亚王国（`10 / 10`）、莱昂王国（`10 / 10`）；
   - 西亚、北非与中亚 8 个政权（**159 人物 / 159 任期**）：阿拔斯哈里发（`37 / 37`）、奥斯曼帝国（`36 / 36`）、萨珊帝国（`20 / 20`）、塞尔柱帝国（`17 / 17`）、法蒂玛王朝（`14 / 14`）、倭马亚哈里发国（`14 / 14`）、萨法维王朝（`11 / 11`）、帖木儿帝国（`10 / 10`）；
   - 全部 320 位人物与其 345 条任期保持 `sourceRefs` 严格同步，且未改动任何既有 `periods` 历史口径；实体 JSON 分片保留原有局部排版风格（英格兰、卡斯蒂利亚、莱昂维持单行紧凑排版，其余 12 份维持多行 2 空格排版）。
2. **收紧来源证据预算与具名王表防回退门禁**：[`scripts/check-source-evidence.ts`](../scripts/check-source-evidence.ts) 将 `SOURCE_EVIDENCE_BUDGET.persons` 由 `590` 收紧至 **`270`**、`SOURCE_EVIDENCE_BUDGET.reigns` 由 `626` 收紧至 **`281`**（余下缺口全部位于其余 22 个世界政权），`SOURCE_EVIDENCE_PARTIAL_BUDGET` 全维度继续锁定为 **`0`**；并将本批保留并经 MediaWiki API 实测核验的 12 项 Wikipedia 王表来源全部纳入 [`tests/source-evidence-rules.test.ts`](../tests/source-evidence-rules.test.ts) 的 `NAMED_ENTRY_RULER_LISTS` 具名条目门禁。
3. **来源健康核查与旧源清债**：清理实测 HTTP 404 的 `source-kievan-rus-rulers` 与 `source-umayyad-caliphs`、正文实测漏录大量君主的 `source-england-history`（缺 11/44 王）与 `source-frankish-history`（缺 13/27 王）、仅含单段释义而不含王表的英国博物馆词条（`source-seljuk-history`、`source-fatimid-history`、`source-timurid-history`）、无单君主条目的 `source-kievan-rus-history` 及镜像站 `source-timurid-rulers`；将德国历史博物馆出版物简介页 `source-dhm-hre` 从神圣罗马帝国 48 人物与 66 任期剥离（仅保留于政权实体），并剔除 `source-wikipedia-holy-roman-emperors` 上不在皇帝列表中的 14 位未加冕罗马人之王/争位者以及 `source-castile-rulers` 上无独立表行的 `person-castile-ferdinand-i`。
4. **复核 `source-imber-ottoman-empire-2009` 落地页与 DOI 状态**：再次实测 Crossref API、DOI 跳转与 Bloomsbury 官网连接状态，确认其既有 SpringerLink 404 与 Bloomsbury 第 3 版尚未注册 Crossref DOI 状态未变，继续保持既有审慎口径并在第五节更新核查记录。

---

## 一、新增 13 项在线核验权威来源清单

全部写入 [`src/data/source/sources/evidence-governance-world-rulers-eu-mena-closure.json`](../src/data/source/sources/evidence-governance-world-rulers-eu-mena-closure.json)，零悬空未使用条目、全库零重复 URL。**核验边界说明**：对受出版社付费墙限制的学术专著，本批不直读未公开正文内单人页码，仅严格依据 Crossref API 返回的正式章节/附录目录与页码范围（对 Crossref 未提供页码的著作如 `source-newman-safavid-iran-2006`、`source-wood-merovingian-2014`、`source-franklin-shepard-rus-2014`、`source-fine-early-medieval-balkans-1991`、`source-manz-timurids-oreah-2018` 则只引精确章名或篇名，绝不凭记忆编造页码）。

| 来源 ID | 书名 / 篇名 | DOI（Crossref API 实测 200） | 核验章节/附录范围与主要用途 |
| --- | --- | --- | --- |
| `source-bosworth-new-islamic-dynasties-2019` | C. E. Bosworth, *The New Islamic Dynasties: A Chronological and Genealogical Manual*, Edinburgh UP | `10.1515/9781474464628` | Ch. 1 (pp. 1–10)、Ch. 4 (pp. 60–84)、Ch. 11 (pp. 185–212)、Ch. 12 (pp. 213–242)、Ch. 14 (pp. 263–287)；覆盖 7 个伊斯兰王朝共 139 位君主王表 |
| `source-whaley-hre-v1-2011` | Joachim Whaley, *Germany and the Holy Roman Empire, Vol. I: 1493–1648*, OUP | `10.1093/acprof:oso/9780198731016.001.0001` | Part II–V & VII (pp. 58–474, 561–644)；神圣罗马帝国马克西米利安一世至斐迪南三世 |
| `source-ncmh-v1-2005` | Paul Fouracre (ed.), *The New Cambridge Medieval History, Vol. 1: c. 500–c. 700*, CUP | `10.1017/CHOL9780521362917` | Ch. 8 Van Dam (pp. 193–231)、Ch. 14 Fouracre (pp. 371–396)；法兰克墨洛温王朝 5—7 世纪诸王 |
| `source-ncmh-v3-2000` | Timothy Reuter (ed.), *The New Cambridge Medieval History, Vol. 3: c. 900–c. 1024*, CUP | `10.1017/CHOL9780521364478` | Müller-Mertens (pp. 231–266)、Keynes (pp. 456–484)、Noonan (pp. 485–513)、Shepard (pp. 567–585)、Collins (pp. 670–691) |
| `source-ncmh-v4p2-2004` | David Luscombe & Jonathan Riley-Smith (eds.), *NCMH Vol. 4, Part 2: c. 1024–c. 1198*, CUP | `10.1017/CHOL9780521414111` | Vollrath (pp. 38–71)、Dimnik (pp. 254–276)、Arnold (pp. 384–421)、Linehan (pp. 475–509) |
| `source-ncmh-v5-1999` | David Abulafia (ed.), *The New Cambridge Medieval History, Vol. 5: c. 1198–c. 1300*, CUP | `10.1017/CHOL9780521362894` | Toch: *Welfs, Hohenstaufen and Habsburgs* (pp. 375–404)、Linehan: *Castile, Portugal and Navarre* (pp. 668–700)；覆盖 1198—1291 帝国诸王与 13 世纪初卡斯蒂利亚—莱昂君主 |
| `source-ncmh-v6-2000` | Michael Jones (ed.), *The New Cambridge Medieval History, Vol. 6: c. 1300–c. 1415*, CUP | `10.1017/CHOL9780521362900` | Herde (pp. 515–550)、Hlaváček (pp. 551–569)；神圣罗马帝国 1292—1411 诸王与争位者 |
| `source-ncmh-v7-1998` | Christopher Allmand (ed.), *The New Cambridge Medieval History, Vol. 7: c. 1415–c. 1500*, CUP | `10.1017/CHOL9780521382960` | Scott: *Germany and the Empire* (pp. 335–366)；西吉斯蒙德、阿尔布雷希特二世、腓特烈三世 |
| `source-cambridge-turkey-v1-2009` | Kate Fleet (ed.), *The Cambridge History of Turkey, Vol. 1: 1071–1453*, CUP | `10.1017/CHOL9780521620932` | Ch. 4 Lindner: *Anatolia, 1300–1451* (pp. 102–137)；奥斯曼一世至穆拉德二世 |
| `source-cambridge-turkey-v2-2012` | Suraiya N. Faroqhi & Kate Fleet (eds.), *The Cambridge History of Turkey, Vol. 2: 1453–1603*, CUP | `10.1017/CHO9781139049047` | Ch. 2 Fleet: *The Ottomans, 1451–1603* (pp. 19–43)；穆罕默德二世至穆罕默德三世 |
| `source-cambridge-turkey-v3-2006` | Suraiya N. Faroqhi (ed.), *The Cambridge History of Turkey, Vol. 3: 1603–1839*, CUP | `10.1017/CHOL9780521620956` | Ch. 3 Neumann: *Political and diplomatic developments* (pp. 44–62)；艾哈迈德一世至马哈茂德二世 |
| `source-newman-safavid-iran-2006` | Andrew J. Newman, *Safavid Iran: Rebirth of a Persian Empire*, I.B. Tauris | `10.5040/9780755610358` | Ch. 1–8 章节 DOI 实测核验（不编造页码）；萨法维 11 位沙阿断代互证 |
| `source-manz-timurids-oreah-2018` | Beatrice Forbes Manz, *Tamerlane and the Timurids*, OREAH (OUP) | `10.1093/acrefore/9780190277727.013.10` | 帖木儿帝国 10 位君主学术百科互证（与 `source-cambridge-iran-v6-1986`、`source-bosworth-new-islamic-dynasties-2019` 协同） |

---

## 二、15 个世界政权（320 人物 + 345 任期）闭环明细

### 1. 欧洲 7 个政权（161 人物 / 186 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源（人物与任期同步） |
| --- | --- | ---: | ---: | --- |
| `polity-holy-roman-empire` | 神圣罗马帝国 | 48 | 66 | `source-wilson-heart-of-europe-2016`（`Appendix 1: Emperors, 800–1806` pp. 693–694 覆盖全部 34 位皇帝；`Appendix 2: German Kings` pp. 695–696 实止于 1519 年，严格限于 1519 年及以前之 19 位皇帝与 14 位未加冕国王，不越界附于查理五世至弗朗茨二世 15 位近代皇帝；`Chronology` pp. 699–754）、`source-ncmh-v3-2000`、`source-ncmh-v4p2-2004`、`source-ncmh-v5-1999`、`source-ncmh-v6-2000`、`source-ncmh-v7-1998`、`source-whaley-hre-v1-2011`、`source-whaley-hre-v2-2011`；仅 34 位加冕/当选皇帝附 `source-wikipedia-holy-roman-emperors` 具名条目（14 位未加冕国王/争位者不引该页） |
| `polity-kingdom-of-england` | 英格兰王国 | 44 | 47 | `source-roberts-history-england-v1-2024`（Ch. 3–16 逐章页码经 Crossref 核验）、`source-ncmh-v3-2000`（927—1016）、`source-goldie-union-1707-1996`（1660—1707）、`source-england-rulers`（全部 44 位具名条目实测核验） |
| `polity-frankish-kingdom` | 法兰克王国 | 27 | 31 | `source-wood-merovingian-2014`（481—751）、`source-ncmh-v1-2005`（Van Dam / Fouracre）、`source-mckitterick-ncmh2-1995`（Fouracre / Nelson / Fried）、`source-mckitterick-charlemagne-2008`（查理曼）、`source-frankish-rulers`（全部 27 位具名条目并披露 1 年不重叠边界与编号/内战口径） |
| `polity-kievan-rus` | 基辅罗斯 | 12 | 12 | 纯学术二级 DOI 支撑：`source-franklin-shepard-rus-2014`（仅限 1200 年前 10 位）、`source-martin-medieval-russia-2007`（Ch. 1/2/4；1236—1240 两位专由 Ch. 4 支撑）、`source-ncmh-v3-2000`（Noonan）、`source-ncmh-v4p2-2004`（Dimnik） |
| `polity-first-bulgarian-empire` | 第一保加利亚帝国 | 10 | 10 | `source-curta-se-europe-2006`（Ch. 2–5）、`source-fine-early-medieval-balkans-1991`、`source-mckitterick-ncmh2-1995`（Shepard）、`source-ncmh-v3-2000`（Shepard）、`source-first-bulgarian-rulers`（全部 10 位具名条目） |
| `polity-kingdom-of-castile` | 卡斯蒂利亚王国 | 10 | 10 | `source-ocallaghan-medieval-spain-2013`（Ch. 7–10, 14 & Genealogical Charts pp. 678–682）、`source-barton-spain-11c-2004`、`source-ncmh-v4p2-2004`（Linehan，止于约 1198）、`source-ncmh-v5-1999`（Linehan pp. 668–700，补足 1198—1230 诸王）；`source-castile-rulers` 仅附于表内确有独立行的 9 位（`person-castile-ferdinand-i` 不伪引该王表） |
| `polity-kingdom-of-leon` | 莱昂王国 | 10 | 10 | `source-ocallaghan-medieval-spain-2013`（Ch. 7–10, 14 & Genealogical Charts pp. 678–682）、`source-ncmh-v3-2000`（Collins）、`source-barton-spain-11c-2004`、`source-ncmh-v4p2-2004`（Linehan，止于约 1198）、`source-ncmh-v5-1999`（Linehan pp. 668–700，补足阿方索九世 1198—1230 后期）、`source-leon-rulers`（全部 10 位具名条目） |

### 2. 西亚、北非与中亚 8 个政权（159 人物 / 159 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源（人物与任期同步） |
| --- | --- | ---: | ---: | --- |
| `polity-abbasid-caliphate` | 阿拔斯哈里发 | 37 | 37 | `source-el-hibri-abbasid-2021`（Appendix pp. 286–287 + 对应分期章节）、`source-bosworth-new-islamic-dynasties-2019`（Ch. 1 pp. 1–10）、`source-robinson-new-cambridge-islam-2010`（750—1050，曼苏尔跨 Ch. 6–7、穆斯塔克菲跨 Ch. 8–9、卡伊姆注明 Ch. 9 止于 1050）、`source-wikipedia-abbasid-caliphs`（第 1—37 位具名条目） |
| `polity-ottoman-empire` | 奥斯曼帝国 | 36 | 36 | `source-bosworth-new-islamic-dynasties-2019`（Ch. 12 pp. 213–242）、`source-cambridge-turkey-v1-2009` / `v2-2012` / `v3-2006` / `v4-2008`（穆罕默德二世按两段任期同引 `v1` 1444—1446 与 `v2` 1451—1481）、`source-kastritsis-sons-bayezid-2007`（巴耶济德一世与穆罕默德一世大空位期互证）、`source-ottoman-rulers`（第 1—36 位具名条目） |
| `polity-sasanian-empire` | 萨珊帝国 | 20 | 20 | `source-cambridge-iran-v3p1-1983`（Ch. 4 Frye pp. 116–180）、`source-robinson-new-cambridge-islam-2010`（Ch. 3 Wiesehöfer pp. 98–152，卡瓦德一世至耶兹德格尔三世）、`source-sasanian-rulers`（全部 20 位具名条目） |
| `polity-seljuk-empire` | 塞尔柱帝国 | 17 | 17 | `source-peacock-great-seljuk-2015`（Appendix I pp. 323–325 / Appendix II p. 326 + Ch. 1–2）、`source-bosworth-new-islamic-dynasties-2019`（Ch. 11 pp. 185–212）、`source-bosworth-iranian-world-1968`（pp. 1–202）、`source-seljuk-rulers`（全部 17 位具名条目） |
| `polity-fatimid-caliphate` | 法蒂玛王朝 | 14 | 14 | `source-brett-fatimid-empire-2017`（Genealogy pp. 305–306 + Ch. 1–11 逐章定位）、`source-bosworth-new-islamic-dynasties-2019`（Ch. 4 pp. 60–84）、`source-halm-empire-mahdi-1996`（前四位哈里发专章 pp. 141–422）、`source-fatimid-rulers`（第 1—14 位具名条目） |
| `polity-umayyad-caliphate` | 倭马亚哈里发国 | 14 | 14 | 纯学术二级 DOI 支撑：`source-bosworth-new-islamic-dynasties-2019`（Ch. 1 pp. 1–10）、`source-hawting-umayyad-2002`（Ch. 2–8 经 Crossref 核验章名）、`source-robinson-new-cambridge-islam-2010`（Ch. 5 Robinson / Ch. 6 Cobb） |
| `polity-safavid-iran` | 萨法维王朝 | 11 | 11 | `source-cambridge-iran-v6-1986`（Ch. 5 Roemer pp. 189–350）、`source-bosworth-new-islamic-dynasties-2019`（Ch. 14 pp. 263–287）、`source-newman-safavid-iran-2006`（Ch. 1–8）、`source-safavid-rulers`（已更正为 `tertiary`，第 1—11 位具名条目） |
| `polity-timurid-empire` | 帖木儿帝国 | 10 | 10 | 纯学术二级 DOI 支撑：`source-cambridge-iran-v6-1986`（Ch. 2/3 Roemer pp. 42–146）、`source-bosworth-new-islamic-dynasties-2019`（Ch. 14 pp. 263–287）、`source-manz-timurids-oreah-2018`、`source-new-cambridge-islam-v3-2010`（Ch. 5 Subtelny pp. 169–200），并辅以 `source-manz-timurid-iran-2007`（沙哈鲁赫）与 `source-subtelny-timurids-2007`（侯赛因·拜卡拉） |

---

## 三、旧来源在线实测审计、退役清理与剥离明细

### 1. 彻底移除的 9 项失效 / 低阶 / 退役来源（零残留引用）

| 来源 ID | 原所在文件 | 在线实测结论 | 处置方式 |
| --- | --- | --- | --- |
| `source-kievan-rus-rulers` | `kievan-rus.json` | Wikipedia MediaWiki API 实测页面 **MISSING（HTTP 404）** | **永久移除**（并删除已清空的 `kievan-rus.json`），基辅罗斯 12 位大公改由学术专著 DOI 支撑 |
| `source-kievan-rus-history` | `kievan-rus.json` | Britannica 短篇地名概述，不含完整 12 大公序列且无其他引用 | **永久移除** |
| `source-umayyad-caliphs` | `umayyad-caliphate.json` | Wikipedia MediaWiki API 实测页面 **MISSING（HTTP 404）** | **永久移除**，倭马亚 14 位哈里发改由 Bosworth + Hawting + NCHI Vol. 1 学术 DOI 支撑 |
| `source-england-history` | `sources.json` | MediaWiki API 实测正文漏录 11/44 位英格兰君主（非完整王表） | **永久移除**，保留经 44/44 实测的 `source-england-rulers` 与 Roberts/NCMH/Goldie DOI |
| `source-frankish-history` | `sources.json` | MediaWiki API 实测正文漏录 13/27 位法兰克国王（非完整王表） | **永久移除**，保留经 27/27 实测的 `source-frankish-rulers` 与 Wood/NCMH DOI |
| `source-seljuk-history` | `sources.json` | British Museum `/collection/term/x41057` 博物馆词汇表短释义，不含 17 苏丹序列 | **永久移除**，改由 Peacock + Bosworth 学术 DOI 与 `source-seljuk-rulers` 支撑 |
| `source-fatimid-history` | `sources.json` | British Museum `/collection/term/x41025` 博物馆词汇表短释义，不含 14 哈里发序列 | **永久移除**，改由 Brett + Bosworth + Halm 学术 DOI 与 `source-fatimid-rulers` 支撑 |
| `source-timurid-history` | `sources.json` | British Museum `/collection/term/x23294` 博物馆词汇表短释义，不含 10 君主序列 | **永久移除** |
| `source-timurid-rulers` | `sources.json` | New World Encyclopedia 衍生镜像页（原误标 `secondary`） | **永久移除**，帖木儿 10 位君主统一改由 Cambridge Iran Vol. 6 + Bosworth + Manz + Subtelny 学术 DOI 支撑 |

### 2. 保留于政权实体/关系/地理、但从人物与任期精准剥离的旧来源

- `source-dhm-hre`：经实测为德国历史博物馆 64 页出版物简介页（仅 4 句概述，不含皇帝王表），保留于 `polity-holy-roman-empire` 实体概述引用，彻底剥离全部 48 位人物与 66 条任期。
- `source-wikipedia-holy-roman-emperors`：实测重定向至 `Holy Roman Emperor`，其 `List of emperors` 仅收录 34 位加冕/当选皇帝，明确缺载 14 位未获教皇加冕之罗马人之王与争位者（`person-hre-conrad-iii`、`person-hre-philip-of-swabia`、`person-hre-conrad-iv`、`person-hre-william-of-holland`、`person-hre-richard-of-cornwall`、`person-hre-rudolf-i`、`person-hre-adolf`、`person-hre-albert-i`、`person-hre-wenceslaus`、`person-hre-rupert`、`person-hre-albert-ii`、`person-hre-alfonso-x`、`person-hre-frederick-the-fair`、`person-hre-jobst-of-moravia`），故严格仅在 34 位皇帝上保留该来源，余 14 位改由 Wilson `Appendix 2: German Kings` 与对应 `NCMH` 分卷支撑。
- `source-castile-rulers`：实测 `List of Castilian monarchs` 表格自桑乔二世（1065）起列，斐迪南一世（`person-castile-ferdinand-i`）无独立表行，故仅在其余 9 位君主（含表内拼作 `Berengaria` 的贝伦加拉）上保留该来源。
- `source-first-bulgarian-history`、`source-castile-history`、`source-leon-history`、`source-ottoman-history`、`source-sasanian-history`、`source-umayyad-history`、`source-safavid-history`：继续保留于既有实体、关系、事件或地理快照，剥离出单人王表引用，避免用概览或博物馆词条充当逐人证据。
- `source-safavid-rulers`：经复核其 URL 为 `en.wikipedia.org/wiki/List_of_Safavid_monarchs`，将历史误标 `sourceType: "secondary"` 更正为 `"tertiary"`，与全库其余 Wikipedia 王表口径一致。

---

## 四、在位纪年与史料口径差异透明披露记录

遵循「不改变既有 `periods` 历史口径、严禁隐瞒来源与本库年份差异」原则，以下经在线王表与学术专著实测核出的差异均已在对应人物与任期的 `locator` 中如实披露：

1. **神圣罗马帝国**：奥托二世（`person-hre-otto-ii`）961 年加冕德意志国王、967 年共治皇帝，本库共治段按 962 年帝国起点裁切为 `962—973`；亨利四世（`person-hre-henry-iv`）Wikipedia 皇帝表终年记 `1106` 年 8 月 7 日卒年，本库止于 `1105` 年底退位；洛泰尔三世（`person-hre-lothair-iii`）在 Wikipedia 皇帝表中列作 `Lothair II`（注记亦称 `Lothair III`）；且 Wilson `Appendix 2: German Kings` 止于 1519 年，严格不附于查理五世至弗朗茨二世 15 位近代皇帝。
2. **英格兰王国**：阿塞尔斯坦（`person-england-athelstan`）个人即位 924/925 年、本库采 927 年统一英格兰起点；哈罗德一世（`person-england-harold-i`）表内记 1035—1037 摄政、1037—1040 称王；哈德克努特（`person-england-harthacnut`）王表作 `1040年3月—1042年6月8日`，与本库自 1035 年克努特卒后起算的 `1035—1042` 存 5 年口径差异；忏悔者爱德华（`person-england-edward-the-confessor`）王表作 `1042—1066`（卒于 1066 年 1 月 5 日），与本库既有 `1042—1065` 存跨年差异；爱德华四世（`person-england-edward-iv`）复辟段王表作 `1471—1483`（卒于 1483 年 4 月 9 日），与本库既有 `1471—1482` 存 1 年差异；安妮女王（`person-england-anne`）1707 年后继任大不列颠女王至 1714 年，本库止于 1707 年英格兰王国终年。
3. **法兰克王国**：克洛维一世至虔诚者路易等 19 位君主在既有数据中普遍采用「不与后任同年重叠」的 `-1` 年终年口径（如克洛维一世 `481—510` 对应王表 `c. 481–511`、达戈贝尔特一世 `629—638` 对应王表奥斯特拉西亚起算 `623—639` / 纽斯特里亚 `629—639`、希尔德贝尔特三世在 Wikipedia 因计入养子希尔德贝尔特而编号作 `Childebert IV "the Just"` `695—711`、查理曼 `768—770 / 771—813` 对应王表 `768–771 / 771–814`、希尔佩里克二世分段 `715—717; 719—720` 对应王表 `715–721` 含克洛泰尔四世对立期）；洛泰尔一世、德意志人路易（表内作 `Louis II "the German"`）与秃头查理（表内作 `Charles II "the Bald"`）均如实对应表内 840—843 内战与 843 年《凡尔登条约》分治条目。
4. **基辅罗斯**：奥尔加摄政（`945—964` vs `945—962`）、斯维亚托斯拉夫亲政（`964—972` vs `962—972`）及伊贾斯拉夫一世（`1054—1073`，含 1068—1069 被逐与 1077—1078 复立）均注明口径差异；且因 `source-franklin-shepard-rus-2014` 止于 1200 年，1236—1240 年的雅罗斯拉夫二世与米哈伊尔严格仅引 `source-martin-medieval-russia-2007`（Ch. 4），不越界引用。
5. **第一保加利亚、卡斯蒂利亚与莱昂**：阿斯帕鲁赫与特尔韦尔披露王表多口径并列（`681—约701 / 680—700`、`700—721 / 约701—约718`）；卡斯蒂利亚贝伦加拉（`person-castile-berenguela`）披露王表作 `Berengaria` 及 1217 年嗣位禅让细节、斐迪南三世（`person-castile-ferdinand-iii`）注明 1230 年后继任至 1252 年；莱昂拉米罗二世（`person-leon-ramiro-ii`）披露王表 `931—950` 与本库 `931—951` 跨年差异，阿方索六世（`person-leon-alfonso-vi`）披露 1065—1072 首段在位。
6. **萨珊、塞尔柱、萨法维与帖木儿**：萨珊纳尔塞（`293—302` vs `293—303`）、霍尔米兹德二世（`302—309` vs `303—309`）、佩罗兹一世（`457—484` vs `459—484`）与霍斯劳二世（`590; 591—628` 巴赫拉姆·楚宾插曲 vs 连续 `590—628`）；塞尔柱马立克沙二世（王表 `1104年12月—1105年2月` vs 本库 `1105`）、艾哈迈德·桑贾尔（大塞尔柱苏丹 `1118—1157` 含 `1153—1156` 被俘 vs 本库自 1097 领呼罗珊起算 `1097—1153`）、苏莱曼沙（王表 `Suleiman-Shah` `1159—1160` vs 本库 `1159—1161`）、阿尔斯兰沙（`1160—1176` vs `1161—1176`）与图格里勒三世（王表分记 `1176—1191` 与 `1192—1194` 含 1191 年克孜勒·阿尔斯兰争位 vs 本库连续 `1176—1194`）；萨法维侯赛因（`person-safavid-sultan-husayn`）按 Wikipedia 实测表头记作 `Hussain（Sultan Husayn）`；帖木儿沙哈鲁赫（1405 赫拉特 / 1409 统合）、阿布·赛义德（1451 撒马尔罕 / 1459 赫拉特）与侯赛因·拜卡拉（1469/1470—1506）均如实注明。

---

## 五、`source-imber-ottoman-empire-2009` 落地页与 DOI 复核结果

于 `2026-12-01` 再次对 `source-imber-ottoman-empire-2009`（Colin Imber, *The Ottoman Empire, 1300–1650: The Structure of Power*, 2nd ed., 2009；`https://doi.org/10.1007/978-1-137-01406-1`）执行复核：

1. **DOI 跳转与 Crossref 状态未变**：`https://doi.org/10.1007/978-1-137-01406-1` 仍重定向至 `https://link.springer.com/book/10.1007/978-1-137-01406-1` 并返回 HTTP 404；Crossref API 对第 2 版 DOI 及全书 10 章元数据依然正常返回，而对 Bloomsbury 第 3 版全部 ISBN（平装 `9781352004137`、精装 `9781352004960`、电子书 `9781352004144`）仍返回 `0` 条记录。
2. **Bloomsbury 官网直连仍不可达**：Node `fetch` 与 Playwright 无头 Chromium 访问 `https://www.bloomsbury.com/uk/ottoman-empire-13001650-9781352004137/` 均在连接阶段返回 `fetch failed` / `net::ERR_CONNECTION_CLOSED`，无法在线实测确认 HTTP 200 落地页。
3. **处置结论**：继续保持阶段 6（四）（五）既有审慎口径（维持 `source-imber-ottoman-empire-2009` 既有 Crossref 注册 DOI 与安全章名定位），且本批奥斯曼 36 位苏丹与 36 条任期不新增对该 404 DOI 的依赖，改由经实测核验的 *The Cambridge History of Turkey* 第 1—4 卷、Bosworth *The New Islamic Dynasties*、`source-kastritsis-sons-bayezid-2007` 与 `source-ottoman-rulers` 共同支撑。

---

## 六、证据预算收紧与质量门禁结果

| 维度 | 阶段 6（五）基线 | 阶段 6（六）收口后 | 变化说明 |
| --- | ---: | ---: | --- |
| `entities` 无定位 / 部分定位 | `0` / `0` | **`0` / `0`** | 保持全库 171 实体 100% 全引用已定位 |
| `persons` 无定位 / 部分定位 | `590` / `0` | **`270` / `0`** | 清零欧洲、西亚、北非与帖木儿 15 政权 320 位人物（已定位 `1338 / 1608`） |
| `reigns` 无定位 / 部分定位 | `626` / `0` | **`281` / `0`** | 清零 15 政权 345 条任期（已定位 `1366 / 1647`） |
| `geographicSnapshots` 无定位 / 部分定位 | `0` / `0` | **`0` / `0`** | 保持全库 254 点位 100% 全引用已定位 |
| `reignVacancies` / `regions` / `relationships` / `events` 无定位 | `0` / `0` / `0` / `0` | **`0` / `0` / `0` / `0`** | 全维度零无定位维持 |
| 全库来源总数 | `808` | **`812`** | `+13` 新增 Crossref 核验 DOI，`-9` 失效/退役旧来源 |
| 全库重复 URL 组数 | `0` | **`0`** | 回归测试永久锁定全库零重复 URL |

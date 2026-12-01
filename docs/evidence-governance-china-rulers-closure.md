# 阶段 6 · 数据证据治理收口（五）：全库中国政权人物与任期 100% 证据定位闭环与全库历史重复 URL 清零记录

本文件记录阶段 6 第五批全库数据证据治理工作，承接[数据证据治理收口（一）](evidence-governance-world-geo-vacancies.md)、[数据证据治理收口（二）](evidence-governance-china-geo-closure.md)、[数据证据治理收口（三）](evidence-governance-world-geo-partial-closure.md)与[数据证据治理收口（四）](evidence-governance-entities-closure.md)，履行 [`ROADMAP.md`](../ROADMAP.md) 持续压降人物与任期无定位债务及 [`docs/data-contract.md`](./data-contract.md) 第 7 节来源口径约束。

本批新增 **`10`** 项经在线核验的权威来源写入 [`src/data/source/sources/evidence-governance-china-rulers-closure.json`](../src/data/source/sources/evidence-governance-china-rulers-closure.json)，同时合并与清理全库遗留的 **`5`** 对跨文件重复 URL（移除 `7` 项旧重复/悬空来源 ID，新增 `2` 项规范合并来源 ID，净减 `5` 项；全库总来源由 `803` 调整为 **`808`**，实现**全库零重复 URL**、本批新增 10 项来源零悬空未使用条目）：

- **4 项维基文库正史与西南方志典籍原典**（全部经 `zh.wikisource.org` MediaWiki API 实测核验根页面与卷次正文）：《北史》《南史》《南诏野史（胡蔚本）》《滇载记》（与前期已核验的二十四史其余正史、《清史稿》及《资治通鉴》合计 28 部典籍、465 卷/页维基文库在线正文协同覆验全部中国政权人物与任期）；
- **6 项学术专著与论文 DOI**（全部经 Crossref API 实测核验 DOI、卷期/章节目录与页码）：Yun Kuen Lee 2002（先秦商周断代 *Asian Perspectives* 41(1)）、《渤海新史》（*A New History of Parhae*，Brill 2012）、Sam van Schaik《吐蕃史》（*Tibet: A History*，Yale UP 2011）、Christian Daniels 2021（南诏史 JSEAS）与 2023（大理史 JSEAS）、以及《剑桥中国史》第 10 卷上册（晚清 1800—1911，Cambridge UP 1978）。

核心收口成果如下：

1. **全库 71 个中国政权全部 470 位人物与 470 条任期实现 100% 全引用已定位**：一次性闭环余下 70 个中国政权的 **`465`** 位无定位人物与 **`465`** 条无定位任期（连同阶段 6（四）已闭环的南明 5 人物 + 5 任期，全库 71 个中国政权合计 470 人物 + 470 任期达到 0 无定位、0 部分定位），彻底替换中国人物与任期上残留的 15 项低阶/泛化无定位来源（`source-moe-emperor-chronology`、`source-wikipedia-sixteen-rulers`、`source-ucsd-imperial-reigns`、`source-ucsd-five-dynasties`、`source-chinese-monarchs-reference`、`source-ucsd-late-imperial-reigns`、`source-wikipedia-dali-rulers`、`source-wikipedia-balhae-rulers`、`source-wikipedia-nanzhao-rulers`、`source-wikipedia-tibetan-rulers`、`source-wikipedia-mongol-rulers`、`source-ctext-shiji-xia`、`source-dpm-later-jin`、`source-ibiblio-cixi`、`source-ccdi-xin-fall`），并为商周 `source-cambridge-ancient-china` 补齐精确章节与页码。
2. **收紧证据预算与部分定位防回退门禁**：[`scripts/check-source-evidence.ts`](../scripts/check-source-evidence.ts) 将 `SOURCE_EVIDENCE_BUDGET.persons` 由 `1055` 收紧至 **`590`**、`SOURCE_EVIDENCE_BUDGET.reigns` 由 `1091` 收紧至 **`626`**（余下缺口全部位于 37 个世界政权），并在 `SOURCE_EVIDENCE_PARTIAL_BUDGET` 中新增 **`persons: 0`** 与 **`reigns: 0`**，永久阻止人物与任期出现任何部分定位退化。
3. **全库 5 对历史重复 URL 清零**：彻底合并或清除前期批次遗留的 5 对共享 URL 来源，在 [`tests/source-evidence-rules.test.ts`](../tests/source-evidence-rules.test.ts) 中新增全库规范化 URL 唯一性断言，永久锁定全库零重复 URL。
4. **评估核查 `source-imber-ottoman-empire-2009` 落地页 404 债务**：经 Crossref API、DOI 重定向、Bloomsbury 3rd ed. ISBN 查询及无头浏览器实测，记录其真实网络与 DOI 注册状态（见第五节），在缺乏可稳定在线核验的新 DOI 或可访问 Bloomsbury 页面前保持既有安全口径，不凭猜测替换未核验链接。

---

## 一、新增 10 项在线核验权威来源清单

全部写入 [`src/data/source/sources/evidence-governance-china-rulers-closure.json`](../src/data/source/sources/evidence-governance-china-rulers-closure.json)，零悬空未使用条目、与全库其他来源零重复 URL：

| 来源 ID | 来源类型 | 书名 / 篇名 | 在线核验结果 | 主要用途 |
| --- | --- | --- | --- | --- |
| `source-wikisource-beishi` | `primary` | 李延寿《北史》（维基文库点校本） | `zh.wikisource.org` HTTP 200，已核卷 4、5 | 北魏幼主元钊、西魏三帝本纪 |
| `source-wikisource-nanshi` | `primary` | 李延寿《南史》（维基文库点校本） | `zh.wikisource.org` HTTP 200，已核卷 8 | 南朝梁豫章王萧栋、贞阳侯萧渊明 |
| `source-wikisource-nanzhao-yeshi` | `primary` | 倪辂、杨慎辑，胡蔚订正《南诏野史（胡蔚本）》（维基文库本） | `zh.wikisource.org` HTTP 200（39,291 字全文实测核验） | 大理 23 位君主（段思平至段兴智、高昇泰）年号与在位起讫 |
| `source-wikisource-dianzaiji` | `primary` | 杨慎《滇载记》（维基文库本） | `zh.wikisource.org` HTTP 200，已核南诏与大理段 | 南诏晚期隆舜/舜化贞及大理关键君主互证 |
| `source-lee-early-china-chronology-2002` | `secondary` | Yun Kuen Lee, *Building the Chronology of Early Chinese History*, *Asian Perspectives* 41(1), 2002 | Crossref DOI `10.1353/asi.2002.0006` 200，pp. 15–42 | 商周早期王年估年与学界断代分歧披露 |
| `source-new-history-parhae-2012` | `secondary` | Northeast Asian History Foundation (ed.), *A New History of Parhae*, Brill, 2012 | Crossref DOI `10.1163/9789004242999` 200，全书目录与页码核验 | 渤海 15 王王表（pp. 189–195），尤其两《唐书》阙载的大玮瑎 |
| `source-van-schaik-tibet-2011` | `secondary` | Sam van Schaik, *Tibet: A History*, Yale UP, 2011 | Crossref DOI `10.12987/9780300172171` 200，Ch. 1–3 页码核验 | 吐蕃赤松德赞至朗达玛（与 Beckwith 1987 互证） |
| `source-daniels-nanzhao-2021` | `secondary` | Christian Daniels, *Nanzhao as a Southeast Asian kingdom, c.738–902*, JSEAS 52(2), 2021 | Crossref DOI `10.1017/S0022463421000424` + Cambridge Core 200，pp. 188–213 | 南诏建国（738）与 902 年终结学术互证 |
| `source-daniels-dali-2023` | `secondary` | Christian Daniels, *Buddhist kingship and governance in the Dali Kingdom, 1140s to 1200*, JSEAS 54(4), 2023 | Crossref DOI `10.1017/S0022463423000747` + Cambridge Core 200，pp. 590–620 | 后理时期段正严晚年（1140年代动荡与1147年禅位背景）、段正兴、段智兴佛教王权及高氏相国共治体制（1140s—1200） |
| `source-cambridge-china-v10p1-1978` | `secondary` | John K. Fairbank (ed.), *The Cambridge History of China, Vol. 10, Part 1: Late Ch'ing, 1800–1911*, 1978 | Crossref DOI `10.1017/CHOL9780521214476` + Cambridge Core 200，目录核验 | 晚清慈安、慈禧两宫垂帘听政与咸丰至宣统世系（Ch. 9 Liu pp. 409–490；Genealogical chart pp. 666–668） |

---

## 二、70 个中国政权（465 人物 + 465 任期）分组闭环明细

全库 71 个中国政权中，南明（`polity-cn-southern-ming`，5 人物 + 5 任期）已于阶段 6（四）完成闭环；本批将余下全部 **70** 个中国政权的 **465** 位人物与 **465** 条任期全部补齐经在线正文实测核验的精确 `locator`：

### 1. 先秦与秦汉（8 个政权，81 人物 / 81 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源 |
| --- | --- | ---: | ---: | --- |
| `polity-cn-xia` | 夏 | 2 | 2 | `source-wikisource-shiji`、`source-oxford-xia-debate` |
| `polity-cn-shang` | 商 | 10 | 10 | `source-wikisource-shiji`、`source-cambridge-ancient-china`、`source-lee-early-china-chronology-2002` |
| `polity-cn-western-zhou` | 西周 | 12 | 12 | `source-wikisource-shiji`、`source-cambridge-ancient-china`、`source-lee-early-china-chronology-2002` |
| `polity-cn-eastern-zhou` | 东周 | 25 | 25 | `source-wikisource-shiji` |
| `polity-cn-qin` | 秦 | 3 | 3 | `source-wikisource-shiji`、`source-cambridge-china-v1-1986` |
| `polity-cn-western-han` | 西汉 | 14 | 14 | `source-wikisource-hanshu`、`source-wikisource-shiji` |
| `polity-cn-xin` | 新 | 1 | 1 | `source-wikisource-hanshu`、`source-cambridge-china-v1-1986` |
| `polity-cn-eastern-han` | 东汉 | 14 | 14 | `source-wikisource-hou-hanshu` |

### 2. 三国、两晋与十六国（21 个政权，94 人物 / 94 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源 |
| --- | --- | ---: | ---: | --- |
| `polity-cn-cao-wei` | 曹魏 | 5 | 5 | `source-wikisource-sanguozhi` |
| `polity-cn-shu-han` | 蜀汉 | 2 | 2 | `source-wikisource-sanguozhi` |
| `polity-cn-eastern-wu` | 孙吴 | 4 | 4 | `source-wikisource-sanguozhi` |
| `polity-cn-western-jin` | 西晋 | 4 | 4 | `source-wikisource-jinshu` |
| `polity-cn-eastern-jin` | 东晋 | 11 | 11 | `source-wikisource-jinshu` |
| `polity-cn-former-liang` | 前凉 | 9 | 9 | `source-wikisource-jinshu` |
| `polity-cn-cheng-han` | 成汉 | 5 | 5 | `source-wikisource-jinshu` |
| `polity-cn-han-zhao` | 汉赵（前赵） | 6 | 6 | `source-wikisource-jinshu` |
| `polity-cn-later-zhao` | 后赵 | 7 | 7 | `source-wikisource-jinshu`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-former-yan` | 前燕 | 3 | 3 | `source-wikisource-jinshu` |
| `polity-cn-former-qin` | 前秦 | 6 | 6 | `source-wikisource-jinshu` |
| `polity-cn-later-qin` | 后秦 | 3 | 3 | `source-wikisource-jinshu` |
| `polity-cn-later-yan` | 后燕 | 5 | 5 | `source-wikisource-jinshu`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-western-qin` | 西秦 | 4 | 4 | `source-wikisource-jinshu`、`source-wikisource-zizhi-tongjian`、`source-wikisource-weishu` |
| `polity-cn-later-liang-lu` | 后凉 | 4 | 4 | `source-wikisource-jinshu`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-southern-liang-tufa` | 南凉 | 3 | 3 | `source-wikisource-jinshu` |
| `polity-cn-northern-liang` | 北凉 | 3 | 3 | `source-wikisource-jinshu`、`source-wikisource-weishu`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-southern-yan` | 南燕 | 2 | 2 | `source-wikisource-jinshu` |
| `polity-cn-western-liang` | 西凉 | 3 | 3 | `source-wikisource-jinshu`、`source-wikisource-zizhi-tongjian`、`source-wikisource-weishu` |
| `polity-cn-hu-xia` | 夏（胡夏） | 3 | 3 | `source-wikisource-jinshu`、`source-wikisource-weishu`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-northern-yan` | 北燕 | 2 | 2 | `source-wikisource-jinshu`、`source-wikisource-weishu`、`source-wikisource-zizhi-tongjian` |

### 3. 南北朝（9 个政权，55 人物 / 55 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源 |
| --- | --- | ---: | ---: | --- |
| `polity-cn-northern-wei` | 北魏 | 14 | 14 | `source-wikisource-weishu`、`source-wikisource-beishi` |
| `polity-cn-eastern-wei` | 东魏 | 1 | 1 | `source-wikisource-weishu` |
| `polity-cn-western-wei` | 西魏 | 3 | 3 | `source-wikisource-beishi`、`source-wikisource-zhoushu` |
| `polity-cn-northern-qi` | 北齐 | 6 | 6 | `source-wikisource-beiqishu` |
| `polity-cn-northern-zhou` | 北周 | 5 | 5 | `source-wikisource-zhoushu` |
| `polity-cn-liu-song` | 刘宋 | 8 | 8 | `source-wikisource-songshu` |
| `polity-cn-southern-qi` | 南齐 | 7 | 7 | `source-wikisource-nanqishu` |
| `polity-cn-liang` | 梁 | 6 | 6 | `source-wikisource-liangshu`、`source-wikisource-nanshi` |
| `polity-cn-chen` | 陈 | 5 | 5 | `source-wikisource-chenshu` |

### 4. 隋唐与五代十国（18 个政权，80 人物 / 80 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源 |
| --- | --- | ---: | ---: | --- |
| `polity-cn-sui` | 隋 | 3 | 3 | `source-wikisource-suishu` |
| `polity-cn-tang` | 唐 | 21 | 21 | `source-wikisource-jiu-tangshu`、`source-wikisource-xin-tangshu` |
| `polity-cn-wu-zhou` | 武周 | 1 | 1 | `source-wikisource-jiu-tangshu`、`source-wikisource-xin-tangshu` |
| `polity-cn-later-liang-zhu` | 后梁 | 3 | 3 | `source-wikisource-jiu-wudaishi`、`source-wikisource-xin-wudaishi` |
| `polity-cn-later-tang` | 后唐 | 4 | 4 | `source-wikisource-jiu-wudaishi` |
| `polity-cn-later-jin` | 后晋 | 2 | 2 | `source-wikisource-jiu-wudaishi` |
| `polity-cn-later-han` | 后汉 | 2 | 2 | `source-wikisource-jiu-wudaishi` |
| `polity-cn-later-zhou` | 后周 | 3 | 3 | `source-wikisource-jiu-wudaishi` |
| `polity-cn-yang-wu` | 吴 | 4 | 4 | `source-wikisource-xin-wudaishi` |
| `polity-cn-southern-tang` | 南唐 | 3 | 3 | `source-wikisource-xin-wudaishi` |
| `polity-cn-wuyue` | 吴越 | 5 | 5 | `source-wikisource-xin-wudaishi` |
| `polity-cn-min` | 闽 | 6 | 6 | `source-wikisource-xin-wudaishi`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-ma-chu` | 楚 | 6 | 6 | `source-wikisource-xin-wudaishi`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-former-shu` | 前蜀 | 2 | 2 | `source-wikisource-xin-wudaishi` |
| `polity-cn-later-shu` | 后蜀 | 2 | 2 | `source-wikisource-xin-wudaishi` |
| `polity-cn-southern-han` | 南汉 | 4 | 4 | `source-wikisource-xin-wudaishi` |
| `polity-cn-jingnan` | 荆南（南平） | 5 | 5 | `source-wikisource-xin-wudaishi`、`source-wikisource-zizhi-tongjian` |
| `polity-cn-northern-han` | 北汉 | 4 | 4 | `source-wikisource-xin-wudaishi`、`source-wikisource-song-shi` |

### 5. 吐蕃、渤海、南诏与大理（4 个政权，57 人物 / 57 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源 |
| --- | --- | ---: | ---: | --- |
| `polity-tibet-empire` | 吐蕃 | 9 | 9 | `source-wikisource-jiu-tangshu`、`source-wikisource-xin-tangshu`、`source-beckwith-tibetan-empire-1987`、`source-dotson-old-tibetan-annals-2009`、`source-van-schaik-tibet-2011` |
| `polity-balhae` | 渤海国 | 15 | 15 | `source-wikisource-jiu-tangshu`、`source-wikisource-xin-tangshu`、`source-wikisource-liao-shi`、`source-new-history-parhae-2012` |
| `polity-nanzhao` | 南诏 | 10 | 10 | `source-wikisource-xin-tangshu`、`source-wikisource-zizhi-tongjian`、`source-wikisource-dianzaiji`、`source-daniels-nanzhao-2021` |
| `polity-dali` | 大理 | 23 | 23 | `source-wikisource-nanzhao-yeshi`、`source-wikisource-dianzaiji`、`source-wikisource-song-shi`、`source-wikisource-yuan-shi`、`source-hayashi-nanzhao-dali-1999`、`source-daniels-dali-2023` |

### 6. 辽宋夏金、大蒙古国、元明后金清（10 个政权，98 人物 / 98 任期）

| 实体 ID | 政权名称 | 人物数 | 任期数 | 核验后采用来源 |
| --- | --- | ---: | ---: | --- |
| `polity-cn-liao` | 辽 | 9 | 9 | `source-wikisource-liao-shi` |
| `polity-cn-northern-song` | 北宋 | 9 | 9 | `source-wikisource-song-shi` |
| `polity-cn-western-xia` | 西夏 | 10 | 10 | `source-wikisource-song-shi`、`source-wikisource-jin-shi`、`source-cambridge-alien-regimes` |
| `polity-cn-jin` | 金 | 10 | 10 | `source-wikisource-jin-shi` |
| `polity-cn-southern-song` | 南宋 | 9 | 9 | `source-wikisource-song-shi` |
| `polity-mongol-empire` | 大蒙古国 | 9 | 9 | `source-wikisource-yuan-shi`、`source-cambridge-alien-regimes` |
| `polity-cn-yuan` | 元 | 11 | 11 | `source-wikisource-yuan-shi` |
| `polity-cn-ming` | 明 | 16 | 16 | `source-wikisource-mingshi` |
| `polity-cn-later-jin-jurchen` | 后金 | 2 | 2 | `source-wikisource-qing-shi-gao`、`source-cambridge-china-v9p1-2002` |
| `polity-cn-qing` | 清 | 13 | 13 | `source-wikisource-qing-shi-gao`、`source-cambridge-china-v10p1-1978`、`source-cambridge-china-v11-1980` |

---

## 三、在线正文实测核验与正史卷次/年号/殿名纠偏记录

全部 465 位人物的正史与编年引用均通过 `zh.wikisource.org` MediaWiki API 批量拉取所引全部正史/典籍原文缓存并执行逐条正文、卷次、年号、月份、宫殿与世系核对，拦截并纠正了以下常见凭记忆错配问题：

1. **先秦夏商周异名、卷次分歧与两套断代方案归属纠偏**：《史记·卷二·夏本纪》书夏桀为「桀走鸣条，遂放而死」（未书「南巢」）；《史记·卷三·殷本纪》书康丁为「帝庚丁」、书文丁为「帝太丁」；《史记·卷四·周本纪》书周僖王为「釐王」、书周贞定王为「定王介」，且《周本纪》记周襄王「三十二年崩」而《卷十四·十二诸侯年表》作「三十三年/前 619 年襄王崩」，《卷十四》周敬王止于「四十三年/前 477 年敬王崩」（不含前 476 年）、景王二十五年（前 520 年）不书王子猛之名；《周本纪》与《卷十五·六国年表》均记周元王在位八年（前 476—前 469），仅周烈王《周本纪》作十年崩而《六国年表》作七年（前 375—前 369），均在 `locator` 中如实披露；夏商早中期及西周共和前不虚构正史公历纪年，并逐王厘清 **Shaughnessy 1999（《剑桥中国先秦史》`10.1017/CHOL9780521470308`）** 与 **夏商周断代工程 / Yun Kuen Lee 2002（`10.1353/asi.2002.0006`, pp. 15–42）** 两套断代口径的真实归属，杜绝混挂：
   - **晚商九王（`polity-cn-shang`）**：Lee 2002 评述的夏商周断代工程晚商年表实际为武丁 **前 1250—前 1192**（在位 59 年）、祖庚/祖甲/廪辛/康丁四王合年 **前 1191—前 1148**（断代工程未单列四王各自精确年段）、武乙 **前 1147—前 1113**、文丁 **前 1112—前 1102**、帝乙 **前 1101—前 1076**、帝辛 **前 1075—前 1046**；本批全部修正 9 王人物与任期的 `source-lee-early-china-chronology-2002` `locator` 及对应 `confidenceNote`，如实写出断代工程实际年段并明确披露与本库沿用既有估年（武丁前 1250—前 1189、祖庚前 1188—前 1178 等）的口径差异，消除原 `confidenceNote` 中「采用所引来源的通行口径」的自相矛盾；
   - **西周共和前十王（`polity-cn-western-zhou`）**：经 Crossref API 核验 `10.1017/chol9780521470308.002`（*Introduction*, Loewe & Shaughnessy, pp. 1–36，内含 Edward L. Shaughnessy *"Calendar and Chronology"*, pp. 19–29）与 `10.1017/chol9780521470308.007`（Ch. 5 *Western Zhou History*, pp. 292–351），确认本库既有成王至厉王年代（前 1042—前 1006、前 1005—前 978、前 977—前 957、前 956—前 918、前 917—前 900、前 899—前 873、前 872—前 866、前 865—前 858、前 857—前 842）实际源自 Shaughnessy 方案（其武王作前 1049/1045—前 1043，以约前 1045 年为克商年），而 Lee 2002 评述的夏商周断代工程西周表为武王前 1046—前 1043、成王前 1042—前 1021、康王前 1020—前 996、昭王前 995—前 977、穆王前 976—前 922、共王前 922—前 900、懿王前 899—前 892、孝王前 891—前 886、夷王前 885—前 878、厉王前 877—前 841；本批同步修正全部 10 王人物与任期的 `source-cambridge-ancient-china`、`source-lee-early-china-chronology-2002` `locator` 及 `confidenceNote`，精确归属两套断代方案并如实披露分歧（周穆王《史记·卷四》实测原文确作「作《臩命》」）。
2. **两汉分卷、水名与年号核实**：《汉书·卷一·高帝纪》书「即皇帝位于氾水之阳」（非成皋「汜水」）；《卷三·高后纪》不书前少帝即位月份，《卷四·文帝纪》作「闰月己酉」（后九月）；西汉孺子婴明确双引《汉书·卷九十九上》（居摄元年/公元 6 年立、初始元年/公元 8 年十一月王莽受禅）与《卷九十九中》（始建国元年/公元 9 年正月朔去汉号）；《后汉书·卷六》冲帝与质帝段均书年号为「永嘉元年」（非「永憙」），质帝崩与卷七桓帝即位均原文作「闰月」，卷八灵帝纪不书「永康元年十二月」（归卷七）；北乡侯刘懿与少帝刘辩无单独本纪，分别精确定位于《卷五—六》与《卷八—九》。
3. **十六国年号、讳称与卷次实测纠偏（全量 459 卷逐卷正文复核）**：
   - **成汉（`晋书·卷一百二十一`）**：李雄《卷一百二十一》不书「光熙元年」（书「僭即帝位，改年曰太武」）且记死于**咸和八年**（333，《通鉴》系咸和九年/334 年）；李班段不书六月/十月；李期本节作**咸康三年**（337）自缢死（下节李寿条与《通鉴》作咸康四年/338 年）；李寿作**咸康八年**（342，《通鉴》系建元元年/343 年）死，李势段不书「建元元年」；
   - **汉赵与后赵（`晋书·卷一百二—一百七`）**：汉赵《卷一百二—一百三》书晋元帝年号为「太兴元年」（非「大兴」），刘熙、石弘、石世《晋书》均避唐讳称「石季龙」（非「石虎」）；**《卷一百五》石勒与石弘段均书「咸和七年」**（《通鉴》系咸和八年/333 年）；**《卷一百六》石季龙废石弘称居摄赵天王书「咸康元年」**（335，《通鉴》系咸和九年/334 年）；
   - **后赵石鉴与石祗**：《晋书·卷一百七》石鉴未书「青龙」年号与十一月，故卷一百七 `locator` 严格按原文记「僭即位、在位一百三日」，另补引《资治通鉴·卷九十八》钉住永和五年（349）十一月即位、永和六年（350）正月改元青龙与闰月被杀；石祗永和六年（350）三月即帝位襄国改元永宁实载于**《资治通鉴·卷九十八》**（卷九十九始于永和七年/351 年），据此更正为 `卷九十八至卷九十九`；
   - **前凉（`晋书·卷八十六`）、前燕（`卷一百一十`）、前秦/后秦（`卷一百十二/一百十五/一百十六`）**：《卷八十六》不书张轨「建兴二年五月」、张重华/耀灵「永和九年」、张祚「永和十一年九月」，且记**张茂「太宁三年」卒**（《通鉴》系太宁二年/324 年）、**张祚于永和十年「僭称帝位」**（非仅称凉王）；《卷一百一十》记**慕容儁「永和五年」僭即燕王位**（《通鉴》系永和四年/348 年）；《卷一百十二》苻健、《卷一百十五》苻丕分别仅书在位四年/二年不书永和十一年/太元十一年，苻生书「改年寿光，时永和十二年也」且不书「升平元年」；《卷一百十六》姚苌书「以太元十八年死」（《通鉴》系太元十八年十二月/公历 394 年初）；
   - **后燕（`晋书·卷一百二十四`）、后凉（`卷一百二十二`）、南凉（`卷一百二十六`）、西凉（`卷八十七`）**：《卷一百二十四》记**慕容宝弑于「隆安三年」**（399，《通鉴》系隆安二年/398 年），**慕容盛承前系隆安三年先「以长乐王称制、改元建平」**旋僭即尊位改年长乐；《卷一百二十二》吕光死于安帝隆安三年，**吕纂书「隆安四年」即天王位、「元兴元年」死**（《通鉴》系 399—401 年），**吕隆书「元兴元年」即位、「元兴三年」灭**（《通鉴》系 401—403 年）；《卷一百二十六》秃发傉檀不书「元兴三年」「义熙四年」；《卷八十七》李暠记义熙元年改元建初，**卒年系建初十三年**（义熙十三年/417）而非直书「义熙十三年」；
   - **纠偏四处《晋书》「止于晋末/义熙末/元熙」失实表述**：实测原文确认《晋书·卷一百二十五》乞伏炽磐（元熙元年改元建弘、卷末书以**宋元嘉四年**死）、冯跋（详叙至元熙元年并附记至**宋元嘉七年**死）、《卷一百二十九》沮渠蒙逊（卷末书以**宋元嘉十年**死）及《卷一百三十》赫连勃勃（灞上称帝改元昌武未书义熙十四年，卷末书以**宋元嘉二年**死）均明确延续记载至刘宋元嘉年间，已全数依原文更正；
   - **西秦、北凉、胡夏、北燕之《魏书》与《通鉴》互证**：西秦乞伏暮末《魏书·卷九十九》避魏讳书「改年为永洪」（《通鉴》作「永弘」）；北凉沮渠牧犍《魏书·卷九十九》原文写作「牧犍」而非「茂虔」，年号书「改称承和元年」（《资治通鉴·卷一百二十二》作「改元永和」）；胡夏赫连昌/赫连定《魏书·卷九十五》实为铁弗刘虎传附赫连勃勃之子（非刘虎之子/弟），赫连昌原文书「改年永光」（《北史》《资治通鉴·卷一百二十》作「承光」）；北燕冯弘《魏书·卷九十七》（附弟文通）未书年号「太兴/大兴」，改由《资治通鉴·卷一百二十一》（元嘉七年九月嗣位）、《卷一百二十二》（元嘉八年正月改元大兴）至《卷一百二十三》（元嘉十三年五月奔高丽）精准承接。
4. **南北朝本纪归属**：北魏《魏书·卷十·孝庄纪》不书「十二月」，书永安三年冬尔朱兆（原文作尒朱兆）迁帝于晋阳、甲子崩于城内三级佛寺；《魏书·卷十一·废出三帝纪》仅含前废帝元恭、后废帝元朗与出帝元修，幼主元钊在《卷九—十》及《北史·卷四》，东海王/长广王元晔在《卷十—十一》；西魏三帝《魏书》不立纪，改引《北史·卷五》与《周书·卷一—三》；南朝梁豫章王萧栋与贞阳侯萧渊明引《南史·卷八》与《梁书·卷四—六》。
5. **隋唐与五代十国殿名、月次、世系与避讳校核**：
   - **隋炀帝《隋书·卷四》不书「大业十四年」**：原文记大业十三年（617）十一月唐公入京师遥尊帝为太上皇、立代王侑改元义宁，次年作**「（义宁）二年（618）三月……宇文化及……作乱，上崩于温室」**，已依原文更正；
   - 《旧唐书·卷三》太宗为「四月幸翠微宫、五月崩于含风殿」；《卷五》高宗避宋讳作「崩于真观殿」；《卷七》睿宗初立书「嗣圣元年」（不书「文明元年」）；**《卷十六》穆宗原文为「元和十五年正月丙午即皇帝位于太极殿东序」（非「闰正月」）**；《卷十八上》武宗未载崩逝宫殿名；**《卷十八下》宣宗原文为「崩于大明宫」而非「咸宁殿」**；
   - 后梁郢王朱友珪无本纪，且《旧五代史·卷八》仅记「友珪改元之二月十五日」未出年号字面，改元「凤历」明载于《新五代史·卷三》；
   - **后周世宗柴荣《旧五代史·卷一百一十九》原文为「癸巳，帝崩于万岁殿」而非「滋德殿」**（滋德殿为太祖郭威崩逝处），已据原文更正；
   - 《新五代史》十国世家（卷 61—70）严格按原文核正：吴世家（卷 61）沿用唐「天祐」纪年不书梁「开平」；南汉世家（卷 65）书「龑」（非「䶮」）与「大有十五年」（不书「番禺」「天福七年」），刘晟书「秋卒」；闽世家（卷 68）书王继鹏更名「昶」、王延羲更名「曦」（非「王羲」）；东汉世家（卷 70）书「承钧」（《宋史》作「钧」）；并彻底清除卷 62、64—70 原文不载的外借月次与年号，同步校正南唐（景子煜）、吴越（元瓘子佐/倧/俶，避宋讳省「弘」字）、闽（鏻子昶）、南汉（龑子玢/晟、晟子鋹）、荆南（从诲子保融/保勖、保融子继冲）与北汉（承钧养子继恩/继元）的世系归属标注。
6. **边疆与民族政权史料边界**：
   - **吐蕃**：《旧唐书·卷一百九十六上》记赤都松赞讨南境属国**「泥婆罗门」**等叛卒于军中（非「南诏」）；**《旧唐书·卷一百九十六上》记「天宝十四载，赞普乞黎苏笼猎赞死，大臣立其子婆悉笼猎赞为主」**（《新唐书·卷二百一十六上》作「乞黎苏笼腊赞死，子挲悉笼腊赞嗣」），据此明确乞黎苏笼猎/腊赞为赤德祖赞、其子**婆悉笼猎赞（挲悉笼腊赞）**方为赤松德赞（杜绝父子混称）；两《唐书》将赤德松赞与赤祖德赞合叙，故赤德松赞（`person-cn-tibet-empire-sadnalegs`）不伪引《唐书》，严格由 `source-beckwith-tibetan-empire-1987`（Ch. 6 & Table of Rulers pp. 226–230）与 `source-van-schaik-tibet-2011`（Ch. 3 pp. 41–60）支撑；
   - **渤海**：《旧唐书·卷一百九十九下》记大言义于元和八年授王、**十三年（818）告哀并册大明忠**（不书「817 年」）；《新唐书·卷二百一十九》书大嵩璘作「嵩邻」，且止于大玄锡咸通朝献、明言唐末失传；**大玮瑎（`person-cn-balhae-da-weijie`）两《唐书》与《辽史》皆阙载**，严禁伪引正史，仅引经目录核验的 `source-new-history-parhae-2012`（Timeline pp. 189–194；Lineage Chart p. 195）；末王大諲譔引《辽史·卷二》与《渤海新史》；
   - **南诏**：《新唐书·卷二百二十二上》未载异牟寻卒年，「元和三年，异牟寻死」载于**《卷二百二十二中》**，据此双引卷 222 上/中；《卷二百二十二中》仅书「法死……子舜化立」，未载乾宁四年与杨登弑君，该节严格归属《滇载记》；
   - **大理**：经核验《南诏野史（胡蔚本）》完整载录全部 23 位君主，其中太祖段思平条原文即书「天福丁酉二年」（仅前节杨干贞条误刻「天复」），段素顺改元原文作**「明政」**（非「明正」）；段思聪/素顺（968 vs 969）、段正兴/智兴（1171 vs 1172）、段智廉/智祥（1204 vs 1205）存在 1 年改元/即位口径差异，均在 `locator` 中如实披露；同时核对 `source-daniels-dali-2023`（*1140s to 1200*, pp. 590–620）正文与注 82，将 `person-dali-duan-zhengyan` 与 `reign-dali-duan-zhengyan` 的该文定位严格收窄至论文实际涉及内容——正文仅简述段正严朝（该文误作 `r. 1117–41`）至 1140 年代（约 1147 年）三十七部叛乱动荡，注 82 引《南诏野史》丁卯（1147）年禅位背景（不外推 1108—1147 全期），并在 `person-dali-duan-zhixing` / `reign-dali-duan-zhixing` 中披露该文作 `1172/1173—1200` 与本库 `1171—1200` 的差异；
   - **西夏**：《宋史·卷四百八十六》与《金史·卷一百三十四》正文均作**「纯佑」**（非「纯祐」），献宗德旺嗣立《宋史》仅书嘉定十六年不载十二月；《金史·卷一百三十四》止于李德旺，末主李睍仅引《宋史·卷四百八十六》与《剑桥中国史·辽西夏金元卷》。
7. **辽宋金元明清原文核实**：
   - 辽太祖《辽史·卷一》元年（907）正月即皇帝位、神册元年（916）二月上尊号建元神册；辽太宗《卷四》作「崩于栾城」（未书杀胡林）；**辽穆宗《卷七》应历十九年二月作「如怀州……驰还行宫，是夜遇弑」（非「怀州黑山」）**；景宗《卷九》作「次焦山、崩于行在」；道宗《卷二十六》作「如混同江、崩于行宫」；**辽天祚帝《卷二十七》于寿隆（寿昌）七年（1101）正月甲戌即皇帝位于柩前、二月改元乾统**（非二月即位）；
   - **金海陵王《金史·卷五》正隆六年十一月作「进兵扬州、会舟师于瓜洲渡，乙未完颜元宜等军反遇弑崩」（本纪未书「龟山寺」）**；
   - 南宋端宗与卫王昺《宋史·卷四十七》原文均作**「碙洲」**（非「碙州」），且卷四十七将景炎三年系于祥兴元年标题下；
   - 大蒙古国海迷失后《元史·卷二》仅书「三岁无君」未出其名，真名「斡兀立海迷失」与称制载于**《元史·卷一百一十四·后妃传一·钦淑皇后》**及《卷三·宪宗本纪》；元明宗《元史·卷三十一》作「次王忽察都之地……暴崩」（非「旺兀察都行宫」）；
   - 明太祖《明史·卷二》作「洪武元年春正月乙亥，祀天地于南郊，即皇帝位。定有天下之号曰明」（未书「应天府」），《卷三》作「闰月崩于西宫」；明光宗朱常洛附于**《明史·卷二十一》**（非卷二十二）；南明永历帝《明史·卷一百二十》原文记顺治三年**十月十四日监国肇庆、十一月自立伪号永历**（区分监国与自立月次）；
   - 《清史稿·卷一》太祖作「至爱鸡堡崩」（非「叆鸡堡」）；《卷三》太宗、《卷九》世宗、《卷二十》文宗本纪均未出现「清宁宫」「圆明园」「烟波致爽殿」字样，《卷四》世祖承前纪书「八年八月」即皇帝位于笃恭殿，严格按本纪原文表述；慈安、慈禧垂帘听政精确定位于**《清史稿·卷二百一十四·列传一·后妃》**与《卷二十一—二十四》本纪，慈禧晚年训政辅以《剑桥中国史》第 10 卷上册 Ch. 9 及第 11 卷 **Ch. 5 (Chang, 1890–8, pp. 274–338) 与 Ch. 7 (Ichiko, 1901–11, pp. 375–415)**。

---

## 四、全库遗留 5 对历史重复 URL 清零明细

清理全部 5 对前期跨文件共享同一规范化 URL 的历史来源，合并后全库 808 项来源实现 **0 重复 URL**：

| 序号 | 共享规范化 URL | 原重复来源对 | 清理与合并方案 | 影响记录迁移 |
| --- | --- | --- | --- | --- |
| 1 | `https://en.wikipedia.org/wiki/List_of_Thai_monarchs` | `source-ayutthaya-rulers`（`ayutthaya-kingdom.json`）<br>`source-sukhothai-rulers`（`sukhothai-kingdom.json`） | 移除两旧条目，于 `sources.json` 建立统一规范条目 `source-thai-monarchs`（经 HTTP 200 复核，`accessedAt: "2026-12-01"`） | 迁移阿瑜陀耶 28 处（12 人物均无定位 + 16 任期，其中 4 条原已带精确 locator 并予保留、余 12 条无定位）与素可泰 16 处（8 人物 + 8 任期，均保持原无定位状态），未定位项待世界人物批次精校 |
| 2 | `https://www.metmuseum.org/exhibitions/listings/2018/golden-kingdoms/exhibition-galleries` | `source-chimu-history`（`chimu-empire.json`）<br>`source-met-chimu-inca-conquest`（`relationship-networks-2.json`） | 保留 `source-chimu-history` 为唯一主条目，移除 `source-met-chimu-inca-conquest` | 迁移 `relationship-inca-chimu-war` 与 `event-inca-conquest-chimu-1470`（均保留原精确 locator） |
| 3 | `https://sahistory.org.za/article/political-changes-1750-1835` | `source-ndebele-history`（`ndebele-kingdom.json`）<br>`source-sahistory-zulu-ndebele`（`relationship-networks-2.json`） | 保留 `source-ndebele-history` 为唯一主条目并更新访问日期 `2026-12-01`（HTTP 200），移除 `source-sahistory-zulu-ndebele` | 迁移 `relationship-zulu-ndebele-war` 与 `event-ndebele-break-zulu-1821`（均保留原精确 locator） |
| 4 | `https://contents.history.go.kr/resources/common/pdf/A%20History%20of%20Korea_The%20Understanding%20Korea%20Series.pdf` | `source-history-korea-goryeo-mongol`（`sources.json`）<br>`source-history-korea-balhae-culture`（`sources.json`） | 合并为统一规范条目 `source-history-korea-nikh`（韩国国史编纂委员会英文通史 PDF，HTTP 200，`accessedAt: "2026-12-01"`） | 迁移 `relationship-yuan-goryeo-vassalage`（Ch. 5）与 `relationship-tang-balhae-cultural-exchange`（Ch. 3），保留精确章节 locator |
| 5 | `https://www.geonames.org/` | `source-geonames`（`sources.json`）<br>`source-p1-geonames`（`temporal-geography-p1.json`） | `source-geonames` 生产引用已在阶段 6（三）清零，现直接移除该冗余条目，保留 `source-p1-geonames` 唯一拥有该 URL | 无生产数据受影响（0 生产引用；既有回归测试断言已同步验证） |

---

## 五、`source-imber-ottoman-empire-2009` 落地页 404 债务专项核查结论

对 `source-imber-ottoman-empire-2009`（Colin Imber, *The Ottoman Empire, 1300–1650: The Structure of Power*, 2nd ed., Palgrave Macmillan, 2009；`url: "https://doi.org/10.1007/978-1-137-01406-1"`）执行全面在线接口与浏览器核查：

1. **Crossref 元数据仍有效，但 SpringerLink 落地页 404**：`api.crossref.org/works?filter=isbn:9780230574519` 仍完整返回全书及全部 10 章 DOI 元数据（含 `_1` Chronology、`_2` The Dynasty 等 11 条记录），但因 Palgrave Macmillan 旗下 Red Globe Press 历史书目整体转让予 Bloomsbury Publishing，`doi.org/10.1007/978-1-137-01406-1` 重定向至 `https://link.springer.com/book/10.1007/978-1-137-01406-1` 后返回 HTTP 404。
2. **Bloomsbury 2019 年第 3 版尚未注册 Crossref DOI**：实测查询第 3 版全部 ISBN（平装 `9781352004137`、精装 `9781352004960`、电子书 `9781352004144`）在 Crossref API 均返回 `0` 条记录；旧前缀试探 DOI `10.1057/978-1-352-00414-4` 亦在 Crossref 与 `doi.org` 返回 404。
3. **外部出版社与书目页当前无法在线实测确认 HTTP 200**：在本机网络环境下，`www.bloomsbury.com`、`lccn.loc.gov`、`search.worldcat.org` 与 `archive.org` 均在 TLS 握手阶段返回连接重置（`ECONNRESET`，Node `fetch` 与无头 Chromium 结果一致），`openlibrary.org` 页面重定向至人机验证（`/verify_human`）。
4. **审慎处置结论**：遵循「严禁在未在线实测确认 HTTP 200 落地页的情况下替换未知 URL」原则，本批暂保留 `source-imber-ottoman-empire-2009` 既有 Crossref 注册 DOI 及阶段 6（四）已锁定的安全章名定位 `Ch. 1 (Chronology)；Ch. 2 (The Dynasty)`（且 `polity-ottoman-empire` 另有经 HTTP 200 核验的 `source-ottoman-history` 与 `source-cambridge-turkey-v4-2008` 双重支撑），待 Bloomsbury 注册正式 DOI 或网络环境可直接实测 200 书目页时再行替换。

---

## 六、证据预算收紧与质量门禁结果

| 维度 | 阶段 6（四）基线 | 阶段 6（五）收口后 | 变化说明 |
| --- | ---: | ---: | --- |
| `entities` 无定位 / 部分定位 | `0` / `0` | **`0` / `0`** | 保持全库 171 实体 100% 全引用已定位 |
| `persons` 无定位 / 部分定位 | `1055` / `0` | **`590` / `0`** | 清零全部 70 个中国政权 465 位人物；新增 `partial: 0` 门禁 |
| `reigns` 无定位 / 部分定位 | `1091` / `0` | **`626` / `0`** | 清零全部 70 个中国政权 465 条任期；新增 `partial: 0` 门禁 |
| 中国政权人物与任期（71 政权） | 5 / 470 已定位 | **`470 / 470`（100%）** | 全库 71 个中国政权 470 人物 + 470 任期全部全引用已定位 |
| `geographicSnapshots` 无定位 / 部分定位 | `0` / `0` | **`0` / `0`** | 保持全库 254 点位 100% 全引用已定位 |
| `reignVacancies` / `regions` / `relationships` / `events` 无定位 | `0` / `0` / `0` / `0` | **`0` / `0` / `0` / `0`** | 全维度零无定位维持 |
| 全库来源总数 | `803` | **`808`** | `+10` 新增核验来源，`-5` 历史重复 URL 合并清零 |
| 全库重复 URL 组数 | `5` 对 | **`0`** | 回归测试永久锁定全库零重复 URL |

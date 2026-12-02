import { clampAtlasCamera, type AtlasCameraState } from "./atlasCamera";
import type { AtlasProjection, BrowseState, HistoricalYearBounds, ViewMode } from "./browseState";
import { fromOrdinal, toOrdinal } from "./chronology";
import type { RegionScope } from "./regionScope";

/** 文明图谱历史切片剧场中的单个镜头机位与史料导读。 */
export interface AtlasVoyageWaypoint {
  id: string;
  title: string;
  caption: string;
  /** 本机位重点点亮的已收录政权 ID（必须真实存在于对应年份）。 */
  highlightEntityIds: readonly string[];
  /** 机位基础镜头（3D 地球与 2D 平面由辅助函数自动校正仰角与边界）。 */
  camera: {
    longitude: number;
    latitude: number;
    zoom: number;
    pitch?: number;
    bearing?: number;
  };
  /** 是否在该机位自动点亮已校订政权关系弧线。 */
  showRelationships?: boolean;
  /** 自动导览在该机位的建议停留时长（毫秒）。 */
  dwellMs?: number;
}

/** 文明图谱「史诗历史切片镜头剧场」脚本。 */
export interface CuratedMomentVoyage {
  kicker: string;
  summary: string;
  waypoints: readonly AtlasVoyageWaypoint[];
}

/** 预设的经典历史时间切片，用于一键进入特定年份、范围与视图。 */
export interface CuratedMoment {
  id: string;
  year: number;
  title: string;
  subtitle: string;
  regionScope: RegionScope;
  viewMode: ViewMode;
  voyage?: CuratedMomentVoyage;
}

/** 覆盖青铜时代晚期至近代关键历史节点的 8 个精选切片及其文明图谱镜头剧场编排。 */
export const CURATED_MOMENTS: readonly CuratedMoment[] = [
  {
    id: "moment-late-bronze-age",
    year: -1250,
    title: "青铜晚期三邦",
    subtitle: "商王武丁殷墟鼎盛，同期并立新王国埃及与赫梯帝国（埃赫和约时代）",
    regionScope: { mode: "global" },
    viewMode: "atlas",
    voyage: {
      kicker: "公元前 1250 年 · 青铜时代晚期跨洲共时切片",
      summary:
        "从安阳殷墟西望尼罗河与安纳托利亚，观照东亚商朝与近东埃及—赫梯《永恒和约》时期的跨洲共时格局。",
      waypoints: [
        {
          id: "bronze-shang-yinxu",
          title: "安阳殷墟 · 商王武丁盛期",
          caption: "约公元前 1250 年，商朝定都殷墟，商王武丁时期甲骨卜辞与青铜礼器体系步入鼎盛。",
          highlightEntityIds: ["polity-cn-shang"],
          camera: { longitude: 114.4, latitude: 36.1, zoom: 4.1, pitch: 22, bearing: -4 },
          showRelationships: false,
          dwellMs: 5200
        },
        {
          id: "bronze-egypt-hatti",
          title: "尼罗河至哈图沙 · 埃及与赫梯和约时代",
          caption:
            "古埃及新王国拉美西斯二世与赫梯大王哈图西里三世于约前 1259 年缔结《永恒和约》后维持半世纪和平；东亚商朝与近东仅系共时并立，无直接政治往来记载。",
          highlightEntityIds: ["polity-egypt-new-kingdom", "polity-hittite-empire"],
          camera: { longitude: 33.2, latitude: 33.4, zoom: 3.35, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "bronze-eurasia-horizon",
          title: "前十三世纪中叶 · 跨洲青铜共时全览",
          caption:
            "放大至欧亚非尺度可见黄河中下游、尼罗河流域与安纳托利亚三大青铜文明在公元前 1250 年同期演进；未点亮区域不代表历史上无政权。",
          highlightEntityIds: [
            "polity-cn-shang",
            "polity-egypt-new-kingdom",
            "polity-hittite-empire"
          ],
          camera: { longitude: 74, latitude: 33, zoom: 2.0, pitch: 10, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        }
      ]
    }
  },
  {
    id: "moment-qin-unification",
    year: -221,
    title: "秦统一与欧亚",
    subtitle: "秦始皇建制，同期覆盖希腊-巴克特里亚、孔雀、塞琉古、安息、托勒密、迦太基与罗马共和国",
    regionScope: { mode: "global" },
    viewMode: "timeline",
    voyage: {
      kicker: "公元前 221 年 · 欧亚非古典共时切片",
      summary: "从咸阳出发西望阿姆河、恒河、两河与地中海，观照前 221 年欧亚非古典政权共时格局。",
      waypoints: [
        {
          id: "qin-xianyang",
          title: "关中咸阳 · 秦朝建制",
          caption: "公元前 221 年，秦并六国、定都咸阳，在全国推行郡县与皇帝制度。",
          highlightEntityIds: ["polity-cn-qin"],
          camera: { longitude: 108.7, latitude: 34.3, zoom: 4.1, pitch: 22, bearing: -4 },
          showRelationships: false,
          dwellMs: 5200
        },
        {
          id: "qin-maurya-west-asia",
          title: "阿姆河至两河 · 巴克特里亚、孔雀、塞琉古与安息",
          caption:
            "中亚阿姆河流域希腊-巴克特里亚王国与南亚孔雀帝国隔兴都库什山互通商路，西亚塞琉古与新兴安息帝国并立两河与伊朗高原。",
          highlightEntityIds: [
            "polity-greco-bactrian-kingdom",
            "polity-maurya-empire",
            "polity-seleucid-empire",
            "polity-parthian-empire"
          ],
          camera: { longitude: 62, latitude: 32, zoom: 2.65, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5400
        },
        {
          id: "qin-mediterranean-nile",
          title: "地中海与尼罗河 · 罗马、迦太基、托勒密与库施",
          caption:
            "西地中海罗马共和国与迦太基长期对峙；尼罗河流域托勒密王国与库施王国在下努比亚保持文化交流；大洋彼岸瓦哈卡谷地亦已矗立萨波特克蒙特阿尔万山顶都城。",
          highlightEntityIds: [
            "polity-roman-republic",
            "polity-carthage",
            "polity-ptolemaic-kingdom",
            "polity-kingdom-of-kush"
          ],
          camera: { longitude: 22, latitude: 31, zoom: 2.75, pitch: 16, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        }
      ]
    }
  },
  {
    id: "moment-han-silk-road",
    year: 100,
    title: "汉与贵霜丝路",
    subtitle: "东汉、贵霜、安息与罗马连通陆海丝路，同期并立扶南、阿克苏姆、萨波特克与蒂卡尔",
    regionScope: { mode: "global" },
    viewMode: "atlas",
    voyage: {
      kicker: "公元 100 年 · 欧亚丝路与跨洋并立",
      summary:
        "自洛阳、贝格拉姆与湄公河下游启程，循泰西封至罗马的已校订丝路贸易弧线西望，再转向红海与中美洲前古典晚期。",
      waypoints: [
        {
          id: "han-silk-corridor",
          title: "洛阳至贝格拉姆 · 东汉、贵霜与扶南",
          caption:
            "公元 100 年，东汉都洛阳、贵霜据贝格拉姆，经中亚—南亚通道形成已校订丝路贸易往来；南海彼端湄公河下游扶南王国亦在吴哥博雷—俄厄运河网兴起。",
          highlightEntityIds: [
            "polity-cn-eastern-han",
            "polity-kushan-empire",
            "polity-funan-kingdom"
          ],
          camera: { longitude: 94, latitude: 28, zoom: 2.7, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "han-parthia-rome",
          title: "泰西封至罗马 · 安息与罗马帝国",
          caption:
            "安息帝国据守伊朗高原与两河商道，与地中海的罗马帝国保持陆上转口贸易；次年安息王满屈再通使东汉。",
          highlightEntityIds: ["polity-parthian-empire", "polity-roman-empire"],
          camera: { longitude: 29, latitude: 37, zoom: 2.9, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "han-red-sea",
          title: "红海与尼罗河 · 阿克苏姆与库施",
          caption: "东非高地的阿克苏姆王国与尼罗河中游库施王国在红海贸易带附近同期并存。",
          highlightEntityIds: ["polity-aksumite-kingdom", "polity-kingdom-of-kush"],
          camera: { longitude: 36.5, latitude: 15.5, zoom: 3.9, pitch: 18, bearing: 0 },
          showRelationships: false,
          dwellMs: 5200
        },
        {
          id: "han-tikal",
          title: "瓦哈卡与佩滕 · 萨波特克蒙特阿尔万与蒂卡尔",
          caption:
            "大洋彼岸的中美洲，瓦哈卡谷地的萨波特克蒙特阿尔万政权与佩滕低地的玛雅城邦蒂卡尔已在同一世纪并行演进。",
          highlightEntityIds: ["polity-zapotec-monte-alban", "polity-maya-tikal"],
          camera: { longitude: -93.0, latitude: 17.1, zoom: 3.55, pitch: 16, bearing: 0 },
          showRelationships: false,
          dwellMs: 5400
        }
      ]
    }
  },
  {
    id: "moment-tang-abbasid",
    year: 751,
    title: "盛唐与阿拔斯",
    subtitle: "唐、吐蕃、阿拔斯哈里发与拜占庭东西并峙",
    regionScope: { mode: "global" },
    viewMode: "atlas",
    voyage: {
      kicker: "公元 751 年 · 欧亚盛世与交锋",
      summary: "从天宝十年的长安启程，依次巡览东亚朝贡交流、西南吐蕃南诏格局及欧亚西端帝国。",
      waypoints: [
        {
          id: "tang-east-asia",
          title: "长安与东亚诸邦 · 礼乐与交锋",
          caption: "751 年唐都长安，与渤海、统一新罗维持朝贡与文化交流，同年在西南与南诏爆发战事。",
          highlightEntityIds: [
            "polity-cn-tang",
            "polity-balhae",
            "polity-unified-silla",
            "polity-nanzhao"
          ],
          camera: { longitude: 114, latitude: 35, zoom: 3.2, pitch: 20, bearing: -4 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "tang-tibet-southwest",
          title: "青藏逻些 · 吐蕃与南诏结盟",
          caption: "吐蕃以逻些为中心雄踞高原；西洱河战后南诏转臣吐蕃，西南边疆格局由此重塑。",
          highlightEntityIds: ["polity-tibet-empire", "polity-nanzhao", "polity-cn-tang"],
          camera: { longitude: 97, latitude: 29, zoom: 3.7, pitch: 20, bearing: 0 },
          showRelationships: true,
          dwellMs: 5400
        },
        {
          id: "tang-west-eurasia",
          title: "欧亚西端 · 拜占庭与阿拔斯",
          caption:
            "欧亚西部，阿拔斯王朝新立并于中亚与唐交锋；拜占庭守望君士坦丁堡，与第一保加利亚并立。",
          highlightEntityIds: [
            "polity-byzantine-empire",
            "polity-abbasid-caliphate",
            "polity-first-bulgarian-empire"
          ],
          camera: { longitude: 35, latitude: 37, zoom: 3.15, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5400
        },
        {
          id: "tang-global-horizon",
          title: "八世纪中叶 · 跨洲共时全览",
          caption:
            "放大至大洲尺度可见，西非加纳、尼罗河中游马库里亚、南亚遮娄其与苏门答腊室利佛逝在欧亚非大陆海陆并行；大洋彼岸的安第斯高原亦正值瓦里与蒂瓦纳库盛期。",
          highlightEntityIds: [
            "polity-cn-tang",
            "polity-tibet-empire",
            "polity-byzantine-empire",
            "polity-chalukya-dynasty",
            "polity-srivijaya-empire",
            "polity-makuria-kingdom",
            "polity-ghana-empire"
          ],
          camera: { longitude: 52, latitude: 20, zoom: 1.9, pitch: 10, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        }
      ]
    }
  },
  {
    id: "moment-trans-saharan-nile",
    year: 973,
    title: "撒哈拉与尼罗河",
    subtitle: "加纳、加奥连通跨撒哈拉金道，法蒂玛开罗与马库里亚续行《巴克特协议》",
    regionScope: { mode: "global" },
    viewMode: "atlas",
    voyage: {
      kicker: "公元 973 年 · 跨撒哈拉—尼罗河走廊共时切片",
      summary:
        "从西非昆比萨利赫与加奥出发，沿黄金商道东望法蒂玛新都开罗与努比亚旧栋古拉，再放眼同期北宋与欧亚格局。",
      waypoints: [
        {
          id: "africa-sahel-ghana-gao",
          title: "西非萨赫勒 · 加纳（瓦加杜）与加奥",
          caption:
            "973 年加纳帝国据昆比萨利赫、加奥王国扼尼日尔河弯，经萨赫勒与跨撒哈拉商队中介网络将黄金北运至北非铸币市场。",
          highlightEntityIds: ["polity-ghana-empire", "polity-gao-kingdom"],
          camera: { longitude: -4.0, latitude: 16.5, zoom: 4.15, pitch: 20, bearing: 0 },
          showRelationships: true,
          dwellMs: 5400
        },
        {
          id: "africa-nile-fatimid-makuria",
          title: "尼罗河走廊 · 法蒂玛开罗与马库里亚旧栋古拉",
          caption:
            "法蒂玛哈里发穆仪兹入驻新都开罗之际，使节阿斯瓦尼访旧栋古拉觐见乔治二世，与马库里亚续行对等外交与交换框架《巴克特协议》。",
          highlightEntityIds: ["polity-fatimid-caliphate", "polity-makuria-kingdom"],
          camera: { longitude: 31.0, latitude: 24.0, zoom: 3.7, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "africa-eurasia-973",
          title: "十世纪后期 · 非洲与欧亚共时全览",
          caption:
            "十世纪后期，西非萨赫勒、尼罗河走廊与中亚喀喇汗、东亚北宋开封、苏门答腊室利佛逝及拜占庭并行演进；未点亮区域不代表历史上无政权。",
          highlightEntityIds: [
            "polity-ghana-empire",
            "polity-makuria-kingdom",
            "polity-fatimid-caliphate",
            "polity-byzantine-empire",
            "polity-karakhanid-khanate",
            "polity-cn-northern-song",
            "polity-srivijaya-empire"
          ],
          camera: { longitude: 54, latitude: 22, zoom: 1.9, pitch: 10, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        }
      ]
    }
  },
  {
    id: "moment-eurasian-realignment",
    year: 1271,
    title: "欧亚大变局",
    subtitle: "元朝建号，南宋、德里苏丹国、马蓬古布韦与欧洲诸国同现",
    regionScope: { mode: "global" },
    viewMode: "atlas",
    voyage: {
      kicker: "公元 1271 年 · 陆海格局重构",
      summary: "自草原上都与临安对峙出发，经德里、吴哥与苏门答腊，远眺印度洋黄金贸易与欧洲诸国。",
      waypoints: [
        {
          id: "yuan-east-asia",
          title: "上都建号与临安对峙",
          caption: "1271 年忽必烈建国号大元，以草原上都与江南南宋南北对峙，并和高丽确立宗藩关系。",
          highlightEntityIds: ["polity-cn-yuan", "polity-cn-southern-song", "polity-goryeo"],
          camera: { longitude: 120, latitude: 36, zoom: 3.45, pitch: 20, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "yuan-south-southeast-asia",
          title: "德里至苏门答腊 · 南亚与东南亚",
          caption:
            "同期南亚与东南亚上，德里苏丹国、蒲甘、素可泰、高棉帝国、占婆与以占碑为中心的晚期室利佛逝各自鼎立。",
          highlightEntityIds: [
            "polity-delhi-sultanate",
            "polity-pagan-kingdom",
            "polity-sukhothai-kingdom",
            "polity-khmer-empire",
            "polity-srivijaya-empire"
          ],
          camera: { longitude: 94, latitude: 15, zoom: 2.85, pitch: 16, bearing: 0 },
          showRelationships: false,
          dwellMs: 5200
        },
        {
          id: "yuan-indian-ocean-west",
          title: "印度洋金贸与欧亚西缘",
          caption:
            "东南非的马蓬古布韦与大津巴布韦通过印度洋中介贸易网连接基尔瓦苏丹国；西非萨赫勒并立马里与加奥，欧陆可见拜占庭与英格兰王国。",
          highlightEntityIds: [
            "polity-kilwa-sultanate",
            "polity-mapungubwe-kingdom",
            "polity-great-zimbabwe",
            "polity-byzantine-empire",
            "polity-kingdom-of-england"
          ],
          camera: { longitude: 26, latitude: 6, zoom: 2.2, pitch: 12, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        }
      ]
    }
  },
  {
    id: "moment-empire-turning-point",
    year: 1453,
    title: "帝国转折",
    subtitle: "明朝、奥斯曼与拜占庭共处历史转折年份",
    regionScope: { mode: "global" },
    viewMode: "timeline",
    voyage: {
      kicker: "公元 1453 年 · 东西帝国大转折",
      summary: "聚焦君士坦丁堡陷落的历史节点，再望明朝东亚—印度洋网络与美洲本土帝国的崛起。",
      waypoints: [
        {
          id: "turning-constantinople",
          title: "博斯普鲁斯海峡 · 君士坦丁堡陷落",
          caption: "1453 年奥斯曼苏丹穆罕默德二世攻破君士坦丁堡，延续千余年的拜占庭帝国终结。",
          highlightEntityIds: ["polity-ottoman-empire", "polity-byzantine-empire"],
          camera: { longitude: 29.0, latitude: 41.0, zoom: 4.35, pitch: 24, bearing: 8 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "turning-ming-ocean",
          title: "紫禁城、马六甲与印度洋 · 明朝对外网络",
          caption:
            "明朝定都北京，维系与朝鲜、琉球及海峡枢轴马六甲苏丹国的朝贡外交；中国瓷器亦经印度洋网络远抵东非基尔瓦。",
          highlightEntityIds: [
            "polity-cn-ming",
            "polity-joseon-dynasty",
            "polity-ryukyu-kingdom",
            "polity-malacca-sultanate",
            "polity-kilwa-sultanate"
          ],
          camera: { longitude: 88, latitude: 18, zoom: 2.25, pitch: 14, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        },
        {
          id: "turning-americas",
          title: "墨西哥谷地与安第斯 · 美洲帝国",
          caption: "西半球同年见证阿兹特克与普雷佩查的边境贸易，以及印加帝国以库斯科为中心的扩张。",
          highlightEntityIds: [
            "polity-aztec-empire",
            "polity-purepecha-empire",
            "polity-inca-empire"
          ],
          camera: { longitude: -86, latitude: 4, zoom: 2.65, pitch: 14, bearing: 0 },
          showRelationships: true,
          dwellMs: 5600
        }
      ]
    }
  },
  {
    id: "moment-ming-qing-transition",
    year: 1644,
    title: "明清易代",
    subtitle: "明、清与南明交错的中国政权更迭切片",
    regionScope: { mode: "china" },
    viewMode: "timeline",
    voyage: {
      kicker: "公元 1644 年 · 鼎革之际与欧亚格局",
      summary:
        "近观北京与南京的政权更迭，继而延展至东亚海陆外交网络，并西望莫卧儿、布哈拉汗国、萨法维与奥斯曼并立的近代早期欧亚格局。",
      waypoints: [
        {
          id: "mq-beijing-nanjing",
          title: "北京与南京 · 鼎革之年",
          caption: "1644 年明亡于北京、清自盛京入关定都北京，南明弘光政权则于南京延续抗争。",
          highlightEntityIds: ["polity-cn-ming", "polity-cn-qing", "polity-cn-southern-ming"],
          camera: { longitude: 117.5, latitude: 35.8, zoom: 4.15, pitch: 22, bearing: -4 },
          showRelationships: true,
          dwellMs: 5400
        },
        {
          id: "mq-east-asia-sea",
          title: "东亚海陆格局 · 朝鲜、琉球与江户",
          caption:
            "易代之际，朝鲜与清结宗藩并与德川幕府维持通信使外交；琉球亦周旋于明清与江户之间。",
          highlightEntityIds: [
            "polity-cn-qing",
            "polity-joseon-dynasty",
            "polity-tokugawa-shogunate",
            "polity-ryukyu-kingdom"
          ],
          camera: { longitude: 129, latitude: 33.5, zoom: 3.7, pitch: 18, bearing: 0 },
          showRelationships: true,
          dwellMs: 5400
        },
        {
          id: "mq-eurasian-empires",
          title: "十七世纪欧亚帝国与汗国 · 阿格拉、布哈拉至伊斯坦布尔",
          caption:
            "同期欧亚西中部的莫卧儿、中亚布哈拉汗国、萨法维与奥斯曼正值阿格拉、布哈拉、伊斯法罕与伊斯坦布尔并立格局。",
          highlightEntityIds: [
            "polity-mughal-empire",
            "polity-bukhara-khanate",
            "polity-safavid-iran",
            "polity-ottoman-empire"
          ],
          camera: { longitude: 58, latitude: 33, zoom: 2.65, pitch: 15, bearing: 0 },
          showRelationships: false,
          dwellMs: 5600
        }
      ]
    }
  }
];

/** 将剧场机位参数安全转换为适配当前 3D 球面或 2D 平面的镜头状态。 */
export function getVoyageWaypointCamera(
  waypoint: AtlasVoyageWaypoint,
  projection: AtlasProjection
): AtlasCameraState {
  return clampAtlasCamera({
    longitude: waypoint.camera.longitude,
    latitude: waypoint.camera.latitude,
    zoom:
      projection === "globe" ? waypoint.camera.zoom : Math.max(1.35, waypoint.camera.zoom - 0.15),
    pitch: projection === "globe" ? (waypoint.camera.pitch ?? 18) : 0,
    bearing: projection === "globe" ? (waypoint.camera.bearing ?? 0) : 0
  });
}

/** 使用连续序数把历史年份夹紧到数据边界内，确保不会落到不存在的公元 0 年。 */
export function clampHistoricalYear(year: number, bounds: HistoricalYearBounds): number {
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  const targetOrdinal = toOrdinal(year);
  return fromOrdinal(Math.min(maxOrdinal, Math.max(minOrdinal, targetOrdinal)));
}

function cloneRegionScope(scope: RegionScope): RegionScope {
  return scope.mode === "custom"
    ? { mode: "custom", regionIds: [...scope.regionIds] }
    : { mode: scope.mode };
}

function isSameRegionScope(left: RegionScope, right: RegionScope): boolean {
  if (left.mode !== right.mode) return false;
  if (left.mode !== "custom" || right.mode !== "custom") return true;
  const leftIds = [...new Set(left.regionIds)].sort();
  const rightIds = [...new Set(right.regionIds)].sort();
  return leftIds.length === rightIds.length && leftIds.every((id, index) => id === rightIds[index]);
}

/**
 * 将一个精选历史切片应用到当前浏览状态：
 * 夹紧年份、切入指定年份与目标范围/视图，并关闭详情、对比弹窗与放大窗口。
 */
export function applyCuratedMoment(
  state: BrowseState,
  moment: CuratedMoment,
  yearBounds: HistoricalYearBounds
): BrowseState {
  return {
    ...state,
    timeRange: "year",
    year: clampHistoricalYear(moment.year, yearBounds),
    regionScope: cloneRegionScope(moment.regionScope),
    viewMode: moment.viewMode,
    detailEntityId: null,
    comparisonOpen: false,
    timeWindow: null
  };
}

/** 判断当前浏览状态是否与某个精选切片的年份、范围和视图完全一致。 */
export function isCuratedMomentActive(
  state: BrowseState,
  moment: CuratedMoment,
  yearBounds?: HistoricalYearBounds
): boolean {
  if (state.timeRange !== "year") return false;
  const targetYear = yearBounds ? clampHistoricalYear(moment.year, yearBounds) : moment.year;
  return (
    state.year === targetYear &&
    state.viewMode === moment.viewMode &&
    isSameRegionScope(state.regionScope, moment.regionScope)
  );
}

import { execFileSync } from "node:child_process";

import { describe, expect, it } from "vitest";

function inspectFixtureCharacters() {
  const script = String.raw`
import json
from tempfile import TemporaryDirectory
from pathlib import Path
from scripts.font_charsets import collect_font_charsets, is_latin_body_char

fixture = {
    "entities": [],
    "persons": [],
    "timelineSections": [],
    "regions": [],
    "sources": [{"title": "ประวัติ 왕의 Café：王表"}],
}
with TemporaryDirectory() as directory:
    root = Path(directory)
    (root / "src").mkdir()
    (root / "index.html").write_text("", encoding="utf-8")
    sans, _, latin = collect_font_charsets(root, fixture)
print(json.dumps({
    "thai": "ป" in sans,
    "thai_combining": "ั" in sans,
    "hangul": "왕" in sans,
    "latin_extended": "é" in sans,
    "cjk": "王" in sans,
    "punctuation": "：" in sans,
    "ascii_body": "A" in sans,
    "ascii_title": "A" in latin,
    "latin_body_transliteration": [is_latin_body_char(ch) for ch in "éʿḥṯ"],
    "latin_body_excludes_cjk": is_latin_body_char("王"),
}))
`;
  return JSON.parse(
    execFileSync("python3", ["-c", script], {
      cwd: process.cwd(),
      encoding: "utf8"
    })
  ) as Record<string, unknown>;
}

function inspectDisplayFixtureCharacters() {
  const script = String.raw`
import json
from tempfile import TemporaryDirectory
from pathlib import Path
from scripts.font_charsets import collect_font_charsets

fixture = {
    "entities": [],
    "persons": [],
    "timelineSections": [],
    "regions": [],
    "events": [{"title": "安息王满屈遣使献师子与大鸟于东汉"}],
    "geographicSnapshots": [
        {"placeName": "羊苴咩城"},
        {"placeName": "Söğüt"},
        {"placeName": "Copán"},
    ],
    "sources": [],
}
with TemporaryDirectory() as directory:
    root = Path(directory)
    (root / "src").mkdir()
    (root / "index.html").write_text("", encoding="utf-8")
    _, song, latin = collect_font_charsets(root, fixture)
print(json.dumps({
    "event_title_cjk": [ch in song for ch in "遣师鸟"],
    "place_name_cjk": "咩" in song,
    "place_name_latin": [ch in latin for ch in "öüğá"],
}))
`;
  return JSON.parse(
    execFileSync("python3", ["-c", script], {
      cwd: process.cwd(),
      encoding: "utf8"
    })
  ) as Record<string, unknown>;
}

describe("字体字符集系统回退边界", () => {
  it("排除泰文与韩文，同时继续收集中文、拉丁和通用标点", () => {
    expect(inspectFixtureCharacters()).toEqual({
      thai: false,
      thai_combining: false,
      hangul: false,
      latin_extended: true,
      cjk: true,
      punctuation: true,
      ascii_body: true,
      ascii_title: true,
      latin_body_transliteration: [true, true, true, true],
      latin_body_excludes_cjk: false
    });
  });

  it("标题字体收集事件标题与地理地名中的中文及拉丁变音字符", () => {
    expect(inspectDisplayFixtureCharacters()).toEqual({
      event_title_cjk: [true, true, true],
      place_name_cjk: true,
      place_name_latin: [true, true, true, true]
    });
  });
});

# Offline Civilization Atlas physical basemap assets

All files in this directory are derived exclusively from **Natural Earth** public domain physical geography datasets. They contain **no modern political boundaries, country labels, scripts, or external references**.

## Upstream sources & public domain status

- **Natural Earth 1:50m Land** (Vector tag **v5.1.2**)
  - Source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson
- **Natural Earth 1:50m Lakes** (Vector tag **v5.1.2**)
  - Source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_lakes.geojson
- **Natural Earth 1:50m Rivers + Lake Centerlines** (Vector tag **v5.1.2**)
  - Source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_rivers_lake_centerlines.geojson
- **Natural Earth 1:50m Cross Blended Hypsometric Tints with Shaded Relief (`HYP_50M_SR`, version 2.0.0)**
  - Source: https://naciscdn.org/naturalearth/50m/raster/HYP_50M_SR.zip
- Natural Earth terms: https://www.naturalearthdata.com/about/terms-of-use/
- Accessed: 2026-11-28
- Status: Natural Earth data is in the public domain under the terms linked above.

## Derived files

- `ne-land.geojson`: Simplified 1:50m physical landmasses (Douglas-Peucker tolerance `0.08°`, minimum outer ring area `0.025 deg²`, coordinates rounded to 2 decimal places, all properties stripped).
- `ne-lakes.geojson`: Major natural lakes filtered to `scalerank <= 4` (Douglas-Peucker tolerance `0.06°`, minimum area `0.02 deg²`, properties stripped to `{ "sr": scalerank }`, removing modern administrative metadata).
- `ne-rivers.geojson`: Major world river systems filtered to `scalerank <= 5` (including Yellow River, Yangtze, Nile, Tigris, Euphrates, Indus, Ganges, Brahmaputra, Mekong, Amu Darya, Syr Darya, Danube, Rhine, Volga, Niger, Mississippi, and Amazon; Douglas-Peucker tolerance `0.08°`, properties stripped to `{ "sr": scalerank }`).
- `natural-relief.webp`: `2560 × 1920` WebP (quality `0.88`) reprojected from equirectangular `HYP_50M_SR.tif` (`10800 × 5400`) into Web Mercator (`[-180, +85.05112878]` to `[+180, -85.05112878]`) via bilinear resampling, color-graded to a muted warm parchment-copperplate relief palette, and alpha-masked to `ne_50m_land.geojson` so vector coastlines and ocean fills remain crisp at every zoom level in both light and dark atlas themes.

## Reproducible build steps

The raw upstream downloads and image-processing steps are intentionally not runtime dependencies:

```bash
mkdir -p /tmp/crownline-atlas-src
curl -fsSL -o /tmp/crownline-atlas-src/ne_50m_land.geojson \
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson
curl -fsSL -o /tmp/crownline-atlas-src/ne_50m_lakes.geojson \
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_lakes.geojson
curl -fsSL -o /tmp/crownline-atlas-src/ne_50m_rivers.geojson \
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_rivers_lake_centerlines.geojson
curl -fsSL -o /tmp/crownline-atlas-src/HYP_50M_SR.zip \
  https://naciscdn.org/naturalearth/50m/raster/HYP_50M_SR.zip
unzip -o -q /tmp/crownline-atlas-src/HYP_50M_SR.zip -d /tmp/crownline-atlas-src/hyp
sips -s format png -z 2048 4096 /tmp/crownline-atlas-src/hyp/HYP_50M_SR.tif \
  --out /tmp/crownline-atlas-src/hyp_4096.png
```

Then run a Douglas-Peucker simplification pass on the three GeoJSON files (parameters listed above) and bilinearly reproject `hyp_4096.png` from equirectangular latitude (`[-90°, 90°]`) into Web Mercator (`[-85.05112878°, 85.05112878°]`), masking ocean pixels to `alpha = 0` with `ne_50m_land.geojson` and encoding as `2560 × 1920` WebP (`quality = 0.88`).

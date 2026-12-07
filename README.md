# 食迹 · 杭州西湖区

MapLibre GL JS 用白天的二维底图展示杭州西湖区及周边街道。点击有数字的圆点可放大到下一层，点单家餐馆可查看位置、已收录的营业时间和地图来源，也可以直接打卡。

## 打开地图

- Chrome 或 Edge 可以直接打开 `dist/food-map.html`。地图和餐馆已打包进单文件，打开时无需联网。
- 本地开发运行 `npm.cmd ci` 和 `npm.cmd run dev`。构建运行 `npm.cmd run build`。
- 可按店名、菜系或相关街道搜索。早餐、午餐、下午茶和晚餐分别筛选杭州当地当天 08:00、12:00、15:00 和 18:00 有可识别营业记录的店。`全部餐馆` 展示完整快照。
- 打卡及照片保存在当前浏览器的 IndexedDB 中。旧版虚拟街区记录会带原街区标识，新打卡保存经纬度。到店校验采用模拟定位。直接打开 HTML 和使用开发地址各有独立的本地存储。

## 底图与餐馆数据

使用 Geofabrik 的浙江 OpenStreetMap 数据，快照时间为北京时间 2026 年 12 月 6 日 05:22。以 OSM 西湖区关系 4591410 筛选 157 家具名餐馆，取主要及次要道路、本地道路、部分有名步道、水系、绿地和二维建筑轮廓绘制底图。门牌及营业时间仅在原数据有记录时展示，推断的相邻街道用「附近」标识。餐馆点位是 OSM 快照中收录的条目，覆盖率和营业状态以实际情况为准。 [浙江数据下载](https://download.geofabrik.de/asia/china/zhejiang/index.html) · [西湖区 OSM 边界](https://www.openstreetmap.org/relation/4591410)

地图和餐馆数据由 OpenStreetMap 贡献者提供，源数据及裁剪后的数据集按 ODbL 1.0 许可。[版权与许可](https://www.openstreetmap.org/copyright)

更新数据时，下载浙江 `.osm.pbf` 文件，安装 Python 的 `osmium` 与 `shapely`，然后运行：

```powershell
python scripts/extract-xihu.py zhejiang-latest.osm.pbf src/assets/xihu.json.gz
npm.cmd run build
```

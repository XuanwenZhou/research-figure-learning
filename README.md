# 浅川青瓷 · 科研绘图灵感图鉴 (Research Figure Learning)

同步自 Obsidian 科研绘图素材库，收录 **211 张**计算机视觉、图形学与机器人领域顶会论文配图（52 篇论文、8 大图类、155 组提取色板），同时提供 **在线交互画廊** 与 **分类 PDF 文档**。

## 在线画廊特性（`docs/`）
- **算法等高齐边排布**：保留每张论文图的完整原始长宽比，超宽架构图与竖版图混排零裁剪。
- **多维分类检索**：支持图类多选（交集/并集）、学科领域、顶会/期刊、Oral/Spotlight/Best Paper 荣誉筛选、机构筛选、单篇论文聚合、构图比例、主色系与多词空格搜索。
- **多图同屏对照**：任意卡片加入对比篮（最多 6 张），支持 2 列 / 3 列并排对照与合集色板复制。
- **高清缩放与配色直用**：点击原图支持滚轮缩放、拖拽平移、纯白/象牙纸/浅青雾背景切换，一键复制 `#HEX` 或 **Matplotlib Python 配色数组**。
- **3 套雅致字体即时切换**：中宋·思源 / 书卷·华文宋韵 / 当代·极简细黑。

## 开启在线访问
- **GitHub Pages**：在仓库 `Settings → Pages` 中选择 `Deploy from a branch`，Branch 选择 `main`，Folder 选择 `/docs`，保存后即可访问 `https://xuanwenzhou.github.io/research-figure-learning/`。
  > 注：如果仓库保持为 Private（私有），GitHub Pages 需 GitHub Pro/Team 账号；若是 GitHub Free 且希望继续私有部署，也可直接在 Cloudflare Pages 或 Vercel 中导入本私有仓库并将输出目录设为 `docs`。
- **本地离线浏览**：直接双击打开 `docs/index.html` 即可离线使用全部功能。

## 日常从 Obsidian 同步更新
在 Obsidian 新增或修改配图笔记后，运行以下脚本即可自动重新生成 `docs/` 中的图片与索引数据：

```bash
python scripts/sync_gallery.py
git add docs/
git commit -m "Update research figure gallery"
git push
```

<div align="center">

# 微疫世界 · MicroWorld

**80 个自主运转的虚构区域 — 三视角战术地图、新闻定位时间线、应急援助调度与可分享种子开局**

[![在线试玩](https://img.shields.io/badge/在线试玩-开始观察-d97706?style=for-the-badge&logo=googlechrome&logoColor=white)](https://linyeanshu.github.io/microworld/)
[![Windows v1.1.0](https://img.shields.io/badge/Windows_x64-v1.1.0_便携版-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/LINYEANSHU/microworld/releases/tag/windows-v1.1.0)
[![CI](https://img.shields.io/github/actions/workflow/status/LINYEANSHU/microworld/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/LINYEANSHU/microworld/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)

[English](README.md) · **简体中文** · [版本发布](https://github.com/LINYEANSHU/microworld/releases) · [下载 Windows x64 v1.1.0](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.1.0/microworld-windows-x64.zip)

<br />

<a href="https://linyeanshu.github.io/microworld/">
  <img src="assets/readme/hero.svg" alt="微疫世界地图示意图：80 个虚构区域与优先援助高亮标记" width="100%" />
</a>

<br />

**[▶ 浏览器在线试玩](https://linyeanshu.github.io/microworld/)** &nbsp;·&nbsp; **[⬇ 下载 Windows x64 v1.1.0](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.1.0/microworld-windows-x64.zip)**

</div>

---

> [!TIP]
> **`v1.1.0` 更新亮点：** 三套可切换地图视角（**感染** / **警觉封锁** / **医疗援助**）、新闻带一键定位地图（`⌖`）、航线缓存与按需重绘低功耗模式、无障碍键盘缩放平移、情景卡片与可分享种子链接、结局复盘 PNG 卡片、存档异常容错恢复，以及同步更新的 **Windows x64 `v1.1.0` 便携桌面版**。

## ✨ 核心亮点

| 特性 | 实际体验 |
| --- | --- |
| **80 区域自主演化** | 德干原遭遇洪水，手里的补给是立刻派发还是留作科研拨款？把地图挂在桌边，80 个虚构区域会自行运转，随时顺着新闻回溯变化。 |
| **三视角战术地图** | 一键切换**感染**、**警觉封锁**（红线高亮封锁航线）与**医疗援助**（为重点区域标上琥珀色优先援助环）。 |
| **新闻联动时间线** | 点击底部新闻带打开**时间线**，任选带 `⌖` 的新闻直接聚焦事发区域，按「援助」筛选并与**趋势**曲线对照验证。 |
| **种子分享与结局卡片** | 复制包含场景、异常与随机种子的链接让朋友体验同一个开局；局末可导出精致的 PNG 复盘卡片。 |
| **零构建、低功耗 + 便携版** | 纯原生前端无需编译；开启「画质 → 最低（按需重绘）」或系统减少动态效果即可极低占用挂机，并附带 **Windows x64 `v1.1.0`** 便携应用。 |

> *所有区域、数据与事件均为虚构模拟，不用于任何现实预测。*

---

## 🎮 60 秒第一局：跟着新闻看地图

1. 打开 **[微疫世界](https://linyeanshu.github.io/microworld/)**，点击「一键开始观察」或选择「初潮」场景。
2. 点击底部新闻带打开「时间线」，任选一条带 **⌖** 的新闻，地图将自动平移聚焦并展开该区域详情。
3. 在顶部切换「感染」→「警觉封锁」→「医疗援助」，并在目标区域点击「设为优先援助」点亮琥珀色标记。
4. 在「派送应急补给」与「科研拨款」之间权衡库存，或静观其变，随时在「趋势」中复盘曲线。

---

## 📦 快速开始

### 方式一：下载 Windows x64 便携版（`v1.1.0`）

1. 下载 **[microworld-windows-x64.zip（`windows-v1.1.0`）](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.1.0/microworld-windows-x64.zip)**。
2. 完整解压文件夹，双击运行 **`MicroWorld.exe`**。

### 方式二：浏览器本地运行

克隆仓库后直接用浏览器打开 `index.html`（零依赖、免构建），或使用 Node.js 启动本地服务：

```bash
git clone https://github.com/LINYEANSHU/microworld.git
cd microworld
node tools/serve.js
```

访问 **http://127.0.0.1:8391/**。Windows 也可双击 `启动微疫世界.bat` 以独立配置启动浏览器。

---

## ⌨️ 地图与时间控制

| 操作 | 方式 |
| --- | --- |
| 平移地图 | 鼠标拖动，或聚焦地图后按方向键 |
| 缩放与复位 | 滚轮、`+` / `−` 按钮或键盘加减键，`R` 或「复位」还原 |
| 暂停与继续 | `Space` 或暂停按钮 |
| 调速（`1×` / `2×` / `4×` / `8×`） | 数字键 `1` / `2` / `3` / `4` 或倍速按钮 |

- **自动存档与离线补算：** 运行时每 45 秒自动保存，离开后默认最多补算 8 小时；如需定格时间，离开前先按暂停。
- **跨设备迁移：** 通过「菜单 → 导出存档（文件）」/「导入」JSON 在浏览器与 Windows 桌面版间迁移。

---

## 🖼️ 界面预览

<details>
<summary>展开查看桌面版、浏览器端与移动端视图</summary>

<br />

**Windows x64 便携桌面版**

![微疫世界 Windows 桌面版](assets/readme/windows-desktop.webp)

**浏览器桌面端**

![微疫世界浏览器界面](assets/readme/current-desktop.png)

**移动端视图**

<img src="assets/readme/current-mobile.png" width="360" alt="微疫世界移动端视图" />

</details>

---

## 贡献者

- [LINYEANSHU](https://github.com/LINYEANSHU)

## 许可与致谢

代码采用 [MIT 许可](LICENSE) © 2026 LINYEANSHU。简化海岸线源自公有领域 [Natural Earth](https://www.naturalearthdata.com/)（经 [world-atlas](https://github.com/topojson/world-atlas)，MIT）。详见 [资源来源](docs/资源来源.md)。

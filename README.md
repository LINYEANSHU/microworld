<div align="center">

# MicroWorld · Global Crisis & Containment Strategy Simulator

**80 Fictional Regions Running Autonomously — Live Map Lenses, Timeline Tracking, Emergency Aid & Shareable Seeded Scenarios**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Play_MicroWorld-d97706?style=for-the-badge&logo=googlechrome&logoColor=white)](https://linyeanshu.github.io/microworld/)
[![Windows v1.1.0](https://img.shields.io/badge/Windows_x64-v1.1.0_Portable-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/LINYEANSHU/microworld/releases/tag/windows-v1.1.0)
[![CI](https://img.shields.io/github/actions/workflow/status/LINYEANSHU/microworld/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/LINYEANSHU/microworld/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)

**English** · [简体中文](README.zh-CN.md) · [Releases](https://github.com/LINYEANSHU/microworld/releases) · [Windows Desktop v1.1.0](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.1.0/microworld-windows-x64.zip)

<br />

<a href="https://linyeanshu.github.io/microworld/">
  <img src="assets/readme/hero-en.svg" alt="MicroWorld — World map showing 80 fictional regions with priority aid highlighted" width="100%" />
</a>

<br />

**[▶ Play Live in Browser](https://linyeanshu.github.io/microworld/)** &nbsp;·&nbsp; **[⬇ Download Windows x64 v1.1.0](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.1.0/microworld-windows-x64.zip)**

</div>

---

> [!TIP]
> **What's New in `v1.1.0`:** Three switchable map lenses (**Infections**, **Alert & Closures**, **Medical & Aid**), clickable news-to-map timeline jump (`⌖`), route caching & redraw-on-change low-power mode, accessible keyboard zoom/pan, scenario cards & shareable seed links, ending summary PNG cards, resilient checkpoint recovery, and an updated portable Windows x64 desktop build.

## ✨ Highlights

| Capability | What You Get |
| --- | --- |
| **Autonomous 80-Region World** | A flood hits Dekkan — send emergency supplies now or save them for a research grant? Leave the map running and watch 80 interconnected fictional regions evolve with or without your intervention. |
| **Three Tactical Map Lenses** | Switch instantaneously between **Infections**, **Alert & Closures** (closed routes in crimson), and **Medical & Aid** (mark priority aid targets with an amber ring). |
| **News-to-Map Timeline** | Click the live news ticker to open **Timeline**, jump directly to any headline marked `⌖`, filter by **Aid**, and correlate every intervention against **Trends** charts. |
| **Shareable Seeds & Ending Postcards** | Copy a seed link carrying scenario, anomaly, and RNG seed so friends start on the exact same crisis; export a clean PNG summary card at the end of a run. |
| **Zero-Build, Low-Power & Portable** | Pure HTML/CSS/JS with zero build step, **Quality → Low (redraw on change)** for quiet background running, full reduced-motion support, and a standalone **Windows x64 `v1.1.0`** desktop app. |

> *All regions, statistics, and events are purely fictional and do not model or forecast real-world situations.*

---

## 🎮 Follow Your First Story (60 Seconds)

1. Open **[MicroWorld](https://linyeanshu.github.io/microworld/)** and pick **One-Click Observation** or the **First Tide** scenario (switch **EN / 中文** on the title screen or under **Menu → Settings**).
2. Click the bottom news ticker to open **Timeline**, and select any headline marked **⌖** to focus the map directly on the event.
3. Switch lenses from **Infections** → **Alert & Closures** → **Medical & Aid**, then click **Set priority aid** on a region to mark it with an amber ring.
4. Allocate your shared stockpile between **Send emergency supplies** and **Grant** — or simply observe — then compare outcomes in **Trends**.

---

## 📦 Quick Start

### Option 1 — Portable Windows x64 Desktop (`v1.1.0`)

1. Download **[microworld-windows-x64.zip (`windows-v1.1.0`)](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.1.0/microworld-windows-x64.zip)**.
2. Extract the entire archive and launch **`MicroWorld.exe`**.

### Option 2 — Run Locally in Any Browser

Open `index.html` directly after cloning (zero install, zero build), or serve with Node.js:

```bash
git clone https://github.com/LINYEANSHU/microworld.git
cd microworld
node tools/serve.js
```

Open **http://127.0.0.1:8391/**. On Windows, `启动微疫世界.bat` launches a dedicated Edge/Chrome profile with GPU acceleration disabled if needed.

---

## ⌨️ Controls & Saves

| Action | Controls |
| --- | --- |
| Pan map | Drag, or focus the map and press arrow keys |
| Zoom / reset view | Mouse wheel, `+` / `−` buttons or keys · `R` or **Reset** |
| Pause / resume | `Space` or pause button |
| Simulation speed (`1×` / `2×` / `4×` / `8×`) | `1` / `2` / `3` / `4` or speed buttons |

- **Autosave & Catch-Up:** Saves automatically every 45 seconds and catches up for up to 8 hours when you return (pause before leaving to freeze the date).
- **Cross-Device Transfer:** Use **Menu → Export save (file)** / **Import** JSON to move worlds between browser profiles and the Windows desktop app.

---

## 🖼️ Interface Gallery

<details>
<summary>Expand desktop, Windows app, and mobile views</summary>

<br />

**Windows x64 Desktop App**

![MicroWorld Windows desktop app](assets/readme/windows-desktop.webp)

**Browser Desktop View**

![MicroWorld browser desktop view](assets/readme/current-desktop.png)

**Mobile View**

<img src="assets/readme/current-mobile.png" width="360" alt="MicroWorld mobile view" />

</details>

---

## Contributors

- [LINYEANSHU](https://github.com/LINYEANSHU)

## License & Credits

[MIT](LICENSE) © 2026 LINYEANSHU. Simplified coastlines derive from public-domain [Natural Earth](https://www.naturalearthdata.com/) via [world-atlas](https://github.com/topojson/world-atlas) (MIT). See [Asset credits](docs/资源来源.md).

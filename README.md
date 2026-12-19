# MicroWorld

**[Play on GitHub Pages](https://linyeanshu.github.io/microworld/)** · [简体中文](README.zh-CN.md) · [Run locally](#run-locally) · [Windows v1.0.0](#windows-v100)

<img src="./assets/readme/hero-en.svg" width="100%" alt="MicroWorld map illustration. An amber ring marks Dekkan as the priority for aid among 80 fictional regions.">

A flood hits Dekkan. Do you send emergency supplies now or save them for a research grant? In this single-player simulation, 80 fictional regions carry on with or without your help. Leave the map running, then follow a headline to see what changed.

## Follow your first story

1. Choose **One-Click Observation** or pick the **First Tide** scenario. If the title screen opens in Chinese, select **EN** first.
2. Click the news ticker to open **Timeline**. Pick a report marked **⌖** to focus the map and open its region. You can also click a dot directly.
3. Switch from **Infections** to **Alert & Closures** to see closed routes in red. In **Medical & Aid**, select **Set priority aid** in the region panel. An amber ring marks your choice.
4. Spend from the shared stockpile with **Send emergency supplies** or **Grant**, or just keep watching. Filter **Timeline** by **Aid** and compare the dates with the charts in **Trends**.

All figures and events are fictional. The game makes no real-world forecasts.

## Map and time controls

| Action | Controls |
| --- | --- |
| Pan | Drag, or focus the map and use the arrow keys |
| Zoom / reset | Mouse wheel, **+** and **−** buttons or keys · **Reset** or `R` |
| Pause / resume | `Space` or the pause button |
| 1× / 2× / 4× / 8× | `1` / `2` / `3` / `4` or the speed buttons |

**Menu → Settings** lets you switch between English and Chinese. Pick **Quality → Low (redraw on change)** to skip redraws while the map is still. The map also respects the system’s reduced-motion preference.

## Keep a world or share its beginning

The game autosaves locally every 45 seconds while running. On return, it catches up for up to eight hours by default. Pause before leaving to hold the current date.

- **Resume elsewhere** with **Menu → Export save (file)**. Import the JSON from the same menu in the other browser or app. Local files, web addresses and browser profiles can have separate saves.
- **Start again** with **Trends → Copy Seed Link**. The link carries the scenario, anomaly and seed. Use the web version for a link others can open. At the end of a round, save the summary card as a PNG.

## Run locally

Download or clone the repository and open `index.html` in a browser. No install or build is required. For a local HTTP server, run this from the repository root with Node.js and open [127.0.0.1:8391](http://127.0.0.1:8391/).

```sh
node tools/serve.js
```

On Windows, `启动微疫世界.bat` launches the browser version in a separate Edge or Chrome profile with GPU acceleration and WebGL disabled.

## Windows v1.0.0

[Download the portable x64 ZIP](https://github.com/LINYEANSHU/microworld/releases/download/windows-v1.0.0/microworld-windows-x64.zip) · [Release notes](https://github.com/LINYEANSHU/microworld/releases/tag/windows-v1.0.0)

This older build predates the three map views, news-to-map navigation and keyboard zoom and pan. Use the current source for the controls above. To play v1.0.0, extract the entire ZIP, keep the folder together and run `MicroWorld\MicroWorld.exe`.

## License and credits

[MIT](LICENSE) © LINYEANSHU. The game and cover use simplified public-domain [Natural Earth](https://www.naturalearthdata.com/) coastlines via [world-atlas](https://github.com/topojson/world-atlas) (MIT). [Asset credits](docs/资源来源.md) · [CI](https://github.com/LINYEANSHU/microworld/actions/workflows/ci.yml)

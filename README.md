![Whitefall Alpine Freeride. A snowboarder carves through powder below a rocky ridge.](docs/images/hero.jpg)

# Whitefall

[Open the Whitefall game on ChatGPT Sites](https://whitefall.benclawbot.chatgpt.site/) (owner access)

Whitefall is a 3D downhill skiing and snowboarding game set on Mont Verdan. Pick a drop point on the interactive map, choose your gear, then find your own line to the valley. Ride in first person to read the slope, or switch to the chase camera to see the rider and grabs.

North Face starts high on a steep powder face. Glacier Bowl gives you room to build speed, Needle Chute threads between rock ribs, and Stone Hamlet offers a shorter run through the lower valley. You can place a custom drop on a clear snow slope, too.

## Screenshots

| The Mont Verdan drop map | First-person descent on North Face | Chase camera in Stone Hamlet |
| --- | --- | --- |
| ![Interactive 3D map with marked drop points and equipment settings](docs/images/drop-map.jpg) | ![Two ski tips just in view at 97 km/h in a steep chute](docs/images/ski-view.jpg) | ![Third-person snowboarder carving past the stone hamlet](docs/images/chase-view.jpg) |

## Controls

Use a keyboard or touchscreen in a browser with WebGL 2.

**Touch:** Hold an arrow to steer. With your other thumb, hold Tuck or Brake, or press and release Jump. Hold Jump longer for more height. In the air, tap a spin, flip or grab, or combine them.

Switching away pauses your descent. Select **Resume** to continue. If graphics are interrupted, wait for them to return; your drop and run stay in place. If recovery fails, reload the page.

| Key | Action |
| --- | --- |
| `←` / `→` | Steer |
| `↑` / `↓` | Tuck / brake |
| `Space` | Tap to jump, or hold and release to load a bigger jump |
| `A` / `D` | Spin left / right |
| `W` / `S` | Front flip / backflip |
| `1`–`4` | Grab. Snowboard grabs are Indy, Melon, nose, and tail. Ski grabs are Safety, Mute, tip, and tail. |
| `M` | Toggle wind sound |
| `Esc` | Return to the terrain map |
| `?` | Open controls from the map |

Try a snowboard combo by holding `Space`, pressing `D` and `S`, releasing `Space`, then pressing `1` in the air. Land the 360, backflip, and Indy together to score a special combo.

## Build and test

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run build
npm test
```

Open `dist/index.html` directly in a desktop browser. The build embeds its scripts, textures, and fonts in one file for offline play.

For the browser smoke test, run `npx playwright-core install chromium` once, then `npm run test:browser`. Set `CHROME_PATH` to an existing Chrome executable to use that installation instead. The test captures ski and snowboard frames in `artifacts/`.

## Project structure

| File or folder | Role |
| --- | --- |
| `game/mountain.mjs` | Terrain height, drop points, movement, collisions, and tricks |
| `game/view.mjs` and `game/rider.mjs` | Three.js rendering, cameras, and rider poses |
| `game/wind.mjs` | Web Audio wind that changes with speed |
| `game/shape-gear.py` and `game/shape_rider.py` | Blender Python sources for the rider and gear in `game/gear.json` |
| `game/prepare-alpine-dem.py` | Converts the Copernicus DEM tile into the compact distant-mountain data |

The checked-in meshes and terrain crops are ready to build with npm. With Blender’s `bpy` module available to Python, run `python game/shape-gear.py game/gear.json` to regenerate the rider and equipment. See [asset credits and notices](CREDITS.md) for terrain and texture sources.

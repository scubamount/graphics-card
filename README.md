<a href="https://scubalabs.pages.dev/"><img src="docs/header.png" width="1280" alt="Graphics Card: Take a GPU apart. The fans, heat sink and circuit board are separated."></a>
# Graphics Card

[Take a graphics card apart in your browser](https://scubamount.github.io/graphics-card/) or [build it locally](#quick-start). Pull out the heatsink to inspect it. Then put the card under load, stop the fans and watch the clock speed drop as the GPU reaches its temperature limit.

**This is a simulation.** The model uses public dimensions for the GeForce RTX 5070 Ti and estimates for the internals. The temperatures are calculated, not readings from your GPU.

![The card, closed, with its three measures in millimetres](docs/images/closed.webp)

- **23 parts.** Press one and it leaves the stack. The page shows its size in millimetres, what it does, and where each number comes from.
- **Cut open.** Two planes take a quarter away. Every section face is orange.
- **Look through.** Thin lines for the parts, solid bodies for the way of the heat. The heat pipes turn orange as the GPU gets warm, and the air moves with the fans.
- **Load.** Move the slider: power, GPU temperature, fan speed and clock react. Stop the fans and the card slows down to hold its limit.

| Taken apart | Cut open |
|---|---|
| ![Shroud, fans, heatsink, board and backplate, pulled apart](docs/images/apart.webp) | ![A quarter of the card removed, with orange section faces](docs/images/cut.webp) |

## Quick start

You need Node 22 or newer.

```bash
git clone https://github.com/scubamount/graphics-card
cd graphics-card
npm ci --ignore-scripts
npm run build
open dist/graphics-card.html      # macOS. On Linux: xdg-open, on Windows: start
```

| You get | What it is |
|---|---|
| `dist/graphics-card.html` | The whole page in one file of 0.8 MB. It works offline and loads nothing. |
| `dist/site/` | The same page as a folder for any web server, under a strict content security policy |

Mouse: drag to turn, wheel to come closer, right button to move. Finger: one to turn, two to come closer and to move.
Keyboard: `Tab` to the model, then the arrow keys turn it, and `+` and `-` change the distance. `Esc` puts a part back.
An address can open a view or a part: `#apart`, `#cut`, `#through`, `#heatsink`.

## Check it

The tests need no browser, no network and no graphics card. They take a few seconds.

```text
$ npm test
✔ the folder keeps scripts and styles in files, and every file is there
✔ the one file loads nothing
✔ both pages carry the licences in full
✔ the card is named once in the text, and not in the title or the headline
✔ every number in the tables has a source or is marked as assumed
✔ every part of the model has its words, and they use measures of the table
✔ the model has the measures of the table
✔ the edge has 82 contacts on each side, and all lie on the tab
✔ no two solids overlap in the closed card
✔ the check sees a heatsink that sits 1 mm too deep
✔ the check sees a board that runs through the fins
✔ no two parts overlap while the card comes apart
✔ no part hits another one while it is pulled out
✔ the card keeps its power limit and its temperature limit at every load
✔ power, heat and fans rise with the load
✔ all heat that goes into the fins leaves with the air
✔ without fans the card gets hot and lowers its clock until it holds the limit
✔ it recovers when the fans run again
✔ the cores and the rated clock give the published 43.9 TFLOPS
```

`npm run test:browser` uses both builds the way a visitor does: every view, every part, the load, the fans, less motion, a phone and small windows. It needs `npm run build` and `npx playwright install chromium firefox webkit`, and takes the names of the browsers: `npm run test:browser -- chromium firefox webkit`.

## How it works

| File | What it does |
|---|---|
| `src/dims.js` | The measures, with their sources. The model and the tables on the page come from it. |
| `src/card.js` | Builds the parts as closed solids, puts them in their places and says how the card comes apart |
| `src/solver.js` | Calculates power, heat and fans for a load |
| `src/scene.js` | Light, camera, section, see-through view. It draws only when something moves. |
| `src/main.js`, `src/parts.js` | Buttons, lines with the measures, and the words for each part |
| `kit/kit.js` | Shapes, section faces and air streaks, from Machine Skill |
| `build.mjs` | Makes the folder and the one file |
| `pictures.mjs` | The original picture tool from the previous release |

Change a number in `src/dims.js`, build again, and the model, the lines and the table follow. The number of memory chips and the width of a slot change only the table. `npm test` tells you when parts run into each other.

`.github/workflows/pages.yml` puts the folder on GitHub Pages. Choose "GitHub Actions" as the source in the settings of your repository.

## Limits

- The model follows the public measures of the GeForce RTX 5070 Ti. The place of every part is assumed, and so is every size that the tables on the page mark. Do not build to these numbers.
- Power, heat and fan speed are calculated with typical values. No card was measured.
- The page needs WebGL 2. Without it you see a still picture.
- Tested on a Mac in Chromium, Firefox and WebKit, also at the size of a phone. Not tested on Windows or on a real phone.

This project is not affiliated with NVIDIA.

## Licence

Apache License 2.0, see [LICENSE](LICENSE). The work of others in it, with the full texts in [NOTICE](NOTICE):

- [Machine Skill](https://github.com/AirsupHQ/machine-skill) by Airsup, MIT. `kit/kit.js` is cut down from its runtime and changed.
- [three.js](https://github.com/mrdoob/three.js), MIT.
- [Host Grotesk](https://github.com/Element-Type/HostGrotesk) and [Martian Mono](https://github.com/evilmartians/mono), SIL Open Font License 1.1.

Only for building and testing: esbuild (MIT), three-mesh-bvh (MIT), Playwright (Apache-2.0).

Part of [Scuba Labs](https://scubalabs.pages.dev/).

The code is open under the Apache License 2.0. The Scuba Labs name, signs, pictures, films and design are not part of that license.

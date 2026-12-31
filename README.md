# Auto Race

An early browser-based arcade driving game with time trials on Meadow,
Highland, and Grand Tour circuits.

## Play

**[Play Auto Race in your browser](https://avidgamefan.github.io/AutoRace/)** —
nothing to install.

Choose a circuit, then accelerate (or select **Start**) to start the timer.
Cross the start line and complete the laps.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Steer | A / D | Left stick |
| Accelerate | W | Right trigger |
| Brake | S | Left trigger |
| Restart | R | Start |
| Recover | Space | Select / Back |

The on-screen Start, Restart, and Recover buttons provide mouse-accessible race
controls. **Maximize** expands the driving area to fill the browser window while
keeping those buttons visible; press Esc or select **Exit maximized** to return.
Exit the maximized view to change circuits or settings. After using a selector,
click or tab to the driving area to use the keyboard; the race buttons also
return focus there.

Use the controls panel to remap individual keys, gamepad buttons, and
positive or negative axis directions. Connect a gamepad and press a button if
it is not immediately detected, then select the desired gamepad in the panel.
Non-standard controllers may need their bindings configured manually. Browser
and hardware compatibility varies; wheel support and force feedback have not
yet been implemented or tested.

## Racing

The minimap in the corner of the driving area shows the circuit with north fixed
at the top: your car is the orange arrow, the green ring is the next checkpoint
or finish line, and colored stretches are wet or dirt road. Clear **Show
minimap** in the garage to hide it.

You must cross the checkpoints in order
and in the correct direction; pale green lines mark them across the road. The
markers and finish line extend across the runoff to the barriers, and
crossings there count too. If a checkpoint is missed, the finish-line message
identifies it; use Recover to return to the last valid checkpoint. The timer
continues if the browser tab loses focus. Lap times run from one
start/finish crossing to the next; after the race, the fastest lap is shown
with the results.

Recovery stops the car at the last valid checkpoint, or at the starting
position if none has been crossed; it does not advance race progress. Restart
clears the run and returns to the starting position.

## Driving tips

The car shifts automatically between two gears. Brake before a bend: braking
while turning hard can make the rear slide, and taking a corner too quickly
can also overwhelm the front tires. Ease off the steering and release the brake
to settle a slide; slow down before entering the next bend. This is an arcade
approximation, not a full tire simulation. The HUD shows the current gear.
Enable **Show debug HUD** in the garage to see grip and slip information in a
separate display; it is off by default.

The sandy runoff slows the car and reduces grip. Barriers stop outward motion,
including a sideways slide, while allowing the car to move along the barrier.

## Tracks

Choose a circuit before starting or after finishing. To change circuits during
a run, restart first; the selector is disabled while racing. Restart retains
the selected circuit.

- **Meadow Circuit**: three laps around a broad, flowing loop.
- **Highland Circuit**: two laps with left and right turns, an S-bend, and a
  long straight whose start/finish line sits near its final third.
- **Grand Tour Circuit**: two laps of a course well over three times Highland's
  length, with hairpins, chicanes, S-bends, and long straights. It passes
  lakes, a forest, a village, and stone arches, and has eight checkpoints. Three
  stretches (two wet, one dirt) reduce cornering and braking grip, so slow down
  before reaching them. A warning appears while you are on one.

## Settings and audio

Speed units (km/h or mph), steering sensitivity, and audio volume are
adjustable in the garage. Settings and control bindings are saved in browser
storage when available. Audio is synthesized by the browser and becomes
available after the first interaction; it includes a gear-sensitive engine
tone, tire-slip noise, barrier impacts, and interface cues.

## Development

See [PLAN.md](PLAN.md) for planned milestones.

### Running locally

Install Node.js 20.19+ (within the 20.x series) or 22.12+.

On Windows, double-click `launch.bat` to install dependencies if needed, start
the game, and open it in your browser. Keep the window open while you play;
press Ctrl+C or close it to stop the server. If the lockfile changes, run
`npm ci` again from the project directory.

Alternatively, in a terminal opened in the project directory, run:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite in a browser. Keep the terminal running
while you play; press Ctrl+C to stop the server. `npm ci` installs the
project's dependencies into `node_modules`; rerun it after the lockfile changes.

Run `npm test` for automated tests. Run `npm run build`, then `npm run preview`
to serve the production build locally. Open the address printed by the preview
server rather than opening `dist/index.html` directly.

### Publish to GitHub Pages

The GitHub Actions workflow builds and deploys the game on pushes to `main`.
To enable it:

1. In the GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment**, select **GitHub Actions** as the source.
3. Push the workflow to `main`, or run **Deploy to GitHub Pages** manually from
   the **Actions** tab after it is on `main`.

The expected address is `https://avidgamefan.github.io/AutoRace/`. Check the
Actions tab for deployment progress or errors. The workflow installs
dependencies, runs tests, and uploads the built `dist` directory; neither
`node_modules` nor `dist` needs to be committed. Its Vite base path is
`/AutoRace/`; update that path if the repository is renamed or deployed at a
different URL.

### Track definitions

The circuits are generated from definitions in `src/track.js`: their control
points, road and runoff widths, and lap counts. Rendering, collision,
checkpoints, and recovery use the resulting track data.

### Dependencies and licenses

Three.js and Vite are MIT-licensed. The dependencies installed on Windows for
this prototype use MIT, ISC, or BSD-3-Clause licenses. See `node_modules` and
the lockfile for exact versions and license texts. Node.js is distributed under
the MIT license, with licenses for bundled components in its distribution.

# Auto Race

An early browser-based arcade driving prototype. The current build is a free
drive test area, not yet a complete race; see [PLAN.md](PLAN.md) for milestones.

## Run

Install Node.js 20.19+ (within the 20.x series) or 22.12+, then run:

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Run `npm test` for automated tests and
`npm run build` for a production build.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Steer | A / D | Left stick |
| Accelerate | W | Right trigger |
| Brake | S | Left trigger |
| Restart | R | Start |
| Recover | Space | Select / Back |

Use the controls panel to remap individual keys, gamepad buttons, and
positive or negative axis directions. Settings are saved in browser storage
when available. Recovery returns the car to the center of the test area and
stops it; restart returns it to its original position.

Connect a gamepad and press a button if it is not immediately detected. Select
the desired gamepad in the panel. Non-standard controllers may need their
bindings configured manually. Browser and hardware compatibility varies; wheel
support and force feedback have not yet been implemented or tested.

## Dependencies and licenses

Three.js and Vite are MIT-licensed. The dependencies installed on Windows for
this prototype use MIT, ISC, or BSD-3-Clause licenses. See `node_modules` and
the lockfile for exact versions and license texts. Node.js is distributed under
the MIT license, with licenses for bundled components in its distribution.

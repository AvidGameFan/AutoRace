# Auto Race Development Plan

## Goal

Create a single-player, browser-based racing game with responsive arcade-style
driving, stylized 3D graphics, and modest shading reminiscent of retro games.
Cars should have predominantly flat horizontal surfaces, with curves around
the wheels and for aerodynamic shaping. The first release targets keyboard and
gamepad controls. Wheel support is a later enhancement, subject to testing with
the actual hardware.

## Current progress

- The project foundation, input prototype, and three-lap Meadow Circuit time
  trial are implemented. Track data is separate from the race logic so more
  circuits can be added later.
- Keyboard controls and simulated gamepad input have been tested in a browser;
  physical gamepad compatibility still needs verification when hardware is
  available.
- Step 4 adds the retro scene polish, mouse-accessible race controls, adjustable
  steering and audio, and synthesized feedback.
- GitHub Actions builds and publishes the game to GitHub Pages.
- Meadow Circuit and Highland Circuit can be selected for time trials.
- The car has automatic two-speed shifting, selectable speed units, and an
  initial arcade grip and sliding model; handling still needs player tuning.
- Performance appears good in Edge on the current setup, although it has not
  been formally measured.
- Additional tracks, presentation polish, and opponents remain future work.

## Initial scope

- One drivable car and one closed-loop track.
- A chase camera, lap counter, race timer, and restart control.
- Keyboard and one player-selected gamepad, with configurable controls.
- Simple track boundaries, collisions, and a way to recover a stuck car.
- Desktop browsers as the initial target; online play and mobile are out of
  scope for the first release.

Start with a time trial rather than computer-controlled opponents. Add racing
against opponents only after the driving and track feel good.

## Technology direction

- Build a browser application using WebGL and a 3D library such as Three.js.
- Use the browser Gamepad API for joypads and keyboard events for keyboard
  input. Keep device input separate from driving logic.
- Use a fixed-step simulation for consistent handling, with rendering
  independent of simulation updates.
- Use moderately detailed, curved or geometric models, restrained lighting,
  and a limited color palette without relying on expensive effects.
- Run locally through a development server; use HTTPS for deployed builds.

## Milestones

### 1. Project foundation

- Set up the application, development server, production build, and a basic
  automated test runner.
- Render a 3D scene with a ground plane, a placeholder car, and a camera.
- Establish a game loop and handle window resizing.

**Done when:** The application starts locally, builds successfully, and renders
a stable scene that resizes with the browser window.

### 2. Input and driving prototype

- Define common driving actions: steering, accelerating, braking, restarting,
  and recovering the car.
- Add keyboard defaults and gamepad defaults for standard-mapped controllers.
  Poll the Gamepad API for current state, handle connection and disconnection,
  and let the player choose an active gamepad.
- Provide control remapping, including axis direction, and a small input
  display for testing. Apply appropriate stick dead zones.
- Implement arcade handling: acceleration, braking, steering, drag, and
  speed-sensitive turning. Use simple placeholder geometry for driving space.
- Clear held keyboard inputs when the window loses focus and safely stop using
  a disconnected controller.

**Done when:** A player can drive, stop, restart, and recover the car using
either keyboard or a connected gamepad; controls can be remapped and continue
to work after reconnecting a controller.

### 3. Track and time trial

- Build a closed track with a visible start/finish line and clear boundaries.
- Add collision response, off-track behavior, and a safe recovery position.
- Track ordered checkpoints so crossing the finish line alone cannot count a
  lap. Show lap count, current time, and completed lap times.
- Add start, restart, and finish states.

**Done when:** A player can complete a timed multi-lap run, restart it, and
recover after leaving the track without gaining an unintended lap.

### 4. Retro presentation (complete)

- Refine the car, track, and scenery with stylized models and curved surfaces
  where they improve the design.
- Add restrained lighting, shadows where practical, and a cohesive palette.
- Add a readable HUD, menus, and basic engine, collision, and interface sounds.
- Tune the chase camera and provide settings for audio volume and control
  sensitivity.

**Done when:** The time trial is playable from start to finish with a coherent
retro visual style and readable feedback.

### 5. Testing and release

- Test keyboard and available gamepads in current Chrome, Edge, and Firefox on
  the target desktop operating system. Record browser and device limitations.
- Test focus changes, controller disconnect/reconnect, remapping, lap
  validation, recovery, resizing, and restarting.
- Document how to run, build, and play the game, including default controls and
  known limitations.

**Done when:** The production build runs successfully and the documented
controls and complete time trial have been verified on the target setup.
Physical gamepad testing remains outstanding until suitable hardware is
available.

Defer detailed performance measurement and optimization until substantial
features are added or a performance issue is observed. Revisit it after changes
such as AI opponents, larger tracks, or richer audio.

## Next development milestones

These milestones can proceed while step 5's hardware-dependent testing is
outstanding. Continue to verify the existing time trial and deployment after
each milestone.

### 6. More tracks and track selection (implemented)

- Add at least one distinct closed circuit alongside Meadow Circuit, with a
  different layout and its own name, road and runoff widths, and lap count.
  Keep track definitions separate from driving and race logic.
- Add a track selector showing each circuit's name and lap count. Time trial
  remains the only available mode for now, and Meadow Circuit stays the
  default.
- Allow track changes before a run or after it finishes; prevent an in-progress
  run from being silently discarded. Changing tracks resets the car, race,
  lap times, recovery point, HUD, and camera for the selected circuit. Restart
  keeps the selected track and returns to a fresh ready state.
- Replace the old track scene when switching circuits and release its
  track-owned rendering resources without disposing shared car resources.
- Test starting, completing, restarting, and recovering on both tracks,
  including ordered checkpoints, fastest lap, repeated track switching, and
  the published GitHub Pages build. Update the player instructions.

**Done when:** Either circuit can be selected and completed as a time trial
without stale race state, duplicated scenery, or unintended laps.
The updated GitHub Pages deployment still needs verification after publishing.

### 7. Driving feel and audio

- An initial handling pass adds automatic two-speed shifting, selectable mph
  or km/h, and speed- and braking-dependent front and rear grip loss.
- Engine pitch responds to gear changes, and tire slip adds synthesized noise.
- Refine the existing arcade handling incrementally, exploring more natural
  steering response, braking, and road-versus-runoff grip while keeping the
  car controllable with keyboard and gamepad. Keep the fixed-step simulation,
  safe recovery, and predictable barrier behavior.
- Improve the synthesized engine beyond its current buzz; experiment with
  layered waveforms and changes in pitch and character with speed and
  throttle. Refine collision and interface feedback as useful.
- Preserve volume settings, browser audio activation requirements, and silence
  the engine outside an active race. Avoid introducing audio assets without
  suitable licensing.
- Test handling and audio state transitions, then play-test and tune on the
  available setup. Revisit performance if the changes or observed behavior
  warrant it.

**Done when:** Driving and audio feel improved without breaking either track,
existing controls, race timing, or recovery. Fine-tune the desired handling and
sound with play-testing rather than aiming for a full driving simulation.

### 8. Game modes and CPU opponents

- Add an explicit mode choice: **Time trial** remains a solo timed run;
  **Race** adds CPU opponents on the selected track. Preserve the existing
  time-trial start, lap timing, recovery, and results.
- Give each entrant an independent car, ordered checkpoint and lap progress,
  and finish state. Define a fair starting grid and start procedure that work
  with each circuit's start/finish line.
- Drive CPU cars using track-based guidance and speed control, with recovery
  when stuck. Plan car-to-car interactions and safe spawning so opponents cannot
  block the player indefinitely.
- Show race position and results based on validated progress and finish order,
  without allowing skipped checkpoints or recovery to award progress.
- Test each mode on every track, including restarts, track and mode changes,
  checkpoint order, finishes, and stuck-car recovery. Revisit performance once
  multiple cars are running.

**Done when:** The player can select either mode and complete a fair race
against CPU cars on each circuit, while solo time trials still work as before.

Before implementation, decide the initial opponent count, start procedure,
car-to-car collision rules, and how results behave after the player finishes.

## Later: steering wheel support

When the Logitech wheel is available, identify its model and test steering,
pedals, and buttons in the target browsers. Try the Gamepad API first; evaluate
WebHID for device-specific features if needed. Provide calibration and
remapping rather than assuming axis layouts. Treat force feedback as a separate
experimental feature requiring hardware and browser verification; it is not a
first-release dependency. If the required wheel experience cannot be achieved
in the browser, reassess a native desktop version.

## Possible future additions

- More cars and tracks.
- Local multiplayer, if the interface and performance support it.
- More wheel models and force-feedback effects.

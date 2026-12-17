# Stillwater Golf Club

[Play Stillwater Golf Club in your browser](https://stillwater-golf-club.jag757.chatgpt.site/).

**The Lake Course** is an 18-hole, par-72 course measuring **6,800 yards from the Regular tees** and **7,200 from the Championship tees**. Each nine has five par fours, two par threes and two par fives. The Narrows is the original downhill par three. Loon Island has the only island green.

| Hole | Name | Regular | Championship | Par | How to play it |
| --- | --- | ---: | ---: | ---: | --- |
| 1 | Pine Landing | 382 | 410 | 4 | Drive down the broad left side. A pond guards the approach on the right. |
| 2 | Heron Bend | 417 | 441 | 4 | Follow the right bend around the left cove. Three small traps climb the right side of the green. |
| 3 | The Narrows | 165 | 180 | 3 | Account for the 15-yard drop to the green across the inlet. |
| 4 | Twin Creeks | 548 | 580 | 5 | Aim left from the tee, then cross the second creek to the right shelf. |
| 5 | Cedar Point | 336 | 356 | 4 | Play a fairway wood left or carry the inlet with driver. |
| 6 | Granite Run | 442 | 470 | 4 | Take the right half of the fairway to avoid the sand on this dry woodland hole. |
| 7 | Loon Island | 192 | 204 | 3 | Aim at the middle of the island. There’s room either side of the pin. |
| 8 | West Ridge | 403 | 428 | 4 | Shape your drive toward the left ridge. Two high bunkers guard the left side of the sloping green. |
| 9 | Eagle Bay | 516 | 531 | 5 | Drive to the shelf. Either cross the bay to reach in two or follow the bank for a wedge approach. |
| **Out** | | **3,401** | **3,600** | **36** | |
| 10 | Cove Bend | 412 | 438 | 4 | Carry the lake to the wide bank on the right. The fairway turns left uphill. |
| 11 | High Meadow | 383 | 404 | 4 | Drive over the rise and play uphill to the upper tier. A short miss can roll back down the bank. |
| 12 | Grist Mill | 534 | 558 | 5 | Cross the mill stream on the second shot. The layup shelf is on the left. |
| 13 | Cascade | 158 | 174 | 3 | Club down from the high tee. The waterfall pool guards the back of the green. |
| 14 | Long Hollow | 438 | 465 | 4 | Choose the wide left lane or take the narrow right side for a shorter approach. Bunkers separate the two. |
| 15 | The Elbow | 324 | 343 | 4 | Take a hybrid to the high right shelf or drive across the cove. Watch for three pot bunkers in front. |
| 16 | Split Pine | 556 | 583 | 5 | Drive along the left ridge, then skirt the pond. The green opens from the left. |
| 17 | Foxglove | 188 | 203 | 3 | Carry the dip and keep right of the long trench bunker. |
| 18 | Homeward | 406 | 432 | 4 | Split the bunkers and play toward the clubhouse, 350 yards beyond the pin. |
| **In** | | **3,399** | **3,600** | **36** | |
| **Total** | | **6,800** | **7,200** | **72** | |

## Play

[Download Stillwater · Wind & Light](https://github.com/Jg757/stillwater-golf-club/releases/download/wind-and-light/Stillwater-Wind-and-Light.html) and open it in a browser with WebGL 2 and hardware acceleration. The file includes Three.js and all game assets.

Each hole opens with a flight from behind the selected tee along the playing route to the green. Press **Space** or **Skip flyover** to get straight to the tee. Use **Gear → Fly over hole** for a slower pass. Audio starts after an interaction. Add `?play` to the URL to skip the opening flyover or `?tees=championship` to start from the back tees.

### Choosing a round

The game starts on No. 1 for all 18 holes. Use **Gear → Round** before the first stroke to choose just the front or back nine. You can also open the game with `?round=back` for the 10th tee or `?round=front` for the opening nine. Combine these with the Championship tees using `?round=back&tees=championship`.

### Playing the course

Before your first stroke, open **Regular tees** above the club at bottom left or **Gear → Tees**. Your selection lasts for the round. White markers identify the regular tees and gold markers identify the championship tees.

The top left shows the hole, par, distance to the pin, stroke and cumulative score. **E** means even. The red flag stays at the cup. Drag the aiming stick up and down to measure a longer or shorter shot, or sideways to aim. Use the plus and minus buttons for single yards. The readout shows the distance to the stick and how far you would have left. Allow for wind, elevation, shot shape and roll.

Scroll or pinch over the course to zoom around the golfer. Drag the course to orbit after zooming, or hold **Shift** and drag to orbit from the standard view. On the green, drag left or right to aim your putt with a steady camera. Use **Shift** while dragging to orbit there. The shot camera follows the ball in flight and restores your view at the next lie.

Press **B** or tap the expand icon to open the yardage book. Tap a spot or drag the target to move the same stick on the course. Pinch or scroll to zoom, then drag the background to pan. **Save A** keeps one line for comparison. Pick a second spot and tap the saved distances to switch between them. **Reset aim** restores the starting line.

On the fifth tee, choose **Fairway** or **Cut the corner** below the hole name. On No. 9, a good drive can set up **Go for green** with a 3-wood across the bay. The game selects this route when a clean shot from the fairway can finish on the green or fringe within 10 metres of the pin. **Lay up** follows the bank on the right. On Nos. 12 and 16, use the suggested layup or try for the green after a long drive. On 14, use **Left lane** or **Right lane** to choose a line around the middle bunkers. On 15, **High shelf** starts with a hybrid. **Carry the cove** trades a longer water carry for a shorter approach. The route buttons set the club and starting line. You can still change clubs, aim and power.

The wind arrow points where the air moves relative to your aim. A single compass direction holds as the course turns. The default 4 mph breeze helps on No. 1, blows into you on No. 6 and moves the ball left on No. 9. Click the wind indicator for a breakdown of headwind, tailwind and crosswind.

Choose **Scorecard** or press **S** while lining up. Select a drawing to read the tip, then choose **Practice** to try that hole on either set of tees. **Return to round** restores your original shot and score. Choose **Front nine** or **Back nine** for the drawings and totals on that side. On narrow screens, swipe sideways to see all nine drawings.

### Playing a stroke

Select **How to swing** above the bar for a demonstration. At bottom left, change clubs with the arrows and cycle between straight, draw and fade using the shape button.

In **Club** and **Pro**, use **Space** or the large swing button for all three presses. Each step registers as soon as you press down with a finger, mouse, pen or key. Lift between presses.

The first press sets the pace for the whole shot. Starting with a finger or stylus gives you 45% more time on both sweeps. Mouse, trackpad and Space use the desktop pace. The center target and strike penalties are the same for each input.

1. **Swing** starts the takeaway and sends the white line to the right.
2. **Set power** as the line crosses the distance you want. Gold marks 100% of the club’s rated carry in calm, level conditions. The stick measures your target independently. Press early to take distance off or push into orange for extra power. Chips and putts stop at 100%.
3. **Strike** when the return marker reaches center. Every shot gets the full return sweep, including short putts. An early strike pulls left and a late strike pushes right. Beyond 100%, the center zone narrows and misses move farther off line.

The bar itself accepts the same sequence of presses. **Gear → Difficulty → Relaxed** assists with aim and handles contact automatically. If the marker passes through orange and back without a power selection, the meter resets without a stroke. Missing the entire strike sweep results in late contact. Press **Esc** to cancel during either sweep.

For putts, the **max** distance below the putter adjusts to the distance to the cup. This gives you more room to set power on short putts. On a level green at speed 10, half the bar rolls about half the displayed maximum. Account for slope and green speed. White dots show the starting direction. The gold power mark is the suggested putt. Club and Relaxed show a gold line for the roll. In Pro, arrows on the green move downhill and speed up on steeper sections. Use **Grid** to toggle the overlay. The yardage book closes when you select the putter.

### Playing from rough

The label above the club identifies **Light rough**, **Rough** or **Heavy rough**. Penalties increase smoothly as the grass grows taller beyond the cut edge. All three difficulties use the same lie physics. All three show rated carry and estimated loss in yards below the club. A readout of **166 yd (−36)** means a full swing with this club carries about 130 yards from this lie in calm, level conditions. Wind, elevation and contact still matter.

### Controls

| Control | Action |
| --- | --- |
| ↑ / ↓ or the arrows by the club name | Choose a longer or shorter club |
| ← / →, drag the stick or putting surface, or use the aim buttons | Change direction |
| Drag up or down, − / + on the stick, or [ and ] | Adjust target distance |
| Q / E or the shot-shape button | Cycle draw, straight, and fade |
| Space or the large swing button | Start, set power, then time contact |
| C or the camera button | Reset the free camera, or cycle the fixed angles from the standard view |
| B or the expand icon | Open or close the yardage book |
| S or Scorecard | Inspect both nines or select a practice hole |
| R or Replay | Watch the last shot at half speed |
| T or Retry shot | Take back the most recent stroke and its penalty, if any |
| Return, Enter or Next | Advance after holing out when another hole remains in this round |
| M or the speaker button | Toggle sound |
| H | Open controls and rules |
| Esc | Open or close settings, cancel the meter, or leave a replay or tour |
| Gear → Fly over hole | Replay the tee-to-green flyover at a slower pace |
| Gear → New game | Restart the selected round with a blank card and your current settings. Confirm before clearing a round in progress. |
| Gear → Restart hole | Restart only the current hole. Confirm once if you have taken a stroke |

### Difficulty

The gear menu lets you change difficulty independently of tees. A clean strike at the same aim, power and lie produces the same flight in all modes. The levels change assistance, timing and the effect of missed contact.

| Mode | Aiming and power | Strike | Putting |
| --- | --- | --- | --- |
| Relaxed | Suggested aim, up to 103% power | Automatic | Break preview |
| Club (default) | Choose your line, up to 107% power | Center 8.6% at full power. Reach center in 0.93 seconds on touch or 0.64 with mouse or Space. | Break preview |
| Pro | Choose your line, up to 110% power | Center 4.7% at full power. Reach center in 0.69 seconds on touch or 0.47 with mouse or Space. | Animated downhill arrows on a grid |

### Round settings

Set the wind from 0 to 22 mph, rotate its heading, and select an 8-, 10- or 12-foot green speed. Larger green-speed values mean longer roll at the same launch speed. **Gear → Time of day** offers Morning, Afternoon, and Golden Hour. The gear menu also controls the tracer, full screen, and graphics quality. If a swing looks choppy, select **Gear → Graphics → Performance**. This lowers rendering cost while keeping the same swing timing and ball model.

Water or out of bounds adds one penalty stroke and returns the ball to its previous lie. A first shot into the lake leaves you playing your third stroke. The flag stays in. After holing out, press **Return** or choose **Next** on the result. In an 18-hole round that takes you from Eagle Bay to Cove Bend with your score intact. **Replay** shows the stroke again without changing the score. **Retry shot** undoes the last stroke. **Gear → Restart hole** clears the current hole. The final hole of the selected round opens the completed scorecard. Choose **New game** to play again.

**Gear → New game** is available during a round, including practice or a shot in progress. Opening the gear menu cancels an unfinished meter or pauses a shot in flight. Choose **Cancel** and **Resume round** to continue. Confirming **New game** ends practice, clears scores and replays, and returns to the opening tee of the selected round. You keep your active tees, difficulty, weather, green speed, graphics and sound. You can change tees again before the first stroke. Scores and practice progress last for the current tab session. Reloading the page resets the round.

### Graphics and frame pacing

Across the course, mowing passes catch light as the camera turns, and a short fringe follows the edge of each green. Look past the flag on No. 3 for the gaps between pine boughs and the light on the leaves. These changes affect the view only. If Ultra feels uneven, try **Gear → Graphics → High** to keep the new grass and trees at a lower rendering cost.

The golfer begins moving with the first press, turns as the power locks in and swings through the strike. The meter uses the press timestamp to register your input between frames. The camera follows the rising ball and centers it as the view switches to flight.

Impact effects are ready before the first swing. While a ball is in flight, the game prepares the grass, map and club recommendation for the next shot in short steps. Skipping ahead finishes the same calculation immediately. Wind moves the tree branches and lake ripples. Stronger winds add longer crests that break up the reflections. Fine stripes and grass fade into the distance to reduce shimmer. High and Ultra also soften leaf edges when multisampling is available.

## Golfer and swing

The golfer uses a Blender-fitted head, fabric and skin detail, and the existing Three.js animation. The takeaway stays wide before the right elbow bends. The lead arm stays long through contact, then the elbows fold as the club wraps around the shoulder. The grip and clubface turn together. At the top, the leading edge follows the line of the lead forearm. The putter and chip keep their shorter motions. The golfer’s animation uses the same club speeds and ball simulation at either meter pace.

The head mesh and maps were adapted from [Human Head by Grab3D](https://grab3d.com/models/anatomy/human-head/) under CC0. All player assets are embedded when you build the game. The offline version needs only **index.html**. See [the asset notes](src/player/README.md) for the packed formats.

## Deploy

Copy **index.html** alone to the public root of a static host. Serve it as UTF-8 HTML. There is no backend, service worker, CDN, login or asset directory. Hosts enforcing a restrictive content security policy must allow the bundled inline script and stylesheet, for example with hashes of their exact contents.

To serve the included build locally, run this in the repository root and open [the local game](http://127.0.0.1:8080/).

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

## Build and verify the source

The development build used Node.js 22.14 and npm 10.9. The initial dependency installation needs a network connection or a populated npm cache. The committed lockfile pins the toolchain. Run the following in this folder.

```sh
npm ci
npm run build
npm test
```

The build writes **index.html** and copies it to **dist/index.html** for distribution. Edit the files in **src** to make changes. The ball and swing tests run in Node. They cover the shot outcomes, the joint constraints, shoulder height and motion, forearm angle at address, clearance between the right forearm and left wrist, the sequence of rotation and alignment of the club with the ball on uneven ground. They also check for rotation within the grip and measure the leading edge against the forearm at the top of the backswing. The browser checks use an installed Google Chrome and the Playwright library. They open an isolated offline session, exercise the controls, and accelerate waits between strokes. Allow about one minute for the benchmark.

The 18 yardage sheets in **src/charts** are included in the build. After changing the course geometry, regenerate them with `node build-map.js` before building. Regeneration requires `cwebp`.

```sh
npm run test:browser
npm run test:controls
npm run test:camera
npm run test:press
npm run test:tablet
npm run test:transitions
npm run test:round
npm run test:championship
npm run test:nines
npm run test:yardage
npm run benchmark:front
npm run benchmark:front -- --full
npm run benchmark:front -- --performance
npm run benchmark
```

The tablet test plays a drive on Split Pine and checks the next shot in landscape and portrait. It checks the visible controls, carry label, scorecard and the touch meter against the shot clock. Chrome also tests a magnified and panned page. If you have Playwright WebKit installed, repeat with `npm run test:tablet -- --webkit`.

The press test sends separate down and up events using Chrome’s touch, mouse, pen and keyboard input. It checks power, accuracy, input timing, pause, cancel and restart. The controls test checks launch framing, the single aiming stick, center strike, short putts, putting guides, rough readouts and first bounce on No. 9. The transition test compares the next shot after skipping ahead, partially preparing the shot and letting preparation finish. It checks replays and shader counts at impact on holes 1, 9 and 3. The nine-hole test checks both shorter formats, touch navigation, the carry on 10 and practice across the turn. Each full round test plays all 18, tests both routes at Eagle Bay, Long Hollow and The Elbow, verifies the running score and checks that a return from practice restores the original shot. The yardage test covers target movement, comparison, zoom, retry, putting and the transition from 9 to 10. The front-nine benchmark measures holes 1 and 9. Each phase reports the sample count, frames per second, median, 95th percentile, maximum interval in milliseconds and number of frames over 34 ms. The **--full** option uses a 1920 × 1080 viewport with device scale 2 and records through the first ten frames at the next lie. Each row also includes the average triangle count. The original benchmark uses No. 3.

Run `npm run card` to create **Stillwater-Front-Nine.jpg**, **Stillwater-Back-Nine.jpg** and the two-page **Stillwater-Scorecard.pdf** in **scorecards**. The generator uses the same surface functions as the game.

### Render the No. 3 showcase again

Run the following on a machine with Chrome, WebGL 2, WebCodecs H.264 encoding, FFmpeg and ffprobe. FFmpeg and ffprobe must be on the command path.

```sh
npm run capture -- MyRound.mp4
npm run capture -- Swing-study.mp4 --study
```

The first command records the 36-second single-hole sequence at 30 fps. The second records an 18-second study at 60 fps. It shows the same 8-iron shot in real time, face-on at one-third speed and down the line at half speed. A fairway chip and a putt follow in real time. The study uses separate practice situations. The showcase follows one continuous playthrough of The Narrows. Earlier standalone recordings label it Hole 01. New captures use Hole 03.

Each command renders the game in a 1920 × 1080 browser viewport and replaces the named video if it exists. It uses a fixed capture clock, a deterministic tee input and a solver-selected putt. The footage comes from the same renderer and shot model as interactive play. Audio is synthesized in an offline Web Audio context. FFmpeg muxes the H.264 stream with a normalized stereo AAC track.

## Project guide

| File | Responsibility |
| --- | --- |
| src/main.js | Input, states, settings, penalties, scoring, restart and replay |
| src/routing.js, src/inward.js, src/atlas.js | Hole definitions, landing targets, cross sections and yardages |
| src/landmarks.js | Timber mill, wheel, cascading water, rock shelves and clubhouse |
| src/world.js | Change holes and release the previous landscape |
| src/card.js, src/score.js, print-card.mjs | Playable scorecard, practice selection and print layout |
| src/course.js | Height, contours, materials and hole boundaries |
| src/physics.js, src/caddie.js | Flight, impact, rolling, cup capture and shot suggestions |
| src/render.js | Shaders, lighting, depth, shadow maps, reflections and camera effects |
| src/terrain.js, src/grove.js, src/groundcover.js | Course mesh, mountains, plants, grass and shore |
| src/swing.js | Motion curves, two-bone inverse kinematics, contact, speed, aim and terrain adaptation |
| src/golfer.js, src/tailor.js | Collar, shoulder and sleeve surfaces, elbow and forearm contours, stitching and local shading |
| src/hand-frame.js | Wrist positions, right forearm taper, shoulder and elbow movement, sleeve position relative to the chest and rotation through the release |
| src/hands.js, src/envelope.js | Sculpted hands and glove, plus skin that flexes between the right palm and forearm during play |
| src/portrait.js, src/player | Fitted head, face maps, cap, garment and arm detail |
| src/equipment.js | Shoes and clubs |
| src/props.js | Ball, flag, markers and particles |
| src/viewport.js | Visible browser dimensions, page zoom, scroll and rotation |
| src/meter.js | Power selection, return stroke and contact timing |
| src/camera.js, src/flyover.js, src/director.js, src/study.js | Interactive coverage, course tour and recorded sequence |
| src/sound.js | Web Audio synthesis and mixing |
| src/template.html, src/app.css, src/map.js | Interface and generated course map |
| build.js, capture.mjs | Offline bundling and showcase capture |
| test.js, course-test.js, playability-test.js, swing-test.js, browser-test.mjs, control-test.mjs, press-test.mjs, transition-test.mjs, round-test.mjs, nines-test.mjs, gamebench.mjs | Model checks, browser tests and benchmarks |

See [REPORT.md](REPORT.md) for results and limitations. The bundled rendering engine carries the [Three.js MIT notice](THREE-LICENSE.txt).

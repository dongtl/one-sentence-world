# One Sentence World

English · [简体中文](README.zh-CN.md)

A browser puzzle game where one true sentence survives a reset. Carry a fact into the next room and let AI agents turn it into a new puzzle, with device drawings and a verified solution.

**Explore → keep one true fact → reset → enter a puzzle shaped by that fact.**

[Start on a computer](#start-on-a-computer) · [Play on a phone](#play-on-a-phone) · [First puzzle](#controls-and-the-first-puzzle)

## Which fact survives?

Run `npm start` and open [the greenhouse exit](http://127.0.0.1:4173/?demo=seedling). You just coaxed the last seedling into bloom. Your tank and battery are both full. The world can remember only one of those three facts.

![Three facts at the greenhouse exit lead to a river crossing, a race against the clock or a winter seed vault.](docs/images/ui-v032-seedling-en.png)

Try **“This seedling is blooming.”** Harvest seeds at station 3 and store them in the vault at station 4. Your tank is empty. Spring soaking needs a full tank. Which sentence will you keep through winter?

Use **Choose another memory** to try a water crossing or a timed charge challenge from the same exit. The demo runs offline with a separate save. In the campaign, automatic selection can also send the seedling on a pollen run. The card tells you which story to expect. Picking a challenge manually takes priority.

### Which fact will bring the ship home?

Choose **“The water tank is full”** at the greenhouse exit. Sail from #3 and light the beacon at #4. The tide cuts you off. You can return to the first bank with one sentence. Which supply do you want at the next exit?

![The returning tide. The beacon is lit, two units of water remain and the battery is empty.](docs/images/ui-v034-tide-en.png)

* **Keep the remaining water** to turn the wheel at #5. Cross again and relight #4. You finish with a full battery.
* **Keep the light** to power the fog collector at #6. Cross with a full tank and the beacon still lit.

Guide the ship home at #7 and leave through #8. Keeping the empty battery strands the ship. Use **Restart room** to try again. In the campaign, the same full tank can also lead to [Twin ferries](http://127.0.0.1:4173/?demo=ferry). The preview stays the same when you return to the same greenhouse exit.

### Bring the light into the next room

At the lighthouse exit, keep **“The beacon is lit.”** with automatic selection, or open the [Twin prism demo](http://127.0.0.1:4173/?demo=prism). The same lighthouse is now #3. Open its shutter to send a beam across the board.

![The beam reaches the prism from above. The first catch costs two water.](docs/images/ui-v035-prism-en.png)

* **#4** steers the beam right or down. **#5 and #6** share an axle. Turning either moves both. Try as many adjustments as you like.
* When the beam hits **#7**, catch it there. You can change your mind until you catch the first beam. Top first costs 2 water and leaves a full battery. Left first costs 2 charge and leaves a full tank.
* Aim at the other face and catch the light again for free. Leave through **#8**. Keep the water level, the charge, the new prism or the original light.

The demo has its own local save. **Restart room** restores the light if you lose it in a reset. It also lets you try the other order.

### Keep the lighthouse or take the prism?

At the [twin prism](http://127.0.0.1:4173/?demo=prism) exit, leave **Your next challenge** on automatic. Pick a card to preview the next puzzle. Only the fact you confirm travels with you.

![Four facts at the same exit. The lighthouse offers gear calibration and the prism offers a timed echo.](docs/images/ui-v036-choice-en.png)

* **Keep the lighthouse** for an untimed puzzle. In the offline room, #3 drives the tide gauge and #4 changes direction. Check the gear steps before you turn. Mark 1, then pay 2 charge to open the gate or reach 5 to keep a full battery.
* **Take the prism** to race the echo. Send at #3, switch to receive at #4 and return to #3. Collect early for 2 charge or wait for the last beat to collect for free. If time runs out, switch back to send and try again.

After early pollination or winter, the old plant and the new honey or seeds offer the same choice. Even a plant that lost its bloom can drive the gauge. Selecting a specific challenge overrides the automatic routes. An AI design can change the machinery. The verifier checks that winning requires using the chosen object, working elsewhere and returning to it.

In v0.35 all 32 tested pairs after the fog crossing repeated the same station order. In v0.36, `npm run measure:prism` tests both crossings and both first faces across 16 starts. The two devices lead to distinct mechanics and station orders in all 64 pairs. The script also replays water and charge for 256 continuations in total. Run `npm run verify:choices` to check the cards and play both routes with isolated saves.

### Where does your device take you next?

Finish the [Two-stroke depot](http://127.0.0.1:4173/?demo=depot) and open **Keep one fact**. On automatic, keeping the plant gives you a reserve puzzle. Keep the freight gate instead to open a waterway. The demo uses its own save.

When two devices are available in later generated rooms, check both cards. Either device can take on a different job next time. The one you keep appears as **#3** with its original appearance and state. Even a plant without a flower works.

* **Store and reset.** Build up a reserve at #3. Keep that amount through a reset to recover the other resource.
* **Open the canal.** Open the crossing at #3, then work on the far bank.
* **Switch workshop.** Use #3 and a reversible mechanism. Look for the right gear, valve setting or light pattern.

The automatic offers skip the last task family. You can still carry water or charge, or choose a challenge by hand. The game generates only the room you confirm. The same checks apply to AI designs and built-in rooms.

Run `npm run measure:journeys` for six early exits and three 25-room campaigns. In v0.37 the two choices had different mechanics in all 81 pairs and different station patterns in 80. All 162 solutions used #3. Run `npm run verify:journeys` to check both languages and the three themes with disposable saves.

### What can an empty battery do?

Try the [Last tram](http://127.0.0.1:4173/?demo=tram) offline with a separate save. Power up at #3. Your carried charge sets the starting mark. Use the boost at #5 at least once and crank at #4 to land on the marked number. Return to #3 to dispatch. Only turns count, so take your time planning.

* Stamp at #6 with two or more beats left for full water and one charge.
* Wait until one beat remains to fill the battery and keep your water. Missed it? Return to #3 and dispatch again for free.

![Even with empty reserves, four cards offer two recipes, a timed delivery, a switch workshop and a reset.](docs/images/ui-v038-four-en.png)

On ordinary four-card exits, automatic mode keeps both device jobs. If a resource would duplicate one of them, water offers **Two recipes** or **Glaze wheel** and charge offers **Timed delivery** or **Twin bells**. In the garden, even an empty tank can start a seed with charge. Choose the trade that leaves more water or more charge. Only the fact you confirm travels onward. The opening tutorials and manual challenges keep their own rules.

In v0.38, `npm run measure:four` replayed 72 branches at 18 exits. Resource and device tasks overlapped at 15 exits before this change and none afterward. Five exits still share an abstract visit order. Run `npm run measure:four -- --long` to replay two 45-room paths from a simulated late starting point. Run `npm run verify:four` to check four screen sizes, both languages, three themes and a missed tram with a reload.

### Same tram, different sentence

Try the [Pressure tram](http://127.0.0.1:4173/?demo=shift). You carried **3 charge** and need **11 marks**. Power up at #3. Coils #4, #7 and #8 add up to six marks at low pressure. With your charge, that leaves a gap of two. Which coil should you double? What if you had brought just one charge?

![A latched three-mark coil brings the total to six. At high pressure, selecting #8 previews ten marks.](docs/images/ui-v044-shift-en.png)

* Switch pressure at #5. High reserves one water and doubles newly latched coils. Going low returns the water. Latched coils keep their marks. Select a coil marked ✓ and operate it again to release it.
* Latch all three and hit the exact target. The clock starts when you dispatch at #3. Return to low pressure before dispatch to save one more water on a last-beat stamp. To take the ticket into the next room, choose “The ticket is stamped.”

This offline example has a separate save. From room 9, automatic mode tries this rule first for ordinary tram jobs. A model can submit `tramShift` to choose the coil order, a target of 10 or 11 and the ticket stop. General model programs and fallback rooms must also pass delivery and retry checks. Run `npm run verify:shift` to check both languages, all three themes, touch controls and both rewards.

### Circuit plotter

[Try the demo in its own save](http://127.0.0.1:4173/?demo=plotter). The head starts at B2. Its direction depends on the battery charge you kept. Water is at the lower left, power at the upper right. Which fact would you like to carry forward?

1. Spend 1 water at **#3**. Queue up to eight commands with **Left**, **Step** and **Right**. Turns rotate in place and Step advances one square. Previewing is free. Match both the square and its arrow.
2. Check your route and press **Run**. In timed rooms every walk between stations, command and final weld uses heat. In the demo the four commands to the power pad cost six turns, leaving exactly three to get to the station and weld. You can also operate #4, #5 and #6 individually.
3. Weld at **#7**. The water pad gives 3 water and 1 power, the power pad gives 1 water and 3 power. Keep one true sentence at the exit. Undo reverses the entire batch. Before welding you can recenter and restore heat for free at #3. Moving or reloading clears unexecuted commands.

![Previewing the power route with position, heading and cost for each command](docs/images/ui-v051-plotter-en.png)

In automatic play the director checks the last ten rooms for collection and processing jobs on ordinary battery routes. When a repeat is due, the model can design another puzzle or choose pads and arrows when offered `plotter`. The verifier checks both rewards with real walks. The client verifies the program independently. Run `npm run verify:plotter` to play both routes offline.

### Tide freight

[Try the crossing in a separate offline save](http://127.0.0.1:4173/?demo=freight). The power order needs two crates weighing 7 in total. Can you afford to fetch the far crate first and double back?

1. Spend 1 water to open **gate #3**. You have 9 turns plus the charge carried from the last room. Each step, pickup and delivery costs one turn. Looking at a crate is free.
2. Choose two crates at **#4 to #7**. For example, `5 B·4` means crate B at station 5 weighs 4. Select a second crate to preview the total, the trip to the dock and whether you can deliver on time.
3. Deliver at **#8**. A water order pays 3 water and 1 charge. A power order pays 1 water and 3 charge. Take just one fact through the exit. If the load is wrong or the tide runs out, undo a move or return to #3 to clear the hold and restart the clock for free.

![Crate B is aboard. Selecting D shows a delivery on the last turn.](docs/images/ui-v050-freight-en.png)

For ordinary automatic battery challenges, the verifier looks back 12 rooms and replays crossings that only start the clock on the other bank. To avoid a repeat, the model can write another program or, when offered `freight`, choose a pier layout, four weights and two orders. The verifier walks all 12 pickup orders with the game's automatic pathfinder. Both rewards must be reachable and at least one winning pair must miss the tide in reverse. Run `npm run verify:freight` for an offline playthrough.

### Skyline theatre

[Play Skyline theatre](http://127.0.0.1:4173/?demo=skyline) in an independent offline save. Which city would you print if you could carry only one fact into the next room?

1. Light the projector at **#3**. The charge you brought sets the starting position of strip A.
2. Slide A with **#4 and #5** or B with **#6 and #7**. Each column shows the taller building. Zero means empty. Select a rail to preview the next skyline, then walk over and operate it. You can reverse a slide.
3. Match all six columns and print at **#8**. Water gives 3 water and 1 charge. Power gives 1 water and 3 charge. Print once, then choose one true fact at the exit.

![The illuminated skyline above the map, the two targets and a preview of moving strip A left.](docs/images/ui-v049-skyline-en.png)

In automatic charge routing, the verifier checks for a familiar mirror job in the last 12 rooms and tries the old moves with up to two exchanges. An AI designer can propose a different program or, when offered, specify two masks, B’s starting position and two silhouettes via `skyline`. The verifier checks all 16 placements before accepting either goal. First encounters, timed jobs and manual selections keep their rules. Run `npm run verify:skyline` to play through both rewards.

### Switchyard

[Play Switchyard](http://127.0.0.1:4173/?demo=yard) with a separate offline save. Two tankers and two battery cars are waiting at the top of the map. Your one fact picks the order.

1. Get both orders at **#3**. Keep water or charge through a reset, then return to #3 to load. The water order pays 3 water and 1 charge. The charge order pays 1 water and 3 charge.
2. Match the train on the left to the order on the right. **#4, #5 and #6** swap cars 1 and 2, 2 and 3, or 3 and 4 respectively. Select a lever to preview a swap, then approach and use it. Matching cars stay put. Repeat a swap to reverse it.
3. **Dispatch at #7** when the order matches, then reach the exit. Keeping just the dispatch receipt loses the train's other state.

![The train, its order and the preview of swapping the first two cars at lever 4.](docs/images/ui-v048-yard-en.png)

Automatic charge routing checks the last 12 rooms for a familiar selector job. The verifier replays the old switch order when that challenge recurs. The designer can propose a different puzzle or use `yard` to choose one of 12 starting trains and paired orders. Each proposal must pass the ordinary checks. Run `npm run verify:yard` to exercise both routes.

### Hourglass relay

[Try a separate offline save](http://127.0.0.1:4173/?demo=hourglass). Split the sand at #3 and reset with one true sentence. Keep water to start at the west station, or charge to start in the east. Flip the hourglass at #4 and return to the station you started from. Take your time to think. The clocks advance only when you act.

![West needs 1 sand. Flipping would leave 4 sand and 4 gate beats for a three-step walk home](docs/images/ui-v054-hourglass-en.png)

You start with 7 sand. Each step or wait costs one sand and one gate beat. Flipping gives back the sand you spent and costs one gate beat. **Flip too early and you run out of sand on the way home. Flip too late and the gate shuts.** The board previews the flip. You can undo a mistake or retry at your station for free when either clock runs out.

<details>
<summary>Show both solutions</summary>

In this demo, the walk to #4 takes three steps from either station. Walk up to the glass, then wait before flipping.

| Keep | Depart from | Wait at #4 | Sand before → after | Seal with | Final reserves |
| --- | --- | --- | --- | --- | --- |
| Water | West #5 | 1 beat | 3 → 4 | 1 sand | 3 water, 1 charge |
| Charge | East #6 | 3 beats | 1 → 6 | 3 sand | 1 water, 3 charge |

Both routes leave one gate beat on arrival. Seal immediately, then walk to the exit. Select **Retry demo** to try the other route.
</details>

For automatic timed charge puzzles the verifier looks back 16 rooms and replays the familiar sequence of preparing, keeping charge, then using two or three distinct stations. The designer can submit custom rules or choose one of 10 combinations of glass location and station targets with `hourglass`. Run `npm run verify:hourglass` to exercise both routes.

### Comet snapshots

[Try the observatory](http://127.0.0.1:4173/?demo=comet) with a separate offline save. The charge you brought into the room affects when the comet passes each lens. Split the beam at #3, reset with one true sentence about water or charge, then start the clock at #4.

![The comet passes the west lens at count 8. The first shot on the water track is ready.](docs/images/ui-v047-comet-en.png)

* **Keep water** to photograph the comet at the west lens (#5) at count 8, then the east lens (#7) at 2. Finish with full water and one charge.
* **Keep charge** to use the east lens (#7) at 7, then the center lens (#6) at 1. Finish with one water and full charge.

Those times apply to this demo. Think for as long as you like. Each step, wait or first photo costs one turn. For example, `#5 @ 8` means press the shutter at #5 when the clock reads 8. Arriving at 10 gives you two turns to wait. Return to #4 to develop both photos. If you miss a shot, retry there for free. This erases the first photo and keeps your track.

Ordinary automatic timed battery rooms check the last eight rooms for repeated reset sequences. A model can use `comet` to pair two lens orders with different rewards or design another timed challenge. Validation uses actual moves. Run `npm run verify:comet` to replay both paths in temporary saves.

### Switchback lifts

[Try Switchback lifts](http://127.0.0.1:4173/?demo=switchback) offline with a separate save. In this example A starts at floor 3 and B at 0. Start the motor at #3. Select #6 twice, once before moving and once after the first move. Watch how the preview changes as A approaches the diamond on floor 1. Only A on floor 1 can release #4 in this room.

![The highlighted A1 stop and the projected changeover in Switchback lifts](docs/images/ui-v052-switchback-en.png)

Pick a delivery before switching. One order needs one change of direction and the other needs at least two. The harder order can pay out water or charge. You can backtrack freely while steering. Only dispatch at #7 starts the clock in timed rooms. Sign at #8 within five turns or retry for free at #7 after expiry. At the exit, pass on a single true fact.

The first Twin lifts lesson allows free switching. In automatic battery rooms the lifts take a six-room break between appearances. If a lift room is still in the last twenty rooms, the next lift offer uses a marked floor. A designer can pick a verified `twinLifts` combination of starting direction, changeover and destinations. Saved rooms keep their original controls. Run `npm run verify:switchback` to test both payouts and the previews.

### Twin lifts

[Try the twin lifts](http://127.0.0.1:4173/?demo=lifts) in a separate offline save. The sentence you keep sets the starting floors. A starts at the retained charge and B starts at three minus that charge. Even an empty battery gives you a playable starting pair.

![A starts on 3 and B on 0. Selecting the down control shows A moving to 2 while B stays put.](docs/images/ui-v046-lifts-en.png)

* Start at #3. Switch between moving together and moving in opposite directions at #4. Controls #5 and #6 move the lifts one floor. A dash means that car stays at its limit. Use this to adjust just one car.
* Match **A0 B2** for full water or **A1 B3** for full charge in the demo. Dispatch at #7. On timed jobs, sign at #8 within five turns. If you miss it, return to #7 to retry for free. The floors stay aligned.

Ordinary automatic battery routes check the previous ten rooms for another collection and processing job. A model can propose two destinations with `twinLifts` or design a different challenge. The engine checks the actual operations. Later rooms can have other starting floors and destinations. Run `npm run verify:lifts` to replay the demo and an untimed zero-charge room.

### Two banks, one bonus

[Try the Prismatic exchange](http://127.0.0.1:4173/?demo=banks) in a separate offline save. Use the seedling at #3 to open the canal. Each bank spends one unit to supply the other resource. The first bank gives two units, the second gives one. Which fact do you want to carry out?

![The shore balancer shows both the immediate exchange and the one charge left after delivery.](docs/images/ui-v045-banks-en.png)

* Select #4 or #5 to compare the results without spending a turn. Going to #4 first leaves **1 water**. Start at #5 to keep **1 charge**. Undo the first operation to change your mind.
* Use the other bank, pay one of each at #6 and leave through #7. The inspector only predicts an exit balance when the selected action settles it for every winning route without another reset.

Across eight fresh offline runs of eight rooms after the greenhouse, four of twelve apparatus crossings used to require three or more exchanges at one station. None did on the same runs after the change. New apparatus crossings with compulsory triple exchanges go back to the designer for revision. Existing saved rooms retain their rules. Run `npm run verify:banks` to check both routes in both languages and all three themes.

### Canal convoy

Once the game is running, [try the canal convoy](http://127.0.0.1:4173/?demo=convoy). Use the seedling you carried in at #3 to launch five boats. Berths A through E run from top to bottom. Droplets mark water, bolts mark batteries. The two water boats start at B and D.

You can sign one order. Move the water boats to **AB** to keep full water, or to **DE** to keep a full battery. Each winch from #4 to #7 swaps two neighboring boats with different cargo. Select a winch to preview the result. Use it twice to reverse the swap.

![The water boats are at A and D. Selecting winch #6 previews the swap from AD to AC.](docs/images/ui-v043-convoy-en.png)

<details>
<summary>See both demo routes</summary>

- For full water, launch at #3 and use #4, #6, then #5. The water boats move from BD to AD, AC and AB. Sign at #8 to finish with 3 water and 1 charge.
- For full charge, launch at #3 and use #7, #5, then #6. The water boats move from BD to BE, CE and DE. Sign at #8 to finish with 1 water and 3 charge.

You can change your mind until you sign. At exit #9 you can keep the full reserve or the signed waybill. Only one fact travels onward. The demo has its own save.

</details>

Later automatic crossing jobs include convoys. A model can set the starting berths and both orders through `canalConvoy`. Any two arrangements must be at least three adjacent swaps apart. The expanded program still goes through the engine checks. Run `npm run verify:convoy` to test touch controls and saves offline.

### Star darkroom

[Open the offline darkroom](http://127.0.0.1:4173/?demo=plate) and make an exposure with the seedling you brought from the last room. Your one sentence determines which constellation you must print. The demo uses a separate save.

The water plate needs **only A and D** lit. A and B are on. Switch #6 flips both B and C. Does that bring you any closer?

![The target is AD and AB is lit. Selecting switch 6 previews AC without changing the plate.](docs/images/ui-v042-plate-en.png)

<details>
<summary>Show both solutions</summary>

1. Start with water or switch to charge at #4. Expose at #3. One reserve fills and the other empties. You can still switch plates and expose again before resetting.
2. Keep the full reserve and confirm the reset. The other reserve returns to 2. Spend 1 of it to load the plate at #8.
3. For water, press #5, #6 and #7. The lights go from AB to AC to AD. For charge, press #4 and #5 to get A, then B alone. Press any switch twice to reverse it.
4. Print at #8 and leave through #9. Water leaves you with 3 water and 1 charge. Charge leaves 1 water and 3 charge. You can also take the printed chart as your one fact.

</details>

Later automatic storage jobs alternate with darkrooms. A model can use `starPlate` to design the wiring and both targets. The game checks that the solutions differ and every win needs a one-fact reset. Run `npm run verify:plate` to exercise touch controls, resets and reloads.

### Sky relay

Try the [offline flight](http://127.0.0.1:4173/?demo=sky) with a separate save. The music box you kept now launches a glider. It's seven steps to the airdrop, and you need one more unit of range to pick it up. Would you like to finish with a full tank or a full battery?

![With 3 range left, pickup is 5 units out of reach. The updraft is just 2 steps away.](docs/images/ui-v041-sky-en.png)

<details>
<summary>Show both routes</summary>

- **Full tank.** Fill up at #4 and launch at #3. You have 3 range. Walk 2 steps to #6 and catch the updraft with 1 left. That gives you 10, just enough to travel 9 steps to #7 and collect the cargo.
- **Full battery.** Charge at #5 and launch at #3. You have 8 range, enough to go straight to #7 and collect the cargo.

After pickup, take your time docking at #8 and leaving through #9. If you run out of range you can launch again at #3 for free. Thinking costs nothing. Keep just one fact at the exit, with the stored cargo as a new option.

</details>

In later automatic rooms, the longer wing, updraft position and dock can change. A model can choose flight parameters with `skyRelay`. The game measures the walking distances on the map, sets the ranges and checks the puzzle. Run `npm run verify:sky` to test both routes and reloads.

### Twin bells

In the [offline concert](http://127.0.0.1:4173/?demo=bells), each bell records how many beats are left when you ring it. To fill the tank, record **6 on blue and 4 on gold**. Swap those numbers for a full battery. Either bell can go first. The demo has a separate save.

![Gold recorded 6. The blue bell needs 4, and the catalogue predicts a four-beat wait on arrival.](docs/images/ui-v040-bells-en.png)

For water, start the ten-beat clock at #3 and walk to blue #4. At 8, press **Wait 1** twice and ring at 6. Return to #3, start again and walk to gold #5. Let the counter drop to 4 by waiting two beats. Ring, collect at #6 and leave through #7 with just one fact.

Walking and waiting cost one beat per turn. Take as long as you like to think. If time runs out, restart free at #3. Your first note stays unless you erase it at #6 between trips. Both notes have optional sound effects.

Automatic mode checks the last 20 rooms for a verified timed challenge. Old records without that detail can still lead to the tram first. In two 45-room replays favoring timed jobs, v0.39 offered 11 trams and v0.40 offered 7 trams and 7 concerts with six beat pairs. Later rooms depend on earlier choices. Run `npm run measure:four -- --long` for the current route or `npm run verify:bells` for both melodies, missed beats, undo and reload.

### Twin glaze kiln

Try the [offline kiln](http://127.0.0.1:4173/?demo=kiln) with a separate save. You bring in a full tank and no charge. Light the kiln at #3 and use gold at #5. You now have exactly the two water and one charge for celadon. Why won’t it fire? The wheel reads 4 and celadon needs 3.

![The solid square shows mark 4. The dashed square previews 5 after a blue coat. Celadon needs 3 and gold needs 6.](docs/images/ui-v039-kiln-en.png)

Blue at #4 spends one charge for one water and advances one mark. Gold at #5 reverses the trade and advances four. After 10 comes 0. One coat of each restores your reserves and advances five marks. Try that twice from 4, then return to #3. For the gold piece, aim for mark 6 with zero water and three charge. Walk to the exit before picking one fact about the piece, water or charge. Resetting in the room puts out the fire. A finished piece alone cannot open the door.

The automatic offer looks back up to 20 rooms for a previous recipe. In the v0.39 recipe-first replay, the same 45-room run went from 20 gardens to 10 gardens and 10 kilns. Run `npm run measure:four -- --long` for that route or `npm run verify:kiln` for both finishes, undo and reload.

### One telegram before the storm

Choose **“The battery is full”** and leave the challenge on automatic. At **Storm Post**, send from #3. The demo gives you 9 turns. Reading and thinking cost nothing. The two route buttons above the map count both walking and operating devices.

![Storm Post with 9 turns left. A direct trip takes 7 turns and fills the tank. The relay takes 8 and fills the battery.](docs/images/ui-v033-pulse-en.png)

* **Direct to #4** takes 6 steps and 1 operation. Rain Port leaves you with 3 water and 1 charge.
* **Relay through #5 to #6** takes 8 turns. Using #5 closes the direct line. Thunder Tower leaves you with 1 water and 3 charge.

Missed the signal? Return to #3 and resend for free, even after using the relay. Once the telegram arrives, the clock stops. Sign at #7 and head to the exit. You can keep the water, the charge or the signed receipt. Only one survives. Other seeds can swap the rewards and change the paths.

<details>
<summary>How we tested the opening</summary>

In v0.34 the lighthouse had no controls in any of 32 continuations from 16 openings. With v0.35, both first faces worked from every arrival. Run `npm run measure:prism` to replay all 64 wins and test four memories at each exit. Run `npm run verify:prism` to check the beam, undo, reload and both orders in an isolated profile.

Before the flower update, keeping the flower and keeping the charge led to identical sequences of device operations in 5 of 16 offline openings. Now every flower route requires using the seedling. Six openings led to pollination and ten to winter. A second sample of 12 split evenly. All 84 rooms across the three choices were solvable. Disabling the plant's actions made all 28 flower rooms unsolvable.

In v0.32, 26 of 28 full-charge openings still accepted the same winning replay after five extra waits just after the timer started. In v0.33, none did. All 56 direct and relay trips succeeded using the same automatic walks as the inspector. Run `npm run verify:pulse` for both last-turn deliveries, a missed signal on each leg, undo, reload and the responsive layout.

In v0.33 the same four device operations worked in all 28 full-tank openings. In v0.34 we played both returns in 16 lighthouse rooms and all four deliveries in 12 ferry rooms. All 80 trips reached the exit. Run `npm run verify:tidal` to try the choices, an empty battery, reloading and restarting in a separate test profile.

Run `npm run measure:seedling` and `npm run measure:seedling -- --holdout` to replay both samples on this version. Run `npm run verify:seedling` for three themes, both languages, pollen expiry, winter saves and returning to the greenhouse. Model tests use simulated responses.

</details>

## One river, two different calls

Run `npm start` and open [the two-harbor demo](http://127.0.0.1:4173/?demo=harbor). Select a ferry to inspect it. Walk up and operate it to commit. **Water #3 heads to the near harbor. Charge #4 heads to the far harbor.** After the first job, decide whether you would go back for a full load, then use **Compare** to check your guess.

![The charge ferry is selected. The inspector explains how much time a full load can save at the far harbor.](docs/images/ui-v031-harbor-en.png)

At the exit, keep just the fact about your remaining cargo and leave the next challenge on automatic. Two units require a manual round trip. With three, spend one to skip it. The bell is a much longer walk at the far harbor. Destinations are set before departure and can swap in the campaign. **Retry demo** lets you try the other ferry. Each demo and the campaign have separate saves.

<details>
<summary>Reveal both results and the checks behind them</summary>

Counts start after the first job and use the device buttons for walking. Both include signing, reaching the exit and completing the next room.

| Cargo | Spend one here | Return with a full load | Faster choice |
| --- | ---: | ---: | --- |
| Water · Near harbor | 16 + 25 = 41 | 27 + 17 = 44 | Spend one to save 3 turns |
| Charge · Far harbor | 20 + 37 = 57 | 31 + 17 = 48 | Return to save 9 turns |

Footwork, other actions or a custom challenge can change the result. The engine measures the shortest manual wins from both starting amounts. Express must save 8–10 turns at the near harbor and 16–20 at the far harbor. A model proposing a different gap receives the measured costs for repair. The comparison uses offline rooms and keeps verified current-room counts if the follow-up times out.

Run `npm run verify:harbor` to check all four paths. Run `npm run measure:harbor` for 96 offline maps or append `-- --holdout` for a separate 48-map sample.

</details>

## Twin ferries — would you go back for one more charge?

Run `npm start` and open [Twin ferries](http://127.0.0.1:4173/?demo=ferry). The demo runs offline with its own save. Select a ferry above the map to inspect its route and cargo. You commit when you walk up and operate it.

![The charge ferry has passed inspection. Lifting now costs one charge. Returning to signal 5 keeps all three.](docs/images/ui-v028-ferry-en.png)

**Water ferry #3** lifts first and tests second. **Charge ferry #4** tests first and lifts second. After the first job, check the price of the next one. Spend a unit on the spot or return to **signal #5** and switch it for free. After signing, you'll have two units left or all three. You still get just one sentence at the exit.

Automatic selection occasionally proposes this fork for crossings. AI can design other routes. The map previews both cargoes only when all four reserves are reachable from the same start without a reset. Resetting mid-trip may cost you the right to sail. Restart the room to recover it. Run `npm run verify:ferry` to replay the checks offline.

[See another river crossing](docs/images/ui-v016-route-en.png)

### Does the shortcut pay off?

When the second job costs one unit, select **Compare** above the map. Both rows start on your current tile and include walking, operations and the exit. The default follows the device buttons. If manual footwork can save turns, **Fewest turns** shows that comparison too. Trying either view costs no turns and keeps your save intact.

![Charge ferry comparison. Spending one takes 15 turns here and 35 next. Switching the signal takes 28 here and 17 next.](docs/images/ui-v030-tradeoff-en.png)

Here a 13-turn detour saves 18 turns later. From a different side of the tester, the detour can cost 21 turns. The game checks both continuations locally, keeping the cargo fact with **offline generation** and **automatic selection**. It shows only this room if it cannot verify both follow-ups. A different fact, custom challenge or AI design can change the result. Run `npm run verify:tradeoff` to reproduce the comparison.

### What is the third unit worth?

At the ferry exit, keep a sentence about the cargo and leave the challenge on automatic. In these demos, two units require a manual round trip. With three units you can pay one to start immediately or take the trip to save it. From the same starting tile the shortest manual route takes 35 turns. Express takes 17.

- [Rain tower](http://127.0.0.1:4173/?demo=rain) — Spend 1 water to add 3 rain. The wheel adds 1. Reach exactly 7.
- [Polar lights](http://127.0.0.1:4173/?demo=aurora) — Start at 2. The prism spends 1 charge to double the light. The wheel adds 1. Can you reach 10 using just one charge?

![Polar lights offers a paid express start or a manual start that keeps all three units of charge.](docs/images/ui-v029-aurora-en.png)

Both links start with full cargo in separate offline saves. Select a station above the map to inspect it before spending anything. Wheel uses are limited. Undo a move to try another order. The campaign avoids recent repeats. Whenever this challenge appears, the engine tests the same board with two units and three, requiring express to save at least eight turns. Run `npm run verify:cargo` to replay the checks offline.

## Bring your flower into the next puzzle

Run `npm start` and open either link. Each demo has its own save and runs without model requests.

- [Windborne pollen](http://127.0.0.1:4173/?demo=pollen) — Gather pollen from **station 3**. Dew first can finish in one trip. Sun first saves water but requires a second pickup. Every step and action costs a turn. If the pollen expires, gather more for free. Pollinated beds stay in bloom.
- [Seeds through winter](http://127.0.0.1:4173/?demo=winter) — Harvest at **station 3** and store seeds at **station 4**. Your tank is empty. The spring nursery needs both seeds and a full tank. Which sentence will you keep through winter?

![In spring the vault holds seeds and the tank is full. Warming the bed saves water.](docs/images/ui-v026-winter-en.png)

You can also start in the garden below. At the exit, keep the bloom and leave the challenge on automatic. Its card previews what the flower will do. After both challenges appear within the last 20 rooms, ordinary selection resumes. The seeds or the honey jar can travel onward. Only one fact survives each time.

In v0.26 we replayed 16 offline garden saves. Previously 15 led to the same prism room. Now six lead to pollination and ten to winter. The verifier checks that every win requires the original flower. Run `npm run verify:bloom` to check both languages, three themes, pollen expiry and winter saves.

## Try Magnet yard

Run `npm start` and open [Magnet yard](http://127.0.0.1:4173/?demo=magnet). This offline demo has its own save. Can you finish with extra water, then change your mind and leave with extra charge?

![A car waits on the left with the wheel and motor. The magnet is on the right. The inspector previews the next delivery.](docs/images/ui-v058-magnet-en.png)

1. Start the shielded car at **#3**, the device you brought with you. Pick a number to inspect it, approach it and confirm to operate. The two platforms above the map show which side holds each load.
2. Move the **wheel (#4)**, **magnet (#5)** and **motor (#6)** to the right, one per trip. Never leave the magnet with either machine on a platform without the car. Return with a load or call the empty car left at **#3** or right at **#7**.
3. The **last machine delivered to the right** sets the payout. In this demo the wheel gives 3 water and 1 charge, the motor gives 1 water and 3 charge. Returning a load to the left or moving the magnet keeps the current payout.
4. Sign at **#7** to lock the payout, then walk to the exit. Keep one true fact, including the new receipt if you like.

In a campaign the yard can appear on a **Device trade** when automatic selection has usable room history. The model can propose a launch reserve and two payout pairs with `magnetYard`. The engine verifies both routes. Other verified trades, including Rainlight garden, remain possible. Run `npm run verify:magnet` to test both endings locally.

## Try Rainlight garden

Run `npm start` and open [Rainlight garden](http://127.0.0.1:4173/?demo=garden). The demo has its own save and makes no model requests.

1. Sow at **station 3, the seed bed**. Your three units of inherited water become two water and two charge.
2. Pick a flower. **Rain** needs 3 water and 1 charge. **Light** needs 0 water and 3 charge. The catalogue shows three exchange rates. Each resource caps at three. A trade needs space for its full yield.
3. Select a machine to preview the change above the board. Match a pair and bloom at **station 7**. You can change your mind until you bloom. Blooming locks the reserves.
4. Reach the exit. Keep one fact about your water, your charge or the blooming plant. Choosing the plant carries its appearance into the next room.

![Light has bloomed. The board shows zero water and three charge at the open exit.](docs/images/ui-v025-garden-en.png)

The rates and targets vary in regular play. For this automatic trade challenge the AI can invent a different setting. The engine checks two wins from the same start without a reset. One opens the exit with water to spare and little charge, the other with charge to spare and little water. A trade after unlocking cannot count as a second finish.

In v0.25 we replayed both branches of 28 previous tide locks. Taking the water branch and carrying water onward used to lead to 28 crossings. Now 16 lead to gardens and 12 to crossings. In a separate 360-room offline sample, canal lift openings fell from 80 to 60. Back-to-back lift openings fell from 11 to 5. We replayed both finishes in all 15 gardens. These figures describe offline samples only. Use `npm run verify:garden` for the UI and `npm run verify:variety -- --all` plus `npm run verify:variety -- --holdout` for the two sample groups.

## Try Twin tide lock

Run `npm start` and open [Twin tide lock](http://127.0.0.1:4173/?demo=tide). Use the **Tide splitter** and choose **Reset with water or charge**. You now have two units of each resource but can keep only one fact. Would you like to leave with water, or take one extra action to recharge the battery?

![Two verified finishes from one reset, showing the water and charge left at the exit](docs/images/ui-v024-tide-en.png)

Each card shows the reserves at the exit for one verified route. **Only device operations count.** Each browser saves its own progress. Restart the demo to try the other route without changing your main save.

<details><summary>Reveal both demo solutions</summary>

Use the splitter and reset with one true fact.

- **Keep water** to restore a full battery. Open the intake at the splitter, run the reversible wheel, then open the lock. Leave with 2 water and 0 charge.
- **Keep charge** to lower the water line. Pump at the wheel, open the intake at the splitter, return to the wheel to generate power, then open the lock. Leave with 0 water and 2 charge.

Choose a single fact again at the exit. In regular play the water level after the split can vary with the incoming fact and room seed.

</details>

In v0.24, after a reset puzzle, automatic water challenges can offer this fork in a later reset room. The AI designer receives the same preference. A sound single-route draft can still pass. The game only shows these previews after finding and replaying two routes from the same position, each using one reset, with different station visits and a tradeoff in final reserves.

Across the same 18 offline runs of 20 rooms each, v0.23 had 121 solutions with a reset. None offered both wins at the first reset. In v0.24, 28 of 118 such rooms offered both. All 360 generated rooms still required the incoming memory. These results describe the built-in samples only. Run `npm run verify:tide` for the bilingual demo or use `npm run verify:variety -- --all` and `npm run verify:variety -- --holdout` for the two sample groups.

## Try the Starlight loom

Run `npm start` and open [Starlight loom](http://127.0.0.1:4173/?demo=loom). Select a shuttle and compare the three lights under **Now** and **After**. A shuttle flips two lights together. The needle flips only B. Match the base, record it at the loom, then decide whether to fill your tank or keep more charge at the star gate.

![The BC shuttle preview lights all three letters. The charge finish needs A and C.](docs/images/ui-v021-loom-en.png)

<details><summary>Reveal both solutions for this demo</summary>

Use the AB shuttle and the B needle to leave only A lit. Record the base at the loom.

- **Leave with 3 water and 1 charge.** Use AB again and light the star gate.
- **Leave with 1 water and 3 charge.** From the recorded base, use BC and then the B needle. Light the star gate.

At the exit you still carry just one fact into the next room. In regular play your inherited charge changes the starting lights. In timed rooms you can restart an expired clock at the loom for free and keep your pattern.

</details>

In v0.21, keeping charge on automatic selection can break a run of prism rooms. Across four offline seeds of 20 rooms each, prism rooms fell from 25 in v0.20 to 13, with 12 looms. Adjacent solutions with the same device visit pattern rose from zero pairs to three. These figures cover the built-in generator only. Run `npm run verify:loom` to check both demo endings.

## Try Echo lighthouse

Run `npm start` and open [Echo lighthouse](http://127.0.0.1:4173/?demo=echo). On a custom port, add `?demo=echo` to the game URL. The five offline demos have separate saves and leave your main progress untouched. Language, sound and theme settings are shared.

Send from the lighthouse, switch the antenna to receive, then select the lighthouse again. **6 → 2** means you have six beats left and will arrive with two. Each step, action or wait takes a beat. Catch now for two power or wait until **1** for a free catch. At zero, switch back to send and try again for free.

After catching, light the harbor in receive mode to keep your power. Switch back first to trade one power for two water when lighting. Choose a true fact about the remaining supply to take into the next room.

![Echo lighthouse with six beats left and a four-step return route.](docs/images/ui-v019-echo-en.png)

### Keep the water or the charge?

Leave the lighthouse with **1 water and 3 charge**. With **Choose automatically**, water leads to a choice of two recipes and the full battery gives you a timed challenge. The seedling offers the reset. Compare all four cards before confirming. You can edit your sentence or choose a challenge manually. No room is generated while you compare the cards.

![The lighthouse exit offers two recipes, a timed challenge, a reset and a crossing.](docs/images/ui-v038-echo-en.png)

| Resource kept | 0 or 1 unit | 2 or 3 units |
| --- | --- | --- |
| Water | Memory reset | Terrain crossing |
| Charge | Reversible routes | Timed challenge |

These are starting preferences. If both previous rooms used the preferred mechanic, the game usually switches to the other one in the row.

**After two rooms with countdowns**, keep any amount of charge at an ordinary exit with **Choose automatically** selected. The card offers **Untimed routes**, even if both rooms also involved switching. Walk, wait and try both directions without a deadline. To keep racing, choose **Timed challenge** manually.

After a recent crossing followed by a reset, two or three water can also lead to a trade with two verified finishes. Ordinary four-card exits can offer recipes or timed deliveries sooner to avoid duplicating a device task. Check the preview. A manual selection takes priority. A reset before reaching the exit still stays in the same room.

### What if I keep the device?

Look for the device number and the next challenge on the same card. In this Twin lifts run, keeping water opens a crossing, keeping charge offers untimed switches, and keeping **“The towers received their cargo”** from **#8** leads to **Budget and reset**. That last choice means you must keep one fact again **inside** the next room. Another run can offer different challenges.

![Three choices after Twin lifts. Device 8 offers a resource puzzle with a required reset.](docs/images/ui-v056-device-en.png)

Compare the cards locally, then pick one to preview. Change the challenge below the cards to override the automatic offer. Typing the same fact gives the same preview. AI interpretation of free text may incur a charge. The preview describes verified mechanics, leaving the layout and solution for you to discover.

**Try two endings from one exit.** In the cooling room below, keeping the empty tank means another reset. Keep **“Cooling chamber 2 is sealed”** instead and the chamber travels with you. Use it to open a canal, cross and work on the far bank. Only the chosen fact survives.

![The empty tank offers a reset, the battery offers a timed challenge and device 5 opens a canal.](docs/images/ui-v057-exit-en.png)

With automatic selection and valid room history, if a single earned device would duplicate the water card’s reset or crossing at an ordinary generated exit, the device gets a different job. Look for **Device trade** when a simple swap would repeat the last challenge. Trade at the carried device using the new room’s supplies and choose a water-rich or charge-rich finish. If a trade came up recently, the game can still offer a familiar crossing or reset.

In v0.20, all four lighthouse endings produced different water and charge solutions in offline play. We replayed all eight paths and none worked without the retained fact. The same check runs on 80 recorded resource choices. These are sample results. Mechanics can recur. Run `npm run verify:fact-routes` to test the bilingual previews and saved results with an isolated Chromium profile.

## Try Tide scales

Open [Tide scales](http://127.0.0.1:4173/?demo=balance). For a custom port, append `?demo=balance` to your game URL.

Start the winch. The filled mark shows the current tide and the dashed outline previews your next move. Use the lever to switch between **forward two** and **back three**. Stay between 0 and 5. When you first reach 1, use the winch again to mark the tide.

Pay two power to open the gate now, or keep going to 5 and let the tide open it. The extra turns let you carry a full battery into the next puzzle.

![The tide winch in reverse gear. Its scale shows a move from 4 back to 1.](docs/images/ui-v018-scales-en.png)

## Try the Two-stroke depot

Run `npm start` and open [the depot](http://127.0.0.1:4173/?demo=depot). For a custom port, append `?demo=depot` to your game URL. This demo generates rooms offline and has a separate save. Refresh to resume, choose **Retry demo** to start at the depot again, or use **Back to game** to return to your main save.

Choose a supply valve and head to the press. Until you load it, you can close the valve and change your mind. Water mode saves one operation and leaves a full tank but an empty battery. Power mode requires cooling and leaves one water and two power. Which fact will you keep for the next room? Select a device to preview the cost, then confirm the operation once you arrive.

![The power valve is open. Loading the press will consume one water, add one power and heat the press.](docs/images/ui-v017-depot-en.png)

## Themes and fitting the game to your screen

Choose **Forest**, **Graphite**, or **Warm paper** in the header. The page, terrain, built-in devices and generated device recipes change together; the geometry, rules, inherited fact and gameplay save stay the same. Graphite is the neutral default. The preference is saved independently and can be changed during a run. Sound settings are in the header **Sound** menu, with independent music/effects/local voice/mute.

The play surface follows the browser's **current usable viewport**, including resizing, fullscreen changes and the effective CSS dimensions after browser zoom. Desktop panels keep selected actions, current water/power and feedback visible. Long briefing, description and rule text scrolls inside its panel. Selecting a device keeps the page in place. Compact desktops put the catalogue in the control row; wide layouts show it beside the map.

The compact top rows keep the room title and inherited fact visible. Open **Room info** for AI configuration status, room source and diagnostic export. The catalogue shows its total count, including the exit; longer catalogues have a real scroll area, visible range and up/down buttons. Selecting a map number locally reveals the matching catalogue entry. Ordinary rooms show all entries together when space permits.

Narrow windows (width≤800px) and very short windows (usable height≤540px) use a stacked page and a closable edge panel for selected devices. Feedback stays at the visible viewport edge. **Esc** or **Close details** returns focus to the device. Audio and memory controls take precedence. The map preserves its grid ratio, may shrink to24px tiles, and keeps the player in view by local scrolling when a dense map cannot fit. Complete-name catalogue targets remain at least44px. No per-computer resolution setting is needed; unusually long text or constrained map content still requires internal/page scrolling, while current actions and feedback stay anchored.

| Forest | Graphite | Warm paper |
| --- | --- | --- |
| ![Forest theme](docs/images/ui-v014-forest-en.png) | ![Graphite theme](docs/images/ui-v014-graphite-en.png) | ![Warm paper theme](docs/images/ui-v014-paper-en.png) |

Swarm collaboration is a backend development reference. The separate construction experiment has been removed from normal game navigation and this play guide. Its code remains available in [developer experiment notes](docs/experiments/swarm-rebuilding.md); it is not another player mode to learn. Integrating its orchestration into the original generation pipeline is separate future work.

[Catalogue and header fix](docs/releases/0.14.0.md) · [Viewport verification](docs/releases/0.13.0.md) · [Gameplay and model evaluation](docs/releases/0.12.0.md) · [Native pen.dev design](design/gameplay-v014.pen)

## Direct the AI, then test its world

**Keep a different fact and try another route.** From room two, revisit the greenhouse exit and choose a different true sentence. The game uses the run seed, room number and fact to plan passages, walls and station sites. In a crossing puzzle, look for the lift and resource tools on the near bank and the calibrator across the water. The AI receives a floor plan and six safe sites. It can also use legacy layouts. Offline synthesis can fall back to compact placements for difficult constraints such as short timers. Saved rooms keep their original maps.

At a completed room, open **Direct the AI designer** in the memory panel:

1. Choose **AI design** or **Quick offline generation**. AI design uses the configured model account, takes time, and may recover with an explicitly marked offline room after validation failures. Offline generation bypasses model requests. AI design is unavailable until a model is configured; “AI configured” in **Room info** reports configuration, not an API availability test.
2. Pick **Choose automatically**, **Resource tradeoffs**, **Reversible routes**, **Timed challenge**, **Memory reset**, or **Terrain crossing**. The mechanic is checked against reachable gameplay, including procedural recovery.
3. With **AI design** you can add up to 160 characters of inspiration. The model can use your idea, subject to rule checks. Offline generation hides this input. Then choose one true fact to carry.
4. Confirm the fact, generation method and challenge together. The panel shows the current task and elapsed time. **Cancel and stay here** preserves the current room and save.
5. Inspect the new room's actual source. A model room uses AI-written rules and, when needed, new device drawings. Procedural recovery fulfils the mechanic but does not use the inspiration.

**Check the route before you move.** Select an interactive device to see a dotted path to the tile where you will stand. An exclamation mark in the diamond means you can get there, but the device will be blocked on arrival. The forecast counts each step. With five turns on the clock, a four-step walk leaves one turn to use the switch. Previewing costs nothing. Walking stops beside the device so you can decide whether to operate it.

Expand **Exact rules** for the conditions, priority and resource caps of each branch on arrival. After you operate a device, **Feedback and hints** shows what actually changed. The inspector updates to preview the next operation. Expand **Devices and clocks** above the map to check the current state.

**Undo last command** reverses one command, including an entire walk. Up to 40 commands survive a reload. A fact reset, room transition, restart or checkpoint return clears the undo history. **A little hint** gradually reveals the current obstacle, a useful device and one concrete step. It uses the actual current state and never moves the player.

**Which device?** Ask for a second hint in [Windborne pollen](http://127.0.0.1:4173/?demo=pollen). Choose **Inspect #3** to see the saved flower's rules without moving or spending a turn. The number matches the map, catalogue, inspector and fact preview. Only clicking the button changes your selection. Numbers belong to the current room and never travel with the fact.

New rooms keep the original device name and distinguish repeated names in each language. Older saves keep their original text, so use the numbers to tell identical labels apart. Run `npm run verify:identity` for the offline interface checks.

Clicking a floor tile now plays **one real engine move at a time**. Each tile consumes its actual turn and clock ticks and saves the completed prefix. Press **Esc**, **Stop walking**, a manual movement key, or open the memory form to stop. Undo reverses the whole completed walking command, including after a reload. Reduced-motion mode removes decorative flashes and schedules steps without a visual delay.

Generation distinguishes resource sequences, reversible routing, necessary fact resets and terrain crossings. The engine verifies that a reset puzzle cannot be solved without a reset. History penalizes repeated families and fingerprints. The finite rule set can still repeat. Original drawing recipes produce device art.

AI proposes bounded rule programs, the engine simulates and checks them, and revisions can patch the rejected program using actual counterexamples before artists draw accepted devices. **Current limitation:** the four-job real-model comparison initially fell back4/4. Both thinking-initial jobs produced no draft. Fast-initial drafts were explicitly identified by a later provenance audit as the donors for repairs funded by the paired jobs' unused quotas. One transferred draft and real drawing passed; the reset repair still recovered offline. This cross-job repair and its6.2s continuation are not evidence of a thinking-draft pipeline, fresh end-to-end latency or a general success rate. Default design uses fast JSON and patch repair; optional thinking applies only to the first request, configurable with `OSW_PUZZLE_THINKING`. This remains a prototype, with measured checks rather than a claim of commercial readiness or unlimited novel content.

The direct inspiration input is not written to save/diagnostic fields. AI-created game text can reuse its words and is saved with the room.

<details>
<summary>See the reset preview and a real AI generation record</summary>

**One sentence changes the reset.** Filling the tank drains the battery. Keep “The water tank is full” and reset: the water stays, while the battery returns to full charge. The preview compares what each choice preserves and restores.

![Reset preview comparing water and battery choices, with before-and-after values](docs/images/memory-reset-en.png)

**Agents design the room and draw its devices; the harness verifies the result.** This v0.12.0 screenshot replays the accepted DeepSeek Flash program “Bloom for Current” and its real device drawing. The carried bloom enables the resource tradeoff; the room's model source is explicit. This is one accepted delivery, with the failures reported above.

![Accepted real-model resource puzzle replayed in the v0.12 interface](docs/images/ui-v012-model-en.png)

</details>

### Layout playtests

Each run started with the same blooming seedling fact. Run `node scripts/verify-puzzles.mjs --count=20 --seed=20261204` locally to repeat the offline check. We recorded movement directions from one winning replay per room and counted distinct sets of active device locations independently of names and numbering.

| Version and seed | Solved | Grids | Device site sets | Walks | Strategy fingerprints | Mean steps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.15 · 20261204 | 20/20 | 3 | 5 | 14 | 15 | 15.8 |
| 0.16 · 20261204 | 20/20 | 20 | 20 | 20 | 16 | 16.9 |
| 0.16 · 781045 | 20/20 | 19 | 20 | 20 | 17 | 16.6 |
| 0.17 · 20261204 | 20/20 | 20 | 20 | 20 | 18 | 16.2 |
| 0.17 · 781045 | 20/20 | 19 | 20 | 20 | 18 | 15.1 |
| 0.18 · 20261204 | 20/20 | 20 | 20 | 20 | 18 | 16.6 |
| 0.18 · 781045 | 20/20 | 20 | 20 | 20 | 18 | 14.7 |
| 0.19 · 20261204 | 20/20 | 20 | 20 | 20 | 18 | 15.9 |
| 0.19 · 781045 | 20/20 | 20 | 20 | 20 | 18 | 15.8 |

In v0.17 the verifier also records the order in which its winning replay uses devices. Using one station, then another, then the first again gives `aba`. Resets use `R`. The sequence ignores names, walks and waits. It uses one solver replay per room and never logs player clicks. The first run went from six distinct patterns to nine. The second stayed at eight. Prism rooms fell from four and three respectively to two per run. Both runs still required a reset in four rooms.

In v0.18, both runs went from nine to eight rooms whose solution used both a collector and a processor. Each run included one Tide scales puzzle and nine distinct interaction patterns. Both still had one pair of consecutive rooms with the same title. Run `npm run verify:balance` to play through both endings.

In v0.19 we also replayed seeds `29011` and `930217` after developing the change. Across four runs of 20 rooms, solutions using both the collector and processor fell from 31 to 24. Adjacent pairs repeating those jobs fell from 10 to 0. Eight adjacent pairs still shared a station visit pattern. Results describe these offline samples only. Run `npm run verify:puzzles -- --seed=29011 --count=20` to check one run and `npm run verify:echo` to play through both prices.

The verifier records whether its solution used a memory-dependent pump and a resource-consuming console without a reset or crossing. After this combination, the model gets a suggestion to change the jobs. The offline generator can try a timed return, a crossing or a reset while preserving the chosen challenge. It can also try a dial after two single-visit sequence puzzles in ten rooms. Model feedback was tested with simulated responses.

## Music, sound, and narration

Click **Enable audio** above the room to start listening. **Music**, **Effects**, and **Voice** have independent on/off buttons. Expand **Volume and mute** for three volume sliders and **Mute all**. Settings survive reloads in the same browser; a newly opened page stays silent until enabled again. Backgrounding the page pauses audio. These settings are separate from your game save.

The ambient score and interaction sounds are synthesized by original project code, including room variations and a short motif when a fact survives a reset. No music tracks, recordings, samples, voice models, paid TTS, or external audio downloads are required.

Narration reads a few key moments in the selected UI language using an available **local device voice**. Voice availability and tone vary by browser and operating system. If no matching local voice exists, the written cue remains and the page explains the limitation; remote voices are not selected. System voices retain their platform's terms and are not bundled or relicensed by this repository. See [audio sources and behavior](NOTICE.md#audio--声音).

## Supported devices and requirements

This is a browser game. The machine running the server needs Node.js 22 or later. Players opening its website do not need Node.js or a model API key. The runtime has no npm dependencies, so `npm install` is not required.

| Device | How to play |
| --- | --- |
| Windows computer | Run the server locally and open it in a browser, or visit a hosted instance |
| macOS computer | Run the same source locally and open it in a browser, or visit a hosted instance |
| iPhone / iPad | Open a computer's LAN server or a hosted instance in a browser |
| Android phone / tablet | Open a computer's LAN server or a hosted instance in a browser |

Development and automated verification currently run on Windows. macOS, iOS, and Android are compatibility targets awaiting real-device acceptance testing. Responsive layouts, tap-to-move, and on-screen direction buttons are implemented.

## Start on a computer

Download and extract the source, then open the project folder containing `package.json` and `server.mjs` in a terminal. Replace the example paths below with your actual extraction folder. Open the game through the server; double-clicking `index.html` does not start the complete game.

### Windows: PowerShell

~~~powershell
Set-Location -LiteralPath 'C:\path\to\one-sentence-world'
node --version
npm.cmd start
~~~

`node --version` should show `v22` or later. The Windows example uses `npm.cmd` to avoid PowerShell execution-policy restrictions on `npm.ps1`.

### macOS: Terminal

~~~sh
cd "/path/to/one-sentence-world"
node --version
npm start
~~~

### Open, stop, and restart

Open [the local game](http://127.0.0.1:4173/) once the server starts. Keep the terminal running while playing. Press `Ctrl+C` in that terminal to stop the server. After restarting the computer, return to the project folder, start the server again, and reopen the original URL to continue saved progress.

From v0.8.0, `npm start` automatically reads the optional project `.env`; existing process environment variables take precedence. Restart the old process after changing model settings, `HOST`, or `PORT`. This explicit form also works:

~~~sh
node --env-file=.env server.mjs
~~~

The default URL is `http://127.0.0.1:4173/`. If you change `PORT`, use the matching port in your browser. Saves are associated with the address, as described below.

## Play on a phone

### Option 1: Connect to a computer on the same Wi-Fi

1. Connect the phone and the computer running the game to a LAN that permits communication between devices. A wired computer and a phone on the same router's Wi-Fi also work when the router permits this traffic.
2. Prepare `.env` in the project folder. If it does not exist, use the first-time copy instructions in “Configure AI generation” below. Model settings may remain empty for a mobile trial.
3. Change the existing `HOST` and `PORT` entries in `.env` to the following values. Edit existing entries rather than adding duplicates:

~~~env
HOST=0.0.0.0
PORT=4173
~~~

4. Stop the old server, then run this command from the project folder:

~~~sh
node --env-file=.env server.mjs
~~~

5. Find the LAN IPv4 address of the computer's active network adapter. On Windows, run `ipconfig` and look for the Wi-Fi or Ethernet adapter you are using. On macOS, check the IP address of the active connection in the system network settings. Use the computer's address on that LAN, such as `192.168.1.20`.
6. Open `http://192.168.1.20:4173/` in the phone's browser, replacing the example IP with the computer's actual address. If Windows Firewall asks to allow Node.js networking, allow it on the private network used for the LAN.

`0.0.0.0` is a server listening address. Enter the computer's actual IP on the phone, even if the startup log shows `0.0.0.0`. On a phone, `127.0.0.1` and `localhost` refer to the phone itself and cannot reach the computer.

Keep the computer awake, connected, and running the server throughout the trial. This method cannot connect when the phone uses only cellular data, the Wi-Fi isolates guest devices, or LAN routing rules block device communication. The computer can continue using its original `http://127.0.0.1:4173/` URL.

### Option 2: Visit a hosted website

After deploying the service to a server and providing an accessible URL, computers and phones can open it in a browser. The hosting server keeps the game service running; players do not need to deploy the project on their own devices. The source and ZIP archive do not automatically provide a public website. Hosting requires a separate deployment. Model configuration stays on the server.

## Controls and the first puzzle

Use the language selector in the header to switch between English and Chinese at any time. The choice is saved in this browser. Switching updates the interface and room text while preserving the current game state.

| Action | Computer | Phone / tablet |
| --- | --- | --- |
| Move to a floor tile | Click the tile to follow an available path | Tap the tile to follow an available path |
| Move one tile | WASD or arrow keys | On-screen direction buttons below the map |
| Wait one turn during a countdown | Press `.` or click “Wait one turn” | Tap “Wait one turn” below the map. Rooms without timers hide this button |
| Inspect a device | Click it to read its name, purpose, and requirements | Tap it to read its name, purpose, and requirements |
| Walk to or operate a device | Use the text button in its details; E also operates a nearby device | Use the text button in its details |
| Follow the next objective | Read the current objective and use its action button | Read the current objective and use its action button |
| Remember a fact and reset | Use the memory panel and confirmation dialog | Use the same panel, the phone keyboard, and confirmation dialog |

Try the first greenhouse puzzle in this order:

1. Follow the objective to find the pump and fill the tank. Pumping drains the battery.
2. Write “The water tank is full”. Preview that only the water level is kept and that the reset restores the battery's starting charge.
3. Use the restored charge and retained water to complete the lighting and growing objective, then walk to the exit.
4. Preview a fact at the exit. On automatic selection, water leads to a crossing, charge starts a timed challenge and the blooming plant leads to pollination or winter. “Choose another memory” returns from the second room to the same greenhouse ending.

Timed devices count game turns. Clicking a distant tile can move several tiles in one action, consuming a turn for each step. Chinese and English facts work locally, including “The battery has 2 units of charge”. The sentence must match the current state.

In the greenhouse, the reset dialog lets you compare keeping water versus battery. Previewing does not change progress; the reset happens only after confirmation. The objective card then shows the water and battery values before and after the latest reset, saved with the run. The second room explains the inherited memory, and “Choose another memory” lets you compare the other branch.

### A timed approach

[Try the Echo reconstruction room](http://127.0.0.1:4173/?demo=resonance) in a separate offline save. Use #3, keep the two units of charge and reset. Select #4. The dotted walk takes four steps, even though the closest side is only two steps away. The clock starts when you operate the tuner. Approaching from the other side lets you reach the seal with one turn left.

![A four-step route to the far side of the tuner before the countdown](docs/images/ui-v053-resonance-en.png)

On a fixed floor with three mandatory timed stations, a device walk can choose another side when the usual approach would miss the deadline. You still operate each device yourself. If you are already beside it, **Switch sides** is optional. Each step costs a turn and Undo reverses the walk as one command. Clicking a floor tile always targets that tile. Branching routes and exact beats keep their normal controls. Run `npm run verify:resonance` to replay the example.

## Facts become the next puzzle

Before completing the greenhouse, you can retain water or power. Victory unlocks a third fact: **“This seedling is blooming.”** The same seedling, its identity and its appearance enter the next room. Its position may change. Its flowering state must affect a real operation in the verified solution.

After the authored greenhouse, the shipped browser requests free puzzle programs. A model designs actual conditions and effects without a reference checker/latch room. A compiler supplies identifiers, bilingual bindings, a compact layout and device drawing assignments. Every delivered room must require at least three interactions (four at later target tiers), contain useful choices with different consequences, use the inherited fact and produce a new carryable binary state. It **replaces** the previous fact; memories do not accumulate into an inventory of powers. Existing saved rooms remain playable; their next transition adopts the new generator.

The director selects underrepresented combinations of resource allocation, conversion, routing, ordering and timing. An independent 16,000-state engine analysis checks actual necessary interactions and consequential choices. It rejects incomplete evidence, recent equivalent mechanics, repeated strategies and dominant profiles. Twenty compact history entries survive reloads. Cosmetic differences and a model's own difficulty claim do not establish variety or quality.

![An actual v0.8.0 model-designed resource conversion and routing puzzle, replayed in the browser with its model label](docs/images/puzzle-v080-en.png)

*An accepted DeepSeek Flash program with resource conversion and routing, including a newly drawn device. In the final continuous 20-room online sample, 4 rooms came from the model and 16 from procedural fallback. The configured model's delivery remains limited. See [the bounded acceptance results](docs/releases/0.8.0.md).*

<details>
<summary>Actual engine evidence for this model room · Spoilers</summary>

![The collapsed-by-default design panel opened to show the real challenge, four necessary interactions, choice evidence and source](docs/images/evidence-v080-en.png)

</details>

Click a suggested fact to see its source object and canonical sentence. Reset previews show the actual state changes. Cancel changes nothing. A next-room transition is committed only after local validation and replay; a failed generation preserves the current room and greenhouse checkpoint. “What did this fact change? · Spoilers” is collapsed and explains actual counterfactual evidence when opened.

Supported facts are existing water/power values 0–3 and declared device states 0/1, including a true zero state. Canonical Chinese and English sentences work locally. Other phrasing may be parsed by the configured model, but must still resolve to one declared fact matching the current state. Arbitrary new rules, relationships, executable code and multiple simultaneous facts are unsupported.

The offline fallback has a bounded set of layouts and procedural drawing variants. It supports continued play, with recent-room checks, without promising infinitely unique puzzles. The project does not train a model or maintain a global asset collection. Model and offline sources are shown separately; a ready model indicator alone does not prove a room came from the model.

| Bound | Current value |
| --- | --- |
| Fact definitions per room | 2 resources plus at most 2 device facts |
| Active inherited facts | 1 |
| Room size / devices / fields | 5–13 columns, 4–11 rows / 14 devices / 9 fields |
| Custom drawing recipes | 3 per room, including carried art; latest 12 in the run cache |
| Drawing layers | Up to 10 per idle/active state |
| Search / recent-room checks | 16,000 states / 20 compact mechanic entries and 6 legacy signatures |
| Model generation | Up to 4 program submissions, 2 drawing attempts, 52-second total budget; 2 concurrent generation requests |
| Protocol input / sequence bound | 64,000 bytes / room index up to 1,000,000 |

The sequence bound is an integer guard, not a promise of one million authored levels. A carried object's recipe travels with its fact, so cache eviction does not replace its appearance.

## Configure AI generation

Without a model connection, the built-in generator provides playable rooms. To use AI agents, first create `.env` in the project folder. If it already exists, edit it and retain its current settings; skip the copy step below.

First-time setup in Windows PowerShell:

~~~powershell
Copy-Item -LiteralPath '.env.example' -Destination '.env'
~~~

First-time setup in macOS Terminal:

~~~sh
cp .env.example .env
~~~

Make sure the filename is exactly `.env`, without an additional `.txt` extension. Dotfiles are hidden by default on macOS; open the project folder in a code editor to edit the file.

Open `.env` in a text editor, remove the leading `#` from the model entries you need, and set the full Chat Completions URL and model ID. Set a key if the service requires authentication. The values below are placeholders:

~~~env
OSW_MODEL_URL=https://your-model-host.example/v1/chat/completions
OSW_MODEL_NAME=your-model
OSW_MODEL_API_KEY=your-key
~~~

~~~sh
node --env-file=.env server.mjs
~~~

Restart the server after editing `.env`. The key stays on the server. Official DeepSeek Flash uses fast JSON with an 8,192-token cap for new puzzle programs and a 30-second request allowance. Drawings and other short tasks default to 20 seconds; `OSW_MODEL_TIMEOUT_MS` controls these from 1,000–30,000ms. The total model-room allowance is 52 seconds. Reasoning-enabled experiments exhausted the smaller token/time budget before reliable final programs, so this version uses concrete program submissions and engine feedback. It never displays or stores a private reasoning transcript.

New designs use `programVersion:1`: bilingual objectives, resources, bounded integer fields, devices with declarative `when/set/add` actions, exit conditions and a new outgoing fact. The reserved `memory` alias refers to the actual carried state. No generated JavaScript executes. The model can revise its program after concrete compiler, solver or gameplay feedback. Older API clients retain the previous design contract for compatibility.

The “AI connected” indicator, or a health response with `mode: "model"`, means that the server loaded model settings. Check the room's collaboration record to see whether an actual generation request succeeded.

The room designer proposes a program; the compiler creates layout bindings and asset briefs. The harness searches a solution, replays it without the carried fact, and checks actual gameplay quality. Up to four program submissions can repair concrete failures within the 52-second allowance. Once rules pass, asset agents draw new devices in parallel, with two attempts per drawing. Existing recipes may be reused. The generation record shows actual progress, feedback, retries and procedural fallback.

New AI rooms include English text alongside their Chinese text. Older saved AI rooms can request an English translation through the configured model when English is selected. The result is saved with the room. A failed translation exposes a retry action.

Canvas draws idle and active device recipes from the same state used by the game engine. Validated recipes can be reused in later rooms. This browser keeps the latest 12 recipes from the current run.

### Inspect a room and diagnose repetition

**Why go back to the near shore?** One crossing might let you raise the canal, calibrate, verify and open the gate in order. In the next you may need to return to the near shore to reverse a switch before crossing again. Open **Generation record → View agent collaboration** to see when the built-in generator considered another route. [See an offline comparison](docs/images/ui-v022-variety-en.png)

In v0.22, automatic selection after keeping water or charge compares the verified solution with the previous room. The built-in generator keeps the first valid room if both solutions visit stations in the same order, or if the rooms share a title and use resets and returns the same way. It can then try up to two alternatives within the original 128 attempts. A replacement must change whether you reset or revisit a station after using a different one in the same life. Pressing a button twice in place does not count. If neither option works, play continues with the first room. The AI designer also receives the previous route's characteristics. Comparing alternatives makes no extra model calls.

**What do two units of water do?** In [Mist-harbor far shore](docs/images/ui-v023-impact-en.png), the lift checks for two units of water and spends one unit of power. Connecting the canal unlocks the shore balancer. You can trade before crossing or calibrate on the far side and come back to trade. An empty battery can also be a useful fact.

Starting with v0.23, when you keep water or charge and let the game choose the challenge, the server and client both replace that amount with its default and search again, including legal one-fact resets. A win or an inconclusive search disqualifies the draft. The design agent can use a record of the bypass to revise the puzzle. Some exchanges must wait for activation and generation can take more attempts. Existing rooms in saves, manually requested challenges and device facts keep their previous rules.

Run `npm run verify:variety` to keep water for 20 rooms after the lighthouse. Add `-- --all` for 12 runs or `-- --holdout` for another six. The two groups cover 360 rooms with water, charge and mixed choices. In v0.22 every original solution failed without the memory, yet 193 rooms still had another winning route. With the same seeds and choice policies in v0.23, all 360 rooms were solvable with the memory and none without it. Across 342 adjacent pairs, matching station visits fell from 13 in v0.21 to zero in both v0.22 and v0.23. These offline samples cannot guarantee unique future rooms or measure online model success rates.

Expand **Room generation record → Puzzle design and evidence · Spoilers** to read the actual challenge brief, measured interaction count, consequential choice states and an example branch comparison. These are engine measurements, not a guarantee that a human will enjoy the room. The normal view keeps this analysis collapsed.

**Export room diagnostics** downloads the current room, state, carried fact, verified evidence and compact history. It excludes typed player phrases, settings and credentials; review generated content before sharing. CLI servers also keep submitted programs, rejection reasons, source and final rooms in ignored `work/generation-runs/runs.ndjson` (four rotating files, about 4 MB each). A run ID connects the page to the log. Disconnected browser-only fallback is available in the export, not the server's disk log. A log write failure does not prevent play.

## Autosave and continuing a game

The sentence you remember controls which state survives a world reset. Browser autosave separately stores the complete run. After movement, device interactions, confirmed resets, and entry to a new room, the game writes progress to this browser's `localStorage`.

Saved data includes the room, player position, turn count, water and battery values, device states, confirmed memories, verification records, and generated asset recipes. After normally closing the page, quitting the browser, or restarting the computer, start the server again and reopen the same URL with the same browser profile. Play resumes from the last successfully saved state, without regenerating the current room or its artwork.

Keep these save rules in mind:

- Each browser profile stores one run per origin. The scheme, hostname or IP, and port identify an origin. `localhost`, `127.0.0.1`, and the computer's LAN IP have separate saves, as do HTTP versus HTTPS and different ports.
- Phones and computers save independently. A different device, browser, or browser profile cannot directly read the original save. Account-based cloud sync and a general save-import interface are not implemented. Recovery warnings offer raw-file exports.
- Keep the computer's IP and port stable for phone trials. Visiting a new IP assigned by the router opens a separate save location.
- Clearing website data deletes the save. Private-browsing sessions generally do not retain it after closing. Blocked storage, insufficient space, or browser cleanup may also prevent progress from persisting.
- Closing during next-room generation does not resume that task on reopening. The last saved game state is restored and generation needs to be requested again. Unconfirmed input and dialogs are not committed progress.
- “Restart room” restores the current room's entry state. Confirming “New game” replaces the current run with a fresh greenhouse game.

### Upgrading a 0.6 save and recovering backups

The main key stays `one-sentence-world/run/1`; new saves contain `formatVersion: 2`. Loading legacy data does not erase it. Only the structurally known original greenhouse gains the new seedling identity; a saved model room is never guessed to contain that seedling merely because it has a field named `bloom`.

Before the first migrated save is written, the exact original text is copied to `one-sentence-world/backup/0.6`. Later saves retain that backup. A different existing backup, a storage/quota error, or a detected main-save change from another tab blocks the write and shows a warning. This is an optimistic check, not an atomic transaction across browser processes: keep one active game tab per origin. Truly simultaneous writes can still overwrite newer progress. Malformed data starts a temporary in-memory game while retaining its text. A newer unsupported save version is never overwritten.

If saving is blocked, keep the page open and use **Export run** and **Export old backup** in the warning. Keep both files before making changes. On desktop Chromium browsers, DevTools → Application → Local storage → the original game origin shows the two keys. After exporting both, an experienced user can restore a chosen file's complete JSON text into the main key and reload. Restoring old data uses the same migration protection; if a different backup conflicts, preserve it externally before removing only that conflicting backup entry. Do not clear all website data as a recovery step. Exported saves contain game state and generated content, so review them before sharing.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `node` or `npm` is not found | Install Node.js 22 or later, reopen the terminal, and run `node --version`. Windows PowerShell can use `npm.cmd` |
| `package.json`, `server.mjs`, or `.env` cannot be found | Make sure the terminal is in the extracted project folder. Create `.env` before using `--env-file=.env` |
| Startup fails with `EADDRINUSE` | Stop the old game process using the port, or change `PORT` in `.env` and visit the new port |
| The computer can connect but the phone cannot | Confirm that `HOST=0.0.0.0` was loaded with `--env-file` and the server restarted. Check the computer's IP, shared LAN, firewall, and guest-network isolation. If a VPN or proxy is in use, check whether it blocks local subnet traffic |
| Settings changed but the game still uses built-in generation | Uncomment the model entries and restart with `npm start`. Existing process environment variables take precedence over `.env`; old running servers keep their previous configuration |
| The model indicator is ready but generation falls back | Inspect or export the room record for connection, format, rule, gameplay or drawing failures. `npm run verify:puzzles -- --model` checks the new path and consumes model usage |
| A restart appears to lose progress | Check the browser profile, scheme, hostname or IP, port, and whether website data was cleared. Return to the original browser and URL |
| The browser reports that progress cannot be saved | Check private-browsing mode, website-storage permissions, and available storage space |

## Verify and deploy

`verify:playtest` exercises the new player flow in its own disposable browser: undo across reload, current-state hints, exact rules, live clocks, chosen challenges, visible generation cancellation, and bilingual responsive layouts. It uses offline generation and spends no model usage.

Free-program requests optionally add `director:{version:1,mode:"auto"|"exchange"|"routing"|"timed",inspiration?:string}` to protocol 2 with `qualityVersion:1`. Inspiration is limited to 160 characters. Responses retain only the public version/mode contract; browser validation enforces the original requested mode. Extra field definitions may include an optional bilingual semantic `label` in the program, compiled into localized room text.

~~~sh
npm run demo
npm run verify
npm run verify:browser
npm run verify:playtest
npm run verify:audio
npm run verify:model
npm run verify:puzzles
npm run verify:puzzles -- --model
~~~

Run these commands from the project folder. In Windows PowerShell, use `npm.cmd` if needed. The demo and unit tests need no model credentials. `verify:browser` uses its own headless Chromium process, temporary profile and ephemeral local server; it never attaches to your normal browser. Set `BROWSER_PATH` to an installed Chromium executable if automatic detection fails. It checks the tutorial, three choices, successive device facts, cancel/fallback/reload, and Chinese/English layouts at 1440/390/320px. This is not physical-device testing.

`verify:model` reads the project's `.env` (or `OSW_MODEL_ENV_FILE`) and consumes model usage: exactly six room requests per round, seeds `[781045, 24681357]` × water/power/flower, at most two concurrently. It independently replays solutions with and without the fact and checks English, identity, rules, next facts and applicable new art. It requires at least one fully accepted **model** result for each type; offline successes do not count. Reports and screenshots go to ignored `work/`. A six-case smoke result is bounded evidence, not a statistical reliability estimate.

`verify:puzzles` runs a continuous 20-room chain through the HTTP service and real engine, requiring distinct recent mechanics, at least four observed profiles and eight strategies in offline mode. `--model` loads the same optional model configuration and records every model result, rejection and procedural fallback separately. Add `--require-model` to fail unless all 20 rooms actually came from the model. Online checks consume model usage. Reports and room artifacts are ignored under `work/puzzles-offline/` or `work/puzzles-model/`. `verify:model` checks the legacy API, not the new browser path. Continuous samples do not prove infinite uniqueness or subjective fun.

The browser uses protocol 2 with `qualityVersion:1`; health responses expose this capability. Existing clients without the quality flag keep the older planner; clients omitting `protocolVersion`, or sending `1`, retain water/power APIs. Protocol 2 uses complete version-2 fact tokens; `/api/memory` validates a supplied room/current-state snapshot. This is single-player state validation, not server-authoritative anti-cheat.

Use Node.js 22 or later for hosting. Set `PORT`, `HOST`, and model settings through server environment variables; hosted services commonly use `HOST=0.0.0.0`. Start with `npm start`, or `node --env-file=.env server.mjs` when managing settings in `.env`. No frontend build step is required: the same service serves the page and API. Health checks use `/api/health`. Configure an accessible HTTPS URL through your hosting platform for access across networks. The current version has no built-in account authentication or per-user model usage limits; provide those through the deployment environment before exposing a public model-backed service.

[Game design](docs/DESIGN.md) · [Editable pen.dev design](design/one-sentence-world.pen) · [Copyright and sources](NOTICE.md)

## License and copyright

Copyright (c) 2026 Dong.

From version 0.5.0, original project materials are provided under PolyForm Noncommercial 1.0.0. It permits the noncommercial uses, modifications, and distribution described in its terms, including its specified organizational uses. Commercial purposes outside those permissions require Dong's separate written authorization. This includes selling the game, operating it as a commercial hosted service, or incorporating it into a commercial product. Retain the required copyright notice and license when sharing copies. [License](LICENSE)

This is a source-available project with noncommercial terms. The Open Source Definition requires permission for commercial fields of use. [Open Source Definition](https://opensource.org/osd)

Dong retains copyright in the original protectable project materials owned by Dong. The contribution policy requires a separate written copyright assignment before accepting outside code or design contributions. Rights in independently created additions or third-party materials follow their applicable ownership and agreements. [Contribution policy](CONTRIBUTING.md)

Earlier copies already distributed under MIT retain their original permissions. Current licensing terms apply to version 0.5.0 and later distributions. For commercial licensing, contact Dong through the repository owner.

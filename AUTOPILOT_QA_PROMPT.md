# Autonomous Autopilot QA, Balancing, & Game Polish Loop (v3 — Rubric-Gated >= 8/10)

Run the game (`npm run dev`), drive it through full playthroughs using the in-game Autopilot (`threejs/src/systems/AutoplayController.ts` and `threejs/src/autobattler/`), capture screenshots continuously with Playwright, and iteratively diagnose, fix, and re-verify every gameplay, collision, combat, progression, UI, and environmental issue you find.

Use subagents (`explore`, `general`, and `blender` for 3D/GLB asset work) in parallel to audit subsystems, inspect assets, implement fixes, and run **independent rubric evaluations** until every category scores **>= 8/10**.

---

## 1. Collision, Line-of-Sight (LOS), & Collider Lifecycle Guardrails
Audit `threejs/src/physics/PhysicsWorld.ts`, `threejs/src/systems/NavigationCollisionSystem.ts`, and `threejs/src/main.ts`:
- **Single Source of Truth After `physics.clearStatic()`:** Never add static colliders inside one-off room builders before `physics.clearStatic()` runs. Register all room prop colliders in `NavigationCollisionSystem.ts` (`ROOM_PROP_COLLIDERS`) and mount them inside `addGenericColliders()` / `refreshRoomColliders()` for **both** standard rooms (`isExpanded === true`) and custom compound rooms (`BQ1`, `AG1`, `MH1`, `SAN1`).
- **Corridor & Spawn Clearance Invariants:** Every prop collider in `ROOM_PROP_COLLIDERS` must:
  - Stay clear of cardinal door lanes (`|x| - hx >= 1.85` when N/S doors exist; `|z| - hz >= 1.85` when E/W doors exist).
  - Keep `edgeDist >= 2.6m` from every exit door in `FORTRESS_EXITS`.
  - Never overlap enemy or NPC spawn coordinates (e.g., `MZ1` hedge stalker ambush points).
- **Discovery vs. Interaction LOS Separation (No Oscillation):**
  - **Pathfinding Discovery** (e.g., `findUnopenedChest` or selecting a room task): Use A* reachability (`ensureReachable`) or proximity (`<= 3.2m`) without requiring room-wide straight-line sight, so walking around an obstacle never causes the bot's goal to flicker on and off.
  - **Execution & Combat Gating** (picking up items, opening chests, talking to NPCs, solving puzzles, melee strikes, ranged casts): Enforce strict Line-of-Sight (`canInteractLineOfSight` / `hasCombatLineOfSight`), filtering out compact furniture colliders (`Math.max(o.hx, o.hz) <= 1.35`) at the endpoints so targets standing next to a bench or chest are not self-occluded, while keeping walls and hedges (`> 1.35m`) strictly solid.
- **Projectile & Enemy Movement Physics:**
  - Check `physics.isInsideStatic(x, y, z, 0.12)` every tick on player projectiles (Glass Darts) and enemy projectiles (Wraith Mirror Bolts) so they impact on walls and obstacles.
  - Constrain enemy chase movement against `physics.isInsideStatic` with X/Z axis sliding so enemies cannot walk through walls, hedges, or props.

## 2. Autopilot Navigation, Doorway Disambiguation, & Non-Linear Routing
Audit `threejs/src/systems/AutoplayController.ts`, `threejs/src/autobattler/Pathfinder.ts`, and `threejs/src/main.ts`:
- **Adjacent Doorway Disambiguation (`autoExitTarget`):** In rooms with closely spaced doors (such as `GH1`, where `MZ1` at `x = 1.6, z = -17` sits `1.6m` from `GH2` at `x = 0, z = -17`), bind `autoExitTarget = to` inside `autoplayHost.doorAt()` and ignore non-matching door triggers in `checkExits()` while autopilot is running.
- **Wall-Flush Nav Bounds:** Set room A* bounds to `[-hw + 0.15, hw - 0.15]` (not `+ 0.5`) so a player capsule pushed or rolled near a perimeter wall (`z = -17.65`) never falls outside the A* grid bounds.
- **Zero-Touch Boot & Modal Recovery:** If `autoplay.start()` is called while the `Choose Your Origin` overlay or any puzzle/lore modal is open, automatically select an origin (`autoEnsureOriginSelected`) or solve/dismiss the modal so hands-free runs never stall on frame 1.
- **Non-Linear Exploration & Opportunistic Looting:** Explore optional side wings (`OW9`, `MZ1`, `WR1`, `JC1`, `RC9`, `U1–U4`, `TR1–TR4`, `AT1–AT3`, `AL1–AT3`, `PB1–PB4`, `RG1–RG4`, `VR1–VR3`, `RS1–RS6`), loot nearby treasure chests, and auto-equip newly unlocked weapons, cloaks, and relics.

## 3. Tactical Autopilot Combat & 3-Tier Spacing Contract
Upgrade and verify `AutoplayController.combat()` and `CombatEncounterEngine.ts`:
- **3-Tier Combat Distance Contract (No First-Person Camera Clipping):**
  1. **Enemy Chase Stop Buffer:** Enemies halt forward movement at `targetDist >= 1.32m` so they never walk inside the player's first-person camera frustum.
  2. **Autopilot Dueling Standoff:** Autopilot navigates to `1.42m–1.65m` and smoothly tracks the enemy with `faceTarget(x, z, dt)` (`fpYaw` and `fpPitch`), keeping the enemy framed head-to-toe.
  3. **Melee Hitbox Reach:** Player melee attacks (`resolveMeleeHits`) register up to `2.05m` with unobstructed `hasCombatLineOfSight`.
- **Active Defensive Reactions:**
  - **Harmonic Parry (`[X]`):** Watch `guard.windupTimer` (`0 < windupTimer <= 0.44`) on `amber_parriable` telegraphs and trigger `host.parry()`.
  - **Center-Biased Dodge Roll (`[C]`):** On `red_unblockable` telegraphs, trigger `host.dodge()` rolling toward room center (`-playerState.x, -playerState.z`) so the `3.4m` dodge roll never wedges into a perimeter corner.
- **Guard Shatter & Skill/Tonic Weaving:**
  - Immediately shatter raised enemy guard stances (`guard.isGuarding`) using the Echo Bell (`[F]` / `host.breakGuard()`).
  - Drink Veil Tonics (`[H]`) when HP drops below 55%, weave heavy attacks on staggered/elite/boss targets, and chain 3-hit combos (`0.26s` cadence).

## 4. Combat Pacing, Zone-Depth Scaling, & ARPG Game Feel
Benchmark combat in `CombatEncounterEngine.ts`, `EnemyFactory.ts`, and `ProgressionSystem.ts`:
- **Zone-Depth Enemy Scaling:** Pass `zoneDepth = Math.floor(CAMPAIGN_ORDER.indexOf(sceneId) / 4)` into `getEnemyCombatProfile(combatKind, zoneDepth)` for both enemy spawning and combat resolution so enemy HP, poise, and rewards scale smoothly from the Outer Wards to the Sanctum.
- **Engaging Time-to-Kill (TTK):**
  - Standard sentinels/stalkers/archers: ~5–8 hits with 1–2 parries or guard breaks.
  - Elites & Captains (`executioner`, `captain`, `wraith`): ~12–18 hits requiring active guard-shattering (Echo Bell / 3rd-hit heavy finisher) and telegraph reactions.
  - Multi-Phase Bosses (`tree_guardian`, `vaelor`): Distinct phase transitions, mirror clones, and counter-play windows.

## 5. Progression, Auto-Leveling, & Shadowhand Honours (Achievements)
Audit `ProgressionSystem.ts`, `QuestPuzzleRuntime.ts`, and `main.ts`:
- **Automatic Attribute & Talent Investment:** Whenever Kaelen levels up during autopilot (`spendProgression()`), automatically allocate Attribute Points (`STR`, `VIT`, `AGI`, `INT`, `LCK`, `CHA`) and unlock Shadowhand Talents (`Riposte Edge`, `Armor Breaker`, `Resonant Bell`, `Crimson Finisher`, `Deep Lens`, `Throat Cutter`, `Phantom Evasion`, `Silent Stride`, `Gilded Hand`) so `+Points` badges never sit unspent.
- **19+ Achievement System (`ACHIEVEMENT_META` & `QuestPuzzleRuntime.achievements`):**
  - Track runtime counters for kills, non-lethal resolutions, puzzles solved, memory shards, quests completed, Harmonic Parries, guard breaks, dodge evades, chests plundered, zones charted, levels reached, and bosses defeated.
  - Fire a golden HUD toast banner (`🏆 Achievement Unlocked: ... (+XP)`) on unlock and render the full **Shadowhand Honours** progress list inside the Journeyman's Folio (`[C]`).

## 6. Environmental, Material, & UI Visual QA (Screenshot-Driven)
Inspect first-person and isometric screenshots across every wing (`S00`, `OW1`, `OW9`, `GH1`, `MZ1`, `GH2`, `GH3`, `HM1`, `WR1`, `U1–U4`, `BQ1`, `AG1`, `MH1`, `SAN1`):
- **Idempotent Material Flash & Deep Material Cloning:**
  - Clone `node.material` on every mesh when cloning enemy GLBs (`SkeletonUtils.clone`) so enemies never share mutable material instances.
  - In `flashMesh()`, cache each material's true original emissive color and intensity once in `mat.userData.__origEmissive`, cancel any prior timer on `group.userData.__flashTimerId`, and cap flash `emissiveIntensity <= 0.14` (duration `<= 120ms`) so enemies never turn into permanently blown-out neon-yellow silhouettes.
- **Grounded Architecture & Props:** Verify all gate arches (e.g., `MZ1` `hedge_arch_gate.glb` at `z = -16.4`), braziers, plinths, and characters sit flush on the floor (`Y = 0`) with contact shadows. Delegate any `.blend` / `.glb` mesh or UV repairs to the `blender` subagent.
- **HUD Synchronization & Zero Overlap:**
  - Keep `#hud-autobattler` synced at 5Hz during `AutoplayController` runs (`ONLINE · 4x/6x`, `Scene · visited/55`, live task/route label).
  - Keep `#controls-hint` compact (single row) unless `[?]` is toggled so it never overlaps `#interaction-prompt` (`[E] ...`) or the chronicle dialogue box.

---

## 7. Independent Evaluation Rubric & `>= 8/10` Quality Gate

After each autopilot playtest and screenshot batch, run an **Independent Evaluation Pass** (ideally via a dedicated `general` critic subagent given the fresh screenshots and telemetry JSON, without bias toward the code just written). Score each of the 6 dimensions below from **1 to 10** using the rubric criteria.

**Hard Quality Gate:** The loop **cannot terminate** until **every single dimension scores `>= 8/10`** AND the overall average is **`>= 8.5/10`**. For any dimension scoring `< 8/10`, the evaluator must output a structured **Improvement Prescription** (`Root Cause → Exact File/Line → Concrete Fix → Verification Test`) and execute it in the next iteration.

### Scoring Rubric (1–10 Scale per Dimension)

| Dimension | 1–4 (Failing / Broken) | 5–7 (Functional but Flawed — Needs Fix) | 8–9 (Production ARPG Quality — Target Gate) | 10 (Genre-Benchmark Excellence) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Collision & LOS Integrity** | Player/enemies walk or attack through walls; missing prop colliders; `physics.clearStatic()` wipes room obstacles. | Walls block movement, but pickups/chests/melee work through thin walls or self-occlude on adjacent furniture. | Zero through-wall pickups, talks, melee hits, or projectiles; all major props have solid colliders; zero self-occlusion on furniture. | Pixel-accurate collider bounds across all 55 rooms with smooth tangential corner sliding for both player and enemies. |
| **2. Autopilot Navigation & Flow** | Bot gets stuck on corners/doors (`bugsFound.length > 0`), stalls on modals, or gets yanked into wrong adjacent doors. | Bot completes main path but oscillates near obstacles, skips side wings, or requires manual origin click to start. | Zero `stuckTicks` spikes, `bugsFound === 0`, zero-touch origin/modal handling, clean doorway disambiguation, and opportunistic chest looting. | Seamless traversal of all 55 rooms including optional wings, secret doors, and traversal brands with human-like smooth steering. |
| **3. Tactical Combat AI** | Bot face-tanks damage and spams light attacks on a fixed timer; camera clips inside enemy torso (`dist < 1.1m`). | Bot attacks and kills enemies, but rarely parries/dodges telegraphs or bounces light hits off raised shields. | Bot maintains `1.4m–1.65m` dueling spacing, frames target in FP view, parries amber telegraphs, dodges red cleaves, and shatters guard stances with Echo Bell. | Flawless duelist AI: weaves 3-hit heavy finishers, perfect parries, dodges, Echo Bell shatters, and health tonics with near-zero avoidable damage taken. |
| **4. Combat Pacing & Balance (TTK)** | Enemies die in 1–2 trivial hits or take 30+ sponge hits; no depth scaling across zones. | Early combat feels okay, but late-game rooms feel identical to room 1 or poise/stagger never triggers. | Standard enemies take 5–8 hits (4–8s), elites/captains take 12–18 hits with guard/poise breaks, and stats scale smoothly with `zoneDepth`. | Every archetype (`sentinel`, `archer`, `stalker`, `wraith`, `executioner`, `captain`, `tree_guardian`, `vaelor`) forces distinct tactical counter-play. |
| **5. Progression, Non-Linearity & Achievements** | Player stays Lv. 1 or leaves `+Points` unspent; no visible achievements; strictly linear corridor progression. | Player levels up, but points sit unallocated, chest gear stays unequipped, or achievements only exist in hidden state. | Auto-allocates Attributes & Shadowhand Talents on level-up, auto-equips chest gear, pops golden HUD Achievement toasts, and lists 19 Honours in Folio. | Rich interconnected metroidvania progression where relics, talents, gear synergies, and achievement milestones visibly transform combat power. |
| **6. Visual, Environmental & UI Polish** | Blown-out neon-yellow enemy flashes, floating meshes (`MZ1` arch), overlapping HUD bars, or `OFFLINE` autoplay label. | Lighting and rooms look decent, but minor UI overlaps, shared material bleed, or ungrounded props appear in screenshots. | Crisp Edward Hopper lighting, grounded props with contact shadows, subtle `<= 0.14` hit flashes, synced `ONLINE` HUD card, and zero UI overlaps in FP & Iso views. | Art-directed visual cohesion across all 6 biomes with readable combat silhouettes, atmospheric particles, and clean Victorian typography at every resolution. |

### Mandatory Evaluator Output Template (Per Iteration)
At the end of every playtest iteration, produce this scorecard before deciding whether to finish or iterate:

```markdown
### Independent Evaluation Scorecard — Iteration #N
1. **Collision & LOS Integrity:** X/10 — [Evidence from telemetry & screenshots]
   - *Prescription to reach >= 8/10 (if < 8):* [Root cause -> File/Line -> Specific fix]
2. **Autopilot Navigation & Flow:** X/10 — [Visited count, stuckTicks, doorway transitions]
   - *Prescription to reach >= 8/10 (if < 8):* [...]
3. **Tactical Combat AI:** X/10 — [Parries landed, guard breaks, dodges, camera spacing in screenshots]
   - *Prescription to reach >= 8/10 (if < 8):* [...]
4. **Combat Pacing & Balance (TTK):** X/10 — [Hits-to-kill per archetype, zoneDepth scaling]
   - *Prescription to reach >= 8/10 (if < 8):* [...]
5. **Progression, Non-Linearity & Achievements:** X/10 — [Level reached, unspent points, gear equipped, achievements unlocked]
   - *Prescription to reach >= 8/10 (if < 8):* [...]
6. **Visual, Environmental & UI Polish:** X/10 — [Direct critique of captured PNG screenshots]
   - *Prescription to reach >= 8/10 (if < 8):* [...]

**Overall Score:** X.X/10 | **Gate Status:** [PASS (All >= 8/10) | ITERATE (Fixing sub-8 dimensions)]
```

---

## 8. Execution & Verification Loop
1. **Watcher Isolation:** Ensure `threejs/vite.config.ts` ignores `**/playwright-report/**` and `**/test-results/**` so capturing screenshots or running traces never triggers a mid-run page reload.
2. **Playtest & Capture:** Run Playwright against the live dev server (`/?autoplay=1&speed=6&mode=full_campaign`), capturing screenshots and `window.__veilkeep` telemetry every few seconds and inspecting modal views (Character Folio, Map, Journal).
3. **Independent Rubric Evaluation:** Score all 6 dimensions against Section 7. For any dimension `< 8/10`, generate the **Improvement Prescription** and spawn subagents in parallel to implement the fixes.
4. **Regression Gate:** Run `npm test` (all 22 Vitest suites) and `npm run build` after every batch of fixes to guarantee zero regressions.

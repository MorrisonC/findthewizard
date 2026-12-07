# Autonomous Autopilot QA, Balancing, & Game Polish Loop

Run the game (`npm run dev`), drive it through full playthroughs using the in-game Autopilot (`threejs/src/systems/AutoplayController.ts` and `threejs/src/autobattler/`), capture screenshots continuously with Playwright, and iteratively diagnose, fix, and re-verify every gameplay, collision, combat, progression, and environmental issue you find.

Use subagents (`explore`, `general`, and `blender` for 3D/GLB asset work) in parallel to audit subsystems, inspect assets, and implement fixes while keeping the playtest loop moving.

---

## 1. Collision, Line-of-Sight (LOS), & Physical Boundaries
Audit `threejs/src/physics/PhysicsWorld.ts`, `threejs/src/systems/NavigationCollisionSystem.ts`, and `threejs/src/systems/RoomSceneBuilder.ts`:
- **Solid Prop & Environment Colliders:** Ensure all impassable props (braziers, pillars, desks, boilers, walls, closed gates, debris) have accurate physics colliders so the player and enemies cannot walk through or clip into them.
- **No Through-Wall Interactions:** Enforce strict Line-of-Sight (raycast against wall/obstacle colliders) and distance checks before allowing:
  - Item/visual pickups (`ItemPickupFactory.ts`, `LootSystem.ts`)
  - NPC dialogue triggers (`NpcFactory.ts`)
  - Melee or ranged attacks from either the player or enemies (`CombatEncounterEngine.ts`)
  - Puzzle or door interactions (`PuzzleFactory.ts`, `DoorFactory.ts`)

## 2. Autopilot Navigation & Pathfinding
Audit `threejs/src/systems/AutoplayController.ts` and `threejs/src/autobattler/Pathfinder.ts`:
- **Zero Stuck States:** Detect and eliminate navigation deadlocks where autopilot gets caught on corners, doorways, furniture, or elevation changes. Add stuck-detection recovery, dynamic clearance padding, and nav-grid updates around props.
- **Non-Linear Exploration:** Upgrade autopilot decision-making so it does not follow a single rigid linear rail. Have it explore side rooms, optional zones, secret doors (using Truth Lens / Echo Bell), side quests, chests, and optional bosses before taking main zone exits.

## 3. Tactical Autopilot Combat (Parrying, Skills & Spacing)
Upgrade the combat AI inside `AutoplayController.ts` and `CombatEncounterEngine.ts`:
- **Active Parrying & Dodging:** Read enemy attack windup/telegraph states and execute timed Harmonic Parries and dodges rather than face-tanking damage.
- **Skill & Relic Rotation:** Intelligently weave light/heavy attack combos, weapon skills, consumables, and active relics (Truth Lens, Echo Bell, Chrono-Metronome) based on cooldowns, stamina/mana, and enemy type.
- **Target Priority & Positioning:** Prioritize dangerous/ranged enemies, maintain optimal weapon spacing, and avoid backing into corners or environmental hazards.

## 4. Combat Pacing, Scaling, & ARPG Game Feel
Benchmark combat in `CombatEncounterEngine.ts`, `EnemyFactory.ts`, and `ProgressionSystem.ts` against genre standards (e.g., *Hades*, *Death's Door*, *Diablo*):
- **Time-to-Kill (TTK) & Hit Counts:** Eliminate trivial 1–2 hit enemy kills and tedious damage sponges. Scale enemy HP, poise/stagger thresholds, and damage curves by zone tier and player level:
  - Standard enemies: ~5–8 meaningful hits (6–12 seconds of engagement, requiring at least 1–2 parries or dodges).
  - Elites / Mini-bosses: ~15–25 hits with distinct attack patterns and punish windows.
  - Bosses: Multi-phase encounters with clear mechanic shifts.
- **Combat Responsiveness:** Ensure clear enemy attack windup telegraphs, active hitframes, recovery punish windows, hit-flash/stagger feedback, and floating damage/parry indicators.

## 5. Progression, Leveling, Achievements, & Non-Linearity
Audit `ProgressionSystem.ts`, `QuestChainManager.ts`, and `WorldStateManager.ts`:
- **Meaningful Leveling Curve:** Verify XP rewards from combat, puzzles, and quests drive steady level-ups with noticeable stat growth, skill/perk unlocks, and equipment tier upgrades.
- **Achievement System:** Implement and verify a comprehensive in-game Achievement tracker with HUD toast notifications and a journal/menu view (covering combat masteries like parry streaks, exploration milestones, secret discoveries, side-quest completion, and boss challenges).
- **Non-Linear World Flow:** Ensure players (and autopilot) can branch across optional zones, backtrack with newly acquired relics to unlock previously inaccessible paths, and complete optional objectives in flexible order.

## 6. Environmental & Visual QA (Screenshot-Driven)
In every zone visited during autopilot (`s00`, `ow1`, `gh1`, `gh2`, `gh3`, `hm1`, `san1`, etc.):
- **Take First-Person & Isometric Screenshots:** Inspect every screenshot directly.
- **Fix Visual Defects:** Look for and fix floating or sunken props, z-fighting floor layers, blown-out emissive materials, pitch-black unlit corners, broken camera framing, obstructed viewmodels, and UI overlaps.
- **3D Asset Fixes:** Delegate any `.blend` / `.glb` mesh, UV, material, or scale repairs to the `blender` subagent.

## 7. Execution Loop (Iterate → Fix → Evaluate)
Execute this cycle continuously until a full autopilot campaign run completes cleanly:
1. **Launch & Observe:** Run the game in Playwright, enable Autopilot, and capture screenshots + telemetry logs (player position, HP, level, active combat state, TTK per enemy, stuck counters, console errors) every few seconds and at key events.
2. **Evaluate:** Review screenshots and telemetry against all criteria above.
3. **Fix & Delegate:** Spawn subagents in parallel to fix bugs, tune balance numbers, repair collisions, or update 3D assets.
4. **Verify:** Reload/re-test the exact scenario and run `npm test` / `npm run build` to ensure zero regressions.

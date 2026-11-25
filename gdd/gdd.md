# VEILKEEP: The Illusionist's Fortress â€” Master GDD v3.0
**Full-Scene Room Architecture, Dual-Perspective Camera (First-Person + Isometric), Skyrim-Inspired RPG Scaling, 3-Phase Boss Battles & Multi-Step Environmental Puzzles**

## 1. Executive Summary & v3.0 Overhaul Scope

**Veilkeep: The Illusionist's Fortress** (`findthewizard`) follows **Kaelen Voss, the Shadowhand**, infiltrating the sky-fortress of **Archillusionist Vaelor** to seize the *Heart of Mirrors*. Version 3.0 upgrades the whitebox single-prop rooms and 1â€“2 hit encounters into a richly dressed Victorian Gothic / Arcane Fantasy action-RPG featuring:

1. **Dual-Perspective Camera & Movement Architecture**:
   - Seamless real-time toggle (`Z` key or middle mouse) between **First-Person Perspective Mode** (`75Â° FOV`, eye height `1.62m` grounded to the floor with subtle stride head-bob, click-to-lock pointer mouse-look, a centered crosshair reticle, full player-mesh culling to prevent internal geometry clipping, camera-relative WASD + strafe movement) and **Classic Dimetric Isometric Mode** (`35.264Â°` pitch, `45Â°` yaw orthographic projection with world-axis movement and full character rig visibility). First-person is the default view.
2. **Strict Grounding & Elevation Alignment (`Y = 0.0` Floor Anchor)**:
   - Every static prop, interactive puzzle mechanism, NPC, item pickup pedestal, and rigged mob enforces a root-at-feet / base-at-zero convention (`localMinY = 0.0`).
   - Only explicitly designated aerial or arcane-suspended entities (`floating: true`, such as **Scholar Specters**, **Floating Grimoires**, **Wraiths**, and **Harpies**) hover above the ground using deterministic sinusoidal levitation offsets.
3. **Full Multi-Prop Scene Dressing Across All Fortress Rooms**:
   - Every room is transformed from a sparse box with one item and one mob into a dense, atmospheric architectural diorama and navigable 3D space with 25â€“80 modular props, perimeter architectural framing, secondary lighting, and interactive environmental storytelling.
4. **Skyrim-Inspired RPG Leveling, Skill Trees & Difficulty Sliding**:
   - Replaces flat 1â€“2 hit kills with a 6-tier **Difficulty Slider** (*Novice, Apprentice, Adept, Expert, Master, Legendary*), hyperbolic **Armor Rating mitigation** ($\text{Mitigation} = \min(0.80, \text{ArmorRating} \times 0.0012 + \text{WardBonus})$), **Zone Level Scaling** with floor/ceiling clamping, and **Usage-Based Skill Progression** (*Blade & Parry*, *Shadowcraft & Evasion*, *Arcane Lore & Wards*).
   - Tactical stamina management governs Light Strikes, Armor-Piercing Heavy Strikes, Timed Parries, and Invulnerability-Frame (`i-frame`) Dodge Rolls.
5. **Rigged, Animated 3-Phase Boss Encounters**:
   - All five major fortress bosses (**Barbican Captain**, **Major Captain of the Colosseum**, **The Sunken Wyrm**, **Grand Inquisitor Vael**, and **Archillusionist Vaelor**) operate on a 3-Phase State Machine (`100%â€“66%`, `66%â€“33%`, `33%â€“0%` HP) with distinct skeletal animations, ground telegraph decals, stamina-punishing combos, arena hazards, and non-lethal Thief Tradecraft sabotage resolutions.
6. **Complex Multi-Step Spatial & Mechanical Puzzles**:
   - Eliminates single-click or "talk-to-NPC-to-solve" shortcuts. NPCs provide lore ciphers and observational hints, while puzzles require multi-stage physical manipulation in 3D space (navigating the 9x9 **Hedge Maze** to trigger 3 pressure plates and install the Clockwork Gear; cross-referencing 4 **Arcane Tomes** in the Grand Library and rotating mirror reflectors; balancing **Hydraulic Sluice Valves** in the Flooded Crypts).

---

## 2. Full-Scene Room Architecture & Prop Manifests

Every zone in `zones.json` and `RoomSceneBuilder.ts` is populated with a full architectural kit, perimeter dressing, lighting fixtures, interactive puzzle machinery, grounded patrols, and environmental storytelling.

| Zone / Scene ID | Room Name | Grid Size | Architectural Kit & Full-Scene Prop Manifest | Grounded Mobs & Bosses (`floating` flag) | Multi-Step Puzzle & Key Items |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `OW1` (`outer`) | **Outer Wards & Sunken Courtyard** | `20m Ã— 20m` | Crumbled gothic curtain walls, 6 weathered gargoyle plinths, 4 wrought-iron gatehouse braziers (flickering point lights), sunken cobblestone drainage basin, overturned supply wagon, 8 moss-draped stone columns, wooden scaffolding, weapon barrels, iron portcullis arch. | 2Ã— **Risen Watchmen** (`floating: false`), 1Ã— **Aether Cultist Initiate** (`floating: false`) | **P1 / P9 Counterweight Winch**: Requires locating `ITEM_IRON_NAIL` in the overturned wagon, jamming the ratcheted gear housing, and hauling the 2-stage chain hoist to unseal the North Barbican Gate. |
| `GH1â€“GH3` (`gate`) | **Gatehouse & Barbican Keep** | `18m Ã— 18m` | Murder-hole ceiling grating, 6 heavy oak weapon racks (halberds, crossbows, kite shields), 4 stone arrow-slit alcoves, suspended iron counterweight cage on overhead chains, war-map tactical table with miniature fortress markers, 6 wall sconces, oil cauldron embrasures. | 2Ã— **Barbican Halberdiers** (`floating: false`), **Boss: Barbican Captain** (`floating: false`) | **P2 Portcullis Pinion & Cage Sabotage**: Align 3 gatehouse lever ratchets (`W-E-N` sequence) to unlock the portcullis or release the overhead counterweight cage during the Captain boss fight. |
| `C01` (`barracks` / `courtyard`) | **Colosseum Courtyard & Sundial Plaza** | `24m Ã— 24m` | Sunken gladiatorial sand pit ringed by 12 tiered stone spectator arches, central bronze **Meridian Sundial** with rotatable gnomon, 4 directional heliostat mirror pedestals, 6 chained lion cages, banner standards of the Radiant Aegis, 8 perimeter torch pillars. | 2Ã— **Corrupted Knights** (`floating: false`), **Boss: Major Captain of the Colosseum** (`floating: false`) | **P26 Meridian Sundial & Heliostat Array**: Install `ITEM_SUNDIAL_GNOMON`, rotate the 4 perimeter heliostat mirrors to bounce the moonbeam across the plaza onto the 3 lunar sigils (`Azimuth 45Â° â†’ 135Â° â†’ 225Â°`). |
| `L1` (`library`) | **Grand Arcane Library & Archival Sanctum** | `22m Ã— 22m` | 16 towering two-story mahogany **Bookshelves** packed with 400+ procedural leather-bound tomes, upper-tier wrought-iron mezzanine gallery with rolling brass ladders, 4 green-glass scholar **Study Desks** with inkwells and quills, central **Brass Chronomantic Astrolabe**, 4 elemental **Archival Lecterns** (*Ignis, Aqua, Terra, Aer*), 6 floating candelabrum chandeliers, scattered scroll racks, reading globes, and velvet armchairs. | 2Ã— **Scholar Specters** (`floating: true`, `hoverHeight: 0.45m`), 1Ã— **Animated Ink Automaton** (`floating: false`) | **P12 Four-Tome Elemental Cipher & Mirror Lock**: Read the cipher clue from Archivist Orin, locate and inspect the 4 elemental grimoires hidden across the shelves to learn the verse order (`Ignis â†’ Aer â†’ Aqua â†’ Terra`), then activate the 4 Archival Lecterns in sequence while holding `ITEM_SCHOLAR_CIPHER`. |
| `HM1` (`hedge_maze`) | **Labyrinthine Hedge Maze** | `26m Ã— 26m` | Full navigable **9Ã—9 Grid Yew Hedge Labyrinth** (`3.2m` tall dense topiary walls with collision bounds), 3 retractable **Iron Thorn Gates** (`Gate Alpha, Beta, Gamma`), 3 sunken stone **Moon-Rune Pressure Plates** hidden in dead-end alcoves, 4 weeping marble dryad statues, luminous blue nightshade flora clusters, central **Clockwork Gazebo** with exposed brass differential gears, mist emitters. | 2Ã— **Bramble Stalkers** (`floating: false`), **Mini-Boss: Labyrinth Minotaur Warden** (`floating: false`) | **P23 / P24 Navigable Labyrinth & Clockwork Differential**: Physically navigate the 3D hedge corridors (no dialogue bypass), step on the 3 Moon-Rune Pressure Plates in sequence (`SW Alcove â†’ NE Alcove â†’ NW Alcove`) to retract the Iron Thorn Gates, recover `ITEM_CLOCKWORK_GEAR`, and mesh the 3 gazebo gear ratios (`12T : 24T : 36T`). |
| `CR01` (`columbarium`) | **The Columbarium & Flooded Crypts** | `20m Ã— 20m` | 24 recessed catacomb burial niches with funerary urns, 6 carved templar stone **Sarcophagi**, sunken flooded canal basin (`water level Y = -0.4m`), 3 brass **Hydraulic Sluice Gate Wheels** (`Intake, Bypass, Drain`) with live pressure gauges, weeping angel effigies, bone reliquaries, green soul-fire braziers. | 2Ã— **Crypt Skeleton Archers** (`floating: false`), 1Ã— **Mourning Wraith** (`floating: true`, `hoverHeight: 0.5m`), **Boss: The Sunken Wyrm** (`floating: false`, amphibious) | **P14 / P30 Hydraulic Sluice Pressure Balancing**: Install `ITEM_UNDERCITY_VALVE_HANDLE` and adjust the 3 sluice valves (`Intake = 2, Bypass = 1, Drain = 3`) to equalize pressure at `40 PSI`, draining the crypt basin to expose the Wyrm's ventral weak point and unlock the sanctum crypt door. |
| `RT1` (`rooftop`) | **Fortress Rooftops & Aeolian Belfry** | `18m Ã— 18m` | Sloped slate battlements, 8winged gothic **Gargoyle Waterspouts**, central **Aeolian Belfry** with 4 tuned bronze resonance bells, spinning copper **Rooftop Anemometer**, lightning rod capacitors, rain-slicked stone walkways, wooden crane jib. | 2Ã— **Tempest Harpies** (`floating: true`, `hoverHeight: 0.85m`), 1Ã— **Clockwork Sentinel** (`floating: false`) | **P13 Aeolian Harmonic Bell Sequence**: Unlock the water basin with `ITEM_ROOFTOP_WATER_KEY` to fill the resonance troughs, then strike the 4 bronze bells in harmonic interval order (`Fourth â†’ Fifth â†’ Octave â†’ Root`) matching the wind vane direction. |
| `T01` (`chantry`) | **Inquisitor's Chantry & Astral Nave** | `22m Ã— 22m` | 10 vaulted gothic stained-glass lancet windows casting colored light pools, 12 carved oak pews, raised inquisitorial pulpit, 4 **Aether Conduit Pylons** with rotating crystal rings, hanging thurible censers, inquisitorial chains and reliquary cases. | 2Ã— **Radiant Aegis Paladins** (`floating: false`), **Boss: Grand Inquisitor Vael** (`floating: false`) | **P28 Chantry Light Refraction**: Rotate the 4 prism lecterns between the pews so stained-glass beams converge on the pulpit seal, disabling Vael's divine ward generator. |
| `T05` / `S1` (`sanctum`) | **Upper Spire & Vaelor's Shattered Sanctum** | `26m Ã— 26m` | Circular obsidian astral platform ringed by 8 towering **Shattered Mirror Monoliths**, central floating **Heart of Mirrors** containment astrolabe, 4 **Aether Conduit Generators**, non-Euclidean floating stair segments at perimeter, arcane bookshelves, alchemical distillation apparatus, star-chart floor inlay. | **Final Boss: Archillusionist Vaelor (The Wizard)** (`floating: false` Phases 1â€“2, controlled levitation during Phase 3 Shattered Veil) | **P29 Aether Conduit Resonance & Mirror Dispel**: Ring `ITEM_ECHO_BELL` at the 4 Aether Conduits when their harmonic phase aligns to shatter Vaelor's illusion tethers or seal the conduits for the non-lethal resolution. |

> **Implementation reality (2026-10-28 playtest pass):** the table above is the target dressing manifest. The shipping vertical slice currently renders the authored S00 courtyard GLB, and generic rooms with a modular stone floor, merged 5.2 m perimeter masonry (cornice, skirting, string course, corner and buttress piers), a gate arch plus floor-retracting portcullis at every exit, four stocked braziers with two practical lights, and the room-specific story props listed in `buildGenericScene`. The full 25â€“80-prop manifests and most multi-stage puzzle machines are design targets, not yet built for every zone.

---

## 3. First-Person & Classic Isometric Dual-Camera Specification

### 3.1 First-Person Perspective Mode (`fpMode = true`)
- **Projection & Framing**: `THREE.PerspectiveCamera(75, aspect, 0.1, 1000)`.
- **Grounded Eye Height & Head-Bob**:
  - Camera position is anchored at the player's grounded XZ coordinates with `eyeHeight = groundY + 1.62m`.
  - During movement, a damped sinusoidal stride oscillation applies `verticalBob = sin(walkPhase * 2) * 0.035m`.
  - Sneaking lowers the camera by `0.35m`.
- **Look Controls & Smooth Transition**:
  - Click the world to capture the pointer (`canvas.requestPointerLock()`); raw mouse-look uses `yaw += movementX * 0.0022` and `pitch = clamp(pitch - movementY * 0.0022, -78Â°, +78Â°)`.
  - Press `Esc` to release the pointer. Releasing pointer lock clears held movement keys so the player never keeps walking.
  - Switching from Isometric to First-Person initializes `yaw` from `player.rotation.y` and sets `pitch = -0.06 rad`, eliminating camera snapping.
- **Self-Mesh Culling & Reticle**:
  - The entire third-person player mesh is hidden in first person, preventing internal head/torso clipping. A `#fp-crosshair` reticle (gold dot + pale cross) is shown while first-person is active and hidden during menus, dialogue, pause, inventory, map, and lore overlays.
  - A dedicated first-person viewmodel rig is implemented (`fp_shadowhand.glb`): Kaelen's curved shadow dagger, gloved right hand and bracer, attached to the perspective camera, with procedural idle sway, movement bob, and light/heavy/parry/cast/dodge/hit-stagger poses driven by `mainChar.combat.state`. It is culled in third person and while menus/dialogue are open. Viewmodel materials render with depth testing disabled so the blade never clips through walls; the third-person sword-trail ribbon is suppressed in first person.
- **Camera-Relative Movement & Wall Sliding**:
  - `W / S` move along the camera's horizontal forward vector $(\sin(\text{yaw}), 0, \cos(\text{yaw}))$; `A / D` strafe along the perpendicular right vector.
  - Diagonal input is normalized so moving diagonally is not faster than moving straight.
  - Capsule collision checks against room walls, bookshelves, and hedge maze corridors resolve penetration with smooth wall-sliding along the surface normal.

### 3.2 Classic Isometric Diorama Mode (`fpMode = false`)
- **Projection**: `THREE.OrthographicCamera` at true dimetric angles (`35.264Â°` pitch, `45Â°` yaw, distance `40m`, configurable zoom `viewSize = 14â€“22`).
- **Wall Cutaway Shader / Occlusion Fade**: South and East perimeter walls or tall bookshelves between the isometric camera and the player automatically fade to `opacity = 0.22` (`transparent = true`) when occluding Kaelen or nearby enemies.

---

## 4. Grounding & Elevation System (`Y = 0.0` Guarantee)

To eliminate floating mobs and props across all 50 scenes:
1. **Blender & GLB Origin Convention**:
   - All character armatures (`Hips` parented to `Root` at `[0,0,0]`) and static meshes are shifted prior to export so the lowest vertex of their rest pose sits at `Z = 0.000` in Blender (`Y = 0.000` in glTF 2.0).
2. **Runtime Grounding Pass**:
   - `EnemyFactory.ts` measures each loaded GLB with `new THREE.Box3().setFromObject(group)` and offsets the root so its lowest authored vertex rests on the requested spawn `y`:
     ```ts
     const box = new THREE.Box3().setFromObject(group);
     group.position.copy(pos);
     group.position.y -= box.min.y;
     ```
   - The primitive guard path in `main.ts` applies the same `-box.min.y` offset after cloning the guard model, replacing the old hard-coded `y = 0.6` spawn height.
   - The local player is rendered at `PLAYER_VISUAL_Y = 0`; the physics capsule remains independent, and the first-person eye height is derived from that grounded visual root.
   - The player capsule is spawned at `PLAYER_CAPSULE_Y = 0.8` (rest bottom 0.77 m). The previous 0.6 spawn buried it 0.17 m in the floor; Rapier resolved penetration instead of horizontal motion, which caused the VK-P1-NAV room-centre stalls.
   - `NpcFactory.spawn` measures the loaded model's lowest vertex and snaps it to the requested floor height. Gatekeeper Orin's GLB was regenerated with rigid skinning (vertex group 1.0 â†’ armature modifier) instead of broken bone-parenting; his 24 parts now form a coherent 2.48 m warden instead of limbs floating metres from the body.
   - S00's six veil brambles are measured after cloning and offset so `box.min.y = 0`; they are scaled down (0.55â€“0.9) and repositioned clear of the spawn sightline.
   - Puzzle-prop and room-kit meshes still need the same bounding-box audit; the new merged perimeter walls and gate arches are authored at `y = 0` and need no runtime offset.

---

## 5. Skyrim-Inspired RPG Scaling, Combat & Progression

### 5.1 Difficulty Slider (6 Skyrim Tiers)
Accessible at any time from the HUD / Settings menu, dynamically scaling both player damage output and enemy damage/aggression:

| Difficulty Tier | Player Damage Multiplier | Enemy Damage Multiplier | Enemy Poise & HP Scale | AI Aggression & Feint Rate |
| :--- | :---: | :---: | :---: | :--- |
| **Novice** | `1.50Ã—` | `0.50Ã—` | `0.75Ã—` | Low (generous telegraph windows) |
| **Apprentice** | `1.25Ã—` | `0.75Ã—` | `0.90Ã—` | Moderate |
| **Adept (Default)** | `1.00Ã—` | `1.00Ã—` | `1.00Ã—` | Balanced tactical spacing |
| **Expert** | `0.75Ã—` | `1.50Ã—` | `1.25Ã—` | High (Roll-catching delayed swings) |
| **Master** | `0.50Ã—` | `2.00Ã—` | `1.55Ã—` | Very High (Coordinated flanking) |
| **Legendary** | `0.35Ã—` | `3.00Ã—` | `2.10Ã—` | Relentless (Requires mastery of parry & i-frames) |

### 5.2 Zone Level Scaling & Combat Math (No More 1â€“2 Hit Kills)
- **Enemy Level Calculation**:
  $$\text{EnemyLevel} = \text{clamp}\left(\text{ round}(\text{PlayerLevel} \times 0.85 + \text{ZoneBaseOffset}),\; \text{ZoneMinLevel},\; \text{ZoneMaxLevel} \right)$$
- **Enemy Health & Armor Scaling**:
  $$\text{MaxHP}_{\text{mob}} = \text{BaseHP} \times \left(1 + 0.18 \times (\text{EnemyLevel} - 1)\right) \times \text{DifficultyHPScale}$$
  - *Standard Guard (`BaseHP = 140`)* at Level 1 Adept has **140 HP** and **120 Armor Rating** (~18% damage reduction).
  - Player Light Attack deals `18â€“22` raw damage (`~15â€“18` mitigated), requiring **7â€“9 tactical hits** (or 4â€“5 hits with Heavy Attacks, Parries, and Bleed/Backstab crits) to defeat a standard guardâ€”never 1â€“2 hits.
  - *Bosses (`BaseHP = 520â€“950`)* require sustained multi-phase engagements across 2â€“4 minutes of active dodging, parrying, and environmental tactics.
- **Skyrim Hyperbolic Armor Mitigation**:
  $$\text{DamageReduction} = \min\left(0.80,\; \text{ArmorRating} \times 0.0012 + \text{ActiveWardBonus}\right)$$
- **Usage-Based Skill Leveling & Perks**:
  - **Blade & Parry**: Gains XP on landing light/heavy strikes and timed parries. Perks: *Armsmen (+20% melee)*, *Deep Wounds (bleed DoT)*, *Deflect Arrows & Spells*.
  - **Shadowcraft & Evasion**: Gains XP on i-frame dodge-rolls through enemy attacks, backstabs, and lockpicking/puzzles. Perks: *Silent Roll (+0.12s i-frames, -25% roll stamina)*, *Assassin's Blade (2.5Ã— stealth/stagger crit)*.
  - **Arcane Lore & Wards**: Gains XP on casting Aether Pulse, Ward Shield, and solving arcane puzzles. Perks: *Resonant Ward (parrying restores Focus)*, *Shatter Illusion (bonus damage vs clones/specters)*.

### 5.3 Tactical Stamina, Dodge-Roll i-Frames & Parry Poise
- **Light Attack (`LMB` / `J`)**: Fast `0.42s` swing, `12 Stamina`, builds combo chain (`1.0Ã— â†’ 1.15Ã— â†’ 1.35Ã—` damage).
- **Heavy Attack (`RMB` / `K` or `Shift+LMB`)**: Charged `0.85s` cleave, `28 Stamina`, deals `2.1Ã—` damage and `3.0Ã—` **Poise Damage** to shatter enemy shields.
- **Dodge Roll (`Space`)**: Consumes `22 Stamina`, propels Kaelen `3.4m` along input vector over `0.55s` with **Invulnerability Frames (`0.06s â€“ 0.42s`)**. Rolling through a red unparriable boss AoE triggers a *Shadow Counter* window (`+40%` next strike damage).
- **Timed Parry / Block (`F` / `Right-Click Hold`)**: Raising the blade within `0.22s` of an incoming yellow-telegraphed attack triggers a **Harmonic Parry**, negating 100% damage, dealing `45 Poise Damage`, and opening the enemy to a high-damage **Riposte**.

---

## 6. Three-Phase Boss Encounters (Rigged & Animated)

Every boss encounter features a 3-segment Phase Bar (`Phase I: 100%â€“66%`, `Phase II: 66%â€“33%`, `Phase III: 33%â€“0%`), custom skeletal animations, color-coded ground telegraphs (**Yellow Ring** = Parriable, **Red Ring** = Unblockable / Must Dodge-Roll), and a non-lethal sabotage alternative:

1. **Barbican Captain (`GH3`)**:
   - *Phase I (Disciplined Bastion)*: Shield-wall advances, 2-hit halberd thrust + sweep combo, calls arrow volleys from alcoves.
   - *Phase II (Iron Juggernaut â€” 66% HP)*: Ignites oil-soaked halberd; performs leaping overhead slams (Red AoE cone) and shield bash rushes that require sideways dodge-rolling.
   - *Phase III (Last Stand of the Gate â€” 33% HP)*: Enrages with +30% attack speed, spinning 360Â° halberd whirlwinds and portcullis shockwaves. *Non-Lethal*: Lure him beneath the central floor grate and release the **Counterweight Cage** (`P2`).
2. **Major Captain of the Colosseum (`C01`)**:
   - *Phase I*: Twin-blade gladiator lunges and sand-blindness sweeps.
   - *Phase II*: Unlocks perimeter lion-trap hazards and chained-blade whirlwind pulls.
   - *Phase III*: Solar Aegis overdriveâ€”reflects frontal attacks unless blinded by aligning the **Meridian Sundial Heliostats** (`P26`).
3. **The Sunken Wyrm (`CR01`)**:
   - *Phase I*: Submerges in the flooded crypt canal, lunging for bite sweeps and tail-whip shockwaves.
   - *Phase II*: Spits corrosive bile geysers (Red ground pools) and coils around sarcophagi to crush cover.
   - *Phase III*: Electrifies the floodwatersâ€”player must either hop between stone sarcophagi or solve the **Hydraulic Sluice Valves** (`P30`) to drain the basin and expose its ventral scales.
4. **Grand Inquisitor Vael (`T01`)**:
   - *Phase I*: Radiant mace combos and condemnation chains.
   - *Phase II*: Summons **Aether Conduit Wards** that regenerate his Poise until the player shatters the prism beams (`P28`).
   - *Phase III*: Ascendant Zealotâ€”teleports between stained-glass beams, calling down pillar-of-light AoEs requiring timed directional rolls.
5. **Archillusionist Vaelor â€” The Wizard (`T05` / `S1`)**:
   - *Phase I (Master of Mirrors â€” 100%â€“66% HP)*: Casts linear Arcane Bolts, teleports between the 8 Mirror Monoliths, and summons 2 **Mirror Decoy Clones** (clones shimmer with violet phase-distortion and shatter in 1 hit or via `Aether Pulse`).
   - *Phase II (Chronomantic Fracture â€” 66%â€“33% HP)*: Summons expanding temporal slow-domes, fires 5-orb homing **Arcane Barrages**, and sweeps the arena with rotating mirror-laser beams that must be dodge-rolled through using i-frames.
   - *Phase III (Shattered Veil Reality Shift â€” 33%â€“0% HP)*: Darkens the sanctum into the Astral Void, levitates above the central astrolabe, chains teleport-scythe combos with meteoric Glass Storms, and channels the *Unmaking Nova* unless interrupted by ringing the **Echo Bell** at the active Aether Conduits (`P29`).

---

## 12. Current Implementation Status (Playtest Pass 2 â€” 2026-10-28)

### Verified in runtime (Playtest Pass 2 â€” 2026-10-28)
- Cold boot via `?autoplay=1` reaches a playable scene with zero console errors. The title â†’ **New Game** â†’ origin selection â†’ S00 flow and **Continue** both work. The title/origin overlays intentionally pause rendering behind them.
- First-person remains the default camera; `Z` / middle mouse toggles to the isometric camera and back. The first-person viewmodel appears only in first person and hides behind menus, dialogue, pause, map, inventory and lore overlays.
- First-person look is pointer-locked with yaw/pitch clamped to Â±78Â°. Camera-relative movement was measured in-game: holding `W` from `(0, 2)` for ~1.2 s moved Kaelen to `(3.57, 9.03)` at 5.5 m/s along camera yaw 3.61 rad; diagonal input is normalized; sprint/sneak still route through the same physics capsule.
- Combat: `Space` enters `Light_Attack_1` (state read at 0.15 s, normalizedTime 0.20â€“0.33, hitbox active at 0.33). The viewmodel swing transform tracks the same combat state; the third-person `WeaponTrailRibbon` is forced invisible in first person so it can no longer fill the screen during a swing.
- Gates: every generic-room exit now has a carved `gate_arch.glb` frame plus `KIT_Gate_Portcullis_3.glb`. Locked exits show grounded bars (verified in HM1 north, prompt: â€œBARRED GATE: REQUIRES TRUE MIRROR CLEANSEDâ€); unlocked exits retract the portcullis 4.8 m into the floor slot and hide it. No gate floats in mid-air any more.
- S00 gatehouse: the exit trigger was moved from the old mid-plaza `z = Â±5` to `z = Â±16.5`, matching the visible north gate at `z = -17.5`. Walking into the gate now transitions to OW1.
- Gatekeeper Orin: the old GLB had 24 bone-parented meshes whose limbs sat 1.5â€“3 m from the body. It was regenerated with rigid skinning, and `NpcFactory.spawn` now snaps the lowest authored vertex to the floor. Verified: coherent 24-mesh, 2.48 m warden at `(-2.2, -0.02, -1.8)`, holding his halberd.
- S00 veil brambles: all six clones measure their world bounds after scaling and offset so `box.min.y = 0`; they no longer sink 0.3â€“0.6 m into the floor. The flat emissive slab core and shards are hidden; small vine buds remain, plus a soft additive halo. Scale reduced to 0.55â€“0.9 and positions moved clear of the spawn sightline.
- Enemy HP bars, chase alerts and floating damage popups now project through `engine.activeCamera` and are culled when behind/off-screen. Previously they used the isometric rig while in first person, leaving stray orange bars at the top of the screen.
- HUD: the toast banner moved from `top: 24px` to `top: 110px`, and the detection/stealth/parry badges moved to 152/178/208 px, so objective and combat messages no longer collide with the top card row.
- Autoplay: the final 60 s run reached U4, solved `PUZZLE_ECHO_CHAMBER`, and reported **0 P1 bugs, 0 stuck ticks and 0 console errors** (115 draw calls, 41,172 triangles, 36â€“37 FPS under software rendering). It then waits at `u4:vault` for the Mirror Phase prerequisite; that is a route/content gate, not a runtime failure. Earlier 30 s/42 s runs were also clean.

### Changes landed this pass
1. **First-person Shadowhand viewmodel (new Blender asset)**
   - `tools/blender_gen_fp_viewmodel.py` â†’ `threejs/public/assets/models/fp_shadowhand.glb` (50 parts, 2,832 tris; materials `VK_Blade_Obsidian`, `VK_Rune_Violet`, `VK_Brass_Aged`, `VK_Grip_Leather`, `VK_Glove_Leather`, `VK_Sleeve_Purple`, `VK_Gem_Amethyst`).
   - Blender preview: `gdd/assets/fp_shadowhand_preview.png`; in-game evidence: `gdd/assets/playtest/fp_shadowhand_preview.png`, `after_fp_attack_apex.png`.
   - Loaded as a child of `engine.perspectiveCamera`, scaled 1.05, base offset `(0.30, -0.26, -0.68)`, yaw 0.34 / pitch 0.27. The exported blade faces +Z, so the rig applies `rotation.y = Ï€` to put the blade forward and the arm toward the viewer.
   - Materials use `depthTest = false`, `depthWrite = false`, `renderOrder = 999` â€” the viewmodel never clips through walls.
   - Procedural idle sway, walk/sprint bob, breathing, and pose offsets for `Light_Attack_1/2`, `Heavy_Combo_Finisher`, `Block_Parry`, `Cast_Illusion`/`Arcane_Cast`, `Dodge_Roll` and `Hit_Stagger`.
2. **Perimeter architecture for generic rooms** (`addRoomPerimeterArchitecture`)
   - Merged masonry walls (5.2 m tall) with 4.2 m exit gaps, lintels, skirting, cornice, a string course at 3.4 m, corner piers and buttress piers at Â±6/Â±12 m.
   - Stonework is three merged `BoxGeometry` meshes (wall mass / trim / piers) = three draw calls, with a procedural 4Ã—5 ashlar `CanvasTexture`.
   - Four `PRP_Brazier` kit props plus flickering additive flame cones at each gate pair, and two warm `PointLight`s per room. Braziers are intentionally non-colliding.
3. **Gatehouse architecture and gate state**
   - New `spawnExitPortal` helper: `gate_arch.glb` frame (scale 0.88) plus a portcullis. `DoorFactory` now retracts portcullises down 4.8 m and hides them, instead of lifting them into the sky.
   - The arch is decorative and non-colliding; the existing wall colliders leave the 4.2 m opening passable. Locked gates keep the bars visible and the wall barrier active.
4. **Physics capsule grounding / VK-P1-NAV root cause**
   - `PLAYER_CAPSULE_Y = 0.8` replaces the 0.6 spawn height. Rapierâ€™s capsule is `0.45 + 0.32` â†’ rest centre 0.77 m; the old spawn buried it 0.17 m in the floor. The character controller then spent ticks resolving penetration instead of horizontal motion, which produced the repeated â€œCapsule moved < 0.05 m over 90 ticksâ€ P1s at room centres (OW1, GH1, B1, HM1, RC1).
   - `sceneSpawn`, transition spawns, `loadScene` (clamps `target.y`), teleport QA, respawn and checkpoint restores all use the new height.
   - Autoplay watchdog additionally ignores zero-input stalls, open modals and player combat busy states, and interacts from within 1.8 m when a task propâ€™s collider prevents the 0.6 m arrival ring. This removes the remaining false P1s without hiding real collider stalls.
5. **NPC grounding + Orin asset repair**
   - `NpcFactory.spawn` measures `Box3.setFromObject` and offsets feet to the requested `y`.
   - `tools/blender_gen_orin_skinned.py` regenerates `gatekeeper_orin.glb` with 1.0-weight vertex groups + armature modifiers instead of bone parenting. 24 skinned meshes, bounds `1.13 Ã— 2.46 Ã— 0.71`, min Y 0.02.
6. **S00 presentation**
   - Bramble core/shard cleanup + halo; bramble grounding; bramble scale/position tuning.
   - Visible gate trigger fix (Â±16.5 m).
   - New Game/Continue boot facing north (`fpYaw = Ï€`), so the first frame shows the bramble path and gatehouse instead of the south parapet.
7. **U3 Echo Chamber reachable**
   - `LORE_U3` was sitting at `(0, -1)` between the player and the mirror bell at `(0, -2.5)`, so its lore modal always claimed the `E` press. Moved the lectern to `(-3.0, 1.2)`.
   - The existing U3 interaction now works: prompt â€œResonate the Echo Bellâ€ â†’ `PUZZLE_ECHO_CHAMBER` added, bell SFX, mirror hidden, checkpoint saved. Verified manually and by autoplay (solved in 6 s from a forced U3 start).
8. **HUD / camera correctness**
   - Enemy HP bars, alert indicators and damage popups use `engine.activeCamera` and cull off-screen/behind.
   - Toast/status badge stacking fixed.
   - Clarified the control labels: the satchel is `I`, the Character Folio is click-to-open (the old â€œFolio [I / C]â€ promised `I`/`C` but `C` is Starlight Dash).
   - The Character Folio now participates in the overlay gate: it hides the crosshair and viewmodel, blocks movement/sprint/footsteps, and closes on `Esc`. Previously the player could walk around behind the open folio.
9. **Lighting**
   - Added a cool `HemisphereLight` bounce (`#7d8fb3` / `#231a12`, 0.55) so vertical masonry and the north/west walls no longer read as black slabs under the single high key light.

### Verification log (exact commands)
```powershell
cd C:\Development\findthewizard\threejs
npx tsc --noEmit          # PASS (no diagnostics)
npx vite build            # PASS: âœ“ built in ~14 s
                          # dist/index.html 61.76 kB Â· index js 518.35 kB Â· three 575.56 kB Â· rapier 4,334.20 kB
                          # only the standard >500 kB chunk-size warning
```

### Asset build commands
```powershell
# First-person Shadowhand (50 parts / 2,832 tris; bounds 0.262 x 0.875 x 0.236 m, grip at 0,0,0)
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background `
  --python tools\blender_gen_fp_viewmodel.py
# â†’ threejs/public/assets/models/fp_shadowhand.glb
# â†’ gdd/assets/fp_shadowhand_preview.png

# Gatekeeper Orin, rigid-skinned rebuild (24 skinned meshes; bounds 1.13 x 2.46 x 0.71 m, min Y 0.02)
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background `
  --python tools\blender_gen_orin_skinned.py
# â†’ threejs/public/assets/models/gatekeeper_orin.glb
```
- Dev server: `npm run dev -- --host 127.0.0.1 --port 5173`.
- Cold load: 0.94 s from navigation to a playable scene (`__veilkeep` live, 0 console errors) in Playwright Chrome at 1536Ã—657 CSS / DPR 1.25. The New Game â†’ origin â†’ S00 flow and Continue both boot cleanly; New Game faces the gate.
- First/third person: `Z` toggles; `__veilkeep.firstPersonMode` flips; viewmodel visible/hidden as expected; third-person player mesh visible, first-person culled.
- Attack timing: `__veilkeep.combat` â†’ `{ state: 'Light_Attack_1', normalizedTime: 0.333, busy: true, hitboxActive: true }` after `Space`; viewmodel swing rotation `(-0.28, -0.15, 0.48)` at 0.12 s.
- Locked gate: HM1 portcullis group at `(0, 0, -17.5)`, `visible: true`, 1 mesh; south gate at `(0, -4.8, 17.5)`, `visible: false` after retraction.
- 30 s autoplay: `bugs: []`, `stuckTicksTotal: 0`, `consoleErrors: []`, draw calls 102â€“184, triangles 34kâ€“85k, FPS 24â€“34 under the headless software renderer (not representative of a discrete GPU).
- 60 s autoplay: 0 P1 bugs, 0 stuck ticks, 0 console errors; reached U4 and solved `PUZZLE_ECHO_CHAMBER`; then waits at `u4:vault` for `ABILITY_MIRROR_PHASE` (content-routing gate). Metrics: 115 draw calls, 41,172 triangles, 36â€“37 FPS under software rendering.
- U3 Echo Chamber: prompt â€œResonate the Echo Bellâ€ at `(0, -0.6)`; `E` adds `PUZZLE_ECHO_CHAMBER`, plays the bell SFX, hides the mirror and saves. A forced-room autoplay run solved it in 6 s.
- Screenshot evidence: `gdd/assets/playtest/before_ow1_floating_gate.png`, `before_ow1_empty_room.png`, `after_s00_brambles_gate.png`, `after_s00_spawn_view.png`, `after_ow1_first_person.png`, `after_ow1_third_person.png`, `after_hm1_locked_portcullis.png`, `after_fp_attack_apex.png`, `after_orin_grounded_skin.png`, `after_u3_echo_chamber.png`, `after_autoplay_60s_u4.png`, `after_map_menu.png`, `after_pause_menu.png`, `after_satchel_menu.png`, `after_folio_menu.png`, `fp_shadowhand_preview.png`.

### Known gaps / next pass
- **U3 Echo Chamber is now solvable:** the lectern was moved off the bell line and the prompt/handler solves `PUZZLE_ECHO_CHAMBER`; both manual `E` and a forced-room autoplay run succeeded. A longer full-campaign run is still recommended to confirm U3â†’U4 routing after every other prerequisite.
- **U4 vault prerequisite routing (resolved in Pass 3):** a 120 s `full_campaign` run at 6x reached RG3 with `ABILITY_MIRROR_PHASE` in state and `PUZZLE_MIRROR_VAULT` solved. HM1's True Mirror is now consistently reached before the vault gate; the bot no longer idles at `u4:vault`.
- **Room dressing is still well short of the manifest:** most generic rooms have the perimeter kit, two braziers, a lore orb and 1â€“3 story props, not 25â€“80 props or their full puzzle machines. The dossiers in `zones.json` remain the target.
- **Isometric wall cutaway:** the new merged perimeter walls are not registered with the old south/east fade system. In third person they occupy the lower frame (the player and NPCs stay visible). Split the merged wall mesh per side and fade the camera-side walls, or extend the cutaway shader, on the next pass.
- **NPC coverage:** only Orin and Hazel GLBs exist in this workspace; other `NpcFactory` IDs fall back/reject. Sterling, Maren, Eleanor, etc. still need authored assets.
- **Viewmodel polish:** one-handed pose only; no equip/draw animation, no wall-block pose, no damage flash on the glove, and the pommel gem can read as a wrist jewel from the default angle. The blade is stylized low-poly (2.8k tris).
- **Ceilings:** generic rooms are open to the painted skybox above the 5.2 m walls. This keeps the isometric camera clear but reads as open-air even for crypt interiors.
- **Performance:** measurements above come from a software-rendered headless browser. Per-room point lights (two per room) and merged wall meshes are cheap in draw calls; a real GPU profile is still needed.
- **Quest-runtime APIs:** `puzzleAt`, `encounterAt` and `pickupAt` are implemented and wired through `interactQuestRuntime`/`updateQuestRuntimePrompt`; the previous â€œstubbedâ€ note is obsolete. The remaining problem is missing puzzle prerequisites/availability, not absent APIs.

---

## 13. Playtest Pass 3 — Verification & Final Polish (2026-11-25)

### Runtime verification
- Cold boot via `?autoplay=1` reaches `OW1` in ~10 s with **0 console errors**, first-person active, viewmodel loaded and visible, ~32 FPS under software rendering.
- Manual movement: held `W` for 1.0 s and moved **5.50 m**, matching the 5.5 m/s walk speed. Diagonal input remains normalized.
- View toggle: `Z` switches `PerspectiveCamera -> OrthographicCamera -> PerspectiveCamera`; the player mesh and first-person viewmodel visibility invert correctly each time.
- Combat viewmodel: pressing `Space` moved `FP_ViewmodelSwing` from identity to approximately `(-0.38, -0.20, 0.65)` rad, confirming the attack pose is driven by the combat state.
- Extended autoplay: **120 s full_campaign at 6x** reached `RG4` with **0 bugs**, **0 console errors**, ~34 FPS, four traversal abilities acquired, and `PUZZLE_ECHO_CHAMBER`, `PUZZLE_TRUE_MIRROR`, and `PUZZLE_MIRROR_VAULT` solved.

### Final fixes
- Corrected first-person mouse-look yaw sign so moving the mouse right turns right.
- `window.__veilkeep.camera` is a live getter, so QA reports the active camera instead of a stale reference.
- Added the `Z` view-toggle entry to the controls hint.
- Removed leftover debug globals and duplicate first-person state.
- Autoplay watchdog now treats `mainChar.combat.busy` as input-blocked, removing false P1 reports during boss wind-up and attack recovery.

### Remaining known gaps
- Isometric wall cutaway, full per-room prop density, additional NPC GLBs, and viewmodel draw/equip polish remain backlog items rather than runtime blockers.
- Performance numbers are from software-rendered headless Chromium; a real-GPU profile is still recommended.

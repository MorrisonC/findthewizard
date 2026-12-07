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

## 8. Technical Architecture & Asset Catalog (Live Status, 2026-11-25)

### Verified Runtime Status (production build, zero console errors)

- Boot: 0 console errors, 0 failed network requests, 0 shader compilation failures.
- Scenes: all 55 manifest scenes (S00..RS6 + WR1/MZ1/OW9/RC9/JC1) load and render.
- Draw calls per room: 109-173 (renderer.info.render.calls); triangles 44k-68k.
- Known over-budget: draw calls exceed the GDD 60/room target by ~2-3x; the
  modular KIT floor/wall/prop meshes are still cloned per-instance instead of
  being merged or drawn as THREE.InstancedMesh. Geometry count grows across
  room visits (143 -> 394 over an 8-room tour), indicating room-unload does
  not dispose geometries/materials. [MAJOR optimization item]

### GLB Asset Contracts (rigged humanoids)

- kaelen.glb: RIG_Humanoid, 23 joints (skin retained; mesh binding deferred
  until skinIndex/skinWeight vertex attributes are authored), canonical clips
  Idle/Walk/Run/Attack/Attack_Heavy/Dodge_Roll/MirrorPhase/Hit_React/Death.
- Player character runtime: src/character/PlayerCharacter.ts loads the
  origin-matching hero GLB (kaelen + 4 origin variants) via
  src/core/AssetLoader.ts (SkeletonUtils clone registry), drives a
  THREE.AnimationMixer with 0.15s cross-fades, and exposes 5 equipment
  sockets (socket_hand_r/l, socket_spell_origin, socket_chest, socket_back).
- Enemy runtime: src/systems/EnemyFactory.ts maps encounter IDs to GLBs
  (barbican_captain, boss_dredge, boss_seraphina, mother_hazel,
  boss_yggdra_rigged, boss_dream_descent, vaelor, archer_guard) and
  main.ts wrapAsGuard() adapts factory handles to the combat Guard interface
  so lethal/non-lethal resolutions, telegraphs and loot all function.
- NPC runtime: src/systems/NpcFactory.ts (Idle, 2.2m head/spine tracking,
  Parley_Gesture on dialogue open).
- Puzzle runtime: src/systems/PuzzleFactory.ts (hero + prop GLBs, interaction
  colliders, lever/kneel activation animations).
- Pickup/Door runtime: src/systems/ItemPickupFactory.ts (bob + starlight
  halo) and src/systems/DoorFactory.ts (swing/lift kit doors) wired into
  OW1 pickups and all door transitions.

### World Data Contracts

- world_manifest.json: 55 scenes; every exit declares oneWay: boolean and
  spawn triples; new zones gate via ITEM_LABYRINTH_KEY (MZ1->GH1),
  ITEM_TUMBLING_KEY (RC9->RC1), ITEM_GATEHOUSE_KEY (S00->WR1).
- doorGraph.ts: symmetric runtime door table; MZ1/OW9/RC9/JC1/WR1 reachable
  from S00 with gated entries.
- Campaign.ts: CAMPAIGN_ORDER (55) matches manifest exactly; Wayfarer's Rest
  (WR1) is visited after GH3 (post gatehouse-key acquisition); new scene
  plans carry x/z task coordinates so the autoplay bot can path to them.
- Autoplay: full_campaign mode verified progressing S00 -> OW1 -> OW9 with
  zero errors at speed 4.

### Phase 8b Additions (2026-11-25)

- **Combat feel:** melee impacts now apply a 50-90 ms hitstop (normal 50 ms,
  crit 80 ms, execution/backstab 90 ms) in addition to camera shake and
  emissive hit flash. Tuning lives beside cameraShake in main.ts.
- **Planetary Watcher (OW9):** dedicated scene with brass orrery + astromancer;
  dialogue tree watcher (7 nodes) with CHA 12 recruit branch, INT 13 cipher
  branch, quest acceptance, and Reliquary Lens reward.
- **Jester's Court (JC1):** dedicated scene with spotlight; dialogue tree
  jester (7 nodes) with juggle duel, AGI 14 sabotage, CHA 9 taunt, refuse,
  win/reward branches.
- **Hedge Maze (MZ1):** perimeter hedge rows with a clear north-south
  corridor plus a starmap pedestal; symmetric north/south doors keep the room
  traversable.
- **Wayfarer's Rest (WR1):** merchant row stalls and Steward Sterling.
- **RC9 Tumbling Chamber:** gravity anchor prop.

### Combat Clarity (Phase 8c)

- **Ground telegraph:** every enemy attack windup now renders a ring on the
  floor beneath the attacker (EnemyTelegraphRing). The ring scales from 1.35x
  to 1.0x and shifts amber (#f59e0b) to red (#ef4444) across the windup, giving
  a single readable "step out now" cue that works with the existing ⚔️ alert
  icon and emissive flash.
- **Windup timings:** guards 0.45 s, captains 0.6 s, Vaelor casts use the same
  telegraph before the mirror-bolt release.
- **Landing offsets:** transitions into expanded rooms now spawn 6 m inside the
  destination wall (was 3.2 m), keeping arrivals clear of door triggers.

### Transition Guard (Phase 8d)

- **Anti-ping-pong:** every room transition stores the origin scene and ignores
  that scene's reciprocal door for 4 seconds. This is independent of the
  autoplay surface, so manual play, the legacy uto loop, and the
  AutoplayController all benefit. Verified with an 80 s speed-4 campaign run
  that advanced 18 rooms without a loop or softlock.

#### Puzzle — The Orrery Calibration (OW9)

| Field | Value |
|---|---|
| Puzzle ID | PUZ_OW9_ORRERY |
| Anchor | [0, -3] (orrery pedestal) |
| Solutions | RING_ALIGNMENT_360 (free), STAR_LENS_READING (requires ITEM_RELIQUARY_LENS), WATCHER_GUIDANCE (requires ORIGIN_ANTIQUARIAN) |
| Feedback | three brass rings idle-rotate; on solve the rings glow cyan (emissive 2.4) and a starlight beam appears above the orrery |
| Reward | ITEM_ORRERY_LENS pickup at [3, 0.5, -5], Memory Shard IX lore hook |

Design intent: the Watcher's dialogue explains the rings, the puzzle lets the
player act on that explanation, and the solved state is legible from across the
room (beam + glow) without opening a menu.

#### Shadow Budget (Phase 8f)

| Setting | Before | After |
|---|---|---|
| Directional shadow map | 2048 x 2048 | 1536 x 1536 |
| Orthographic half-extent | 48 m (96 m span) | 34 m (68 m span) |
| Projection refresh | implicit | explicit updateProjectionMatrix() |

Rationale: the key light only needs to cover the active room (40 m worst case).
Tightening the frustum increases shadow texel density (less acne on stone) while
shrinking the caster set submitted to the shadow pass each frame.

#### Environmental Storytelling — The Hedge Maze Clue Pair (MZ1)

Two deliberately contradictory plaques turn the maze into an argument about the
Wizard, rewarding players who read both:

- **LORE_MZ1_A — Seeker's Plaque** ([-6, 2.5]): a nine-night seeker insists the
  centre is a lie and the Wizard is the one turning the hedge; a fresher scratch
  signed "K." says the opposite.
- **LORE_MZ1_B — Trail Marker of the Star-Seeker** ([7, -3.5]): blue phosphor
  flora marks where a "false star" rotted; the clue points at the south gate,
  not the centre.

Design intent: the pair supports three readings (trust the seeker, trust K.,
trust the flora) which map to the maze's three documented solution paths
(waystones, Veil Sight dispel, guardian key), so observation and navigation
reinforce each other without a hard gate.

### Draw-Call Reduction (Phase 8h)

| Change | Effect |
|---|---|
| Floor submesh batching | 9 tile clones x ~8 visible submeshes -> 1 InstancedMesh per submesh (8 draw calls total per room floor) |
| Small-prop shadow cull | casters under 0.45 m bounding radius stop submitting to the shadow pass |

Measured calls (single forced render incl. shadow pass): S00 385 -> 168,
MZ1 171 -> 153, GH3 217 -> 188, WR1 149 -> 134. Still above the 60-call GDD
target; the remaining cost is per-prop meshes and the shadow pass itself, so the
next step is merging static prop clusters per room.

#### Puzzle — The Jester's Glyph Order (JC1)

| Field | Value |
|---|---|
| Puzzle ID | PUZ_JC1_GLYPHS |
| Anchor | [0, -1.5] (glyph row) |
| Solutions | GLYPH_ORDER_SUN_MOON_STAR (free), JESTER_RHYME (requires ITEM_JESTER_MASK), LUCK_OF_THE_TOSS (requires STAT_LCK_12) |
| Feedback | three indigo plates; on solve they flare amber (emissive 2.2) and bob out of phase |
| Tie-in | Pip's "drop things on purpose" line is the rhyme hint; the mask from the juggling duel unlocks the second path |

Design intent: the room now has two verbs (talk, solve) and the puzzle's second
solution rewards the earlier non-lethal duel, so the encounter chain reads as
one continuous jest rather than two unrelated interactions.

#### Courtyard Framing (MZ1)

The Arcane Hedge Maze is an open-air courtyard, not an interior room, so it opts
out of the shared perimeter-wall builder (ddRoomPerimeterArchitecture). Its
floor is a 3x3 modular grid (36 m) to match the surrounding bounds; the hedge
rows at +-5.5 m flank the north-south corridor, with the starmap pedestal and
orrery rings at the centre and the fortress skyline visible beyond the hedge.

#### Maze Encounter Pods (MZ1)

Two hedge stalkers occupy the dead-end pockets at [-5.5, -3] and [5.5, 4].
They are spawned through the same guard pipeline as the rest of the fortress, so
they inherit patrol detection, chase, 0.45 s windup with the ground telegraph
ring, poise/parry windows, hitstop and the human kill ledger. The pod design
keeps combat local: pulling one stalker does not wake the other side of the
corridor, matching the GDD "localized encounter pod" rule.

#### Hedge Collision (MZ1)

Each hedge segment registers a Rapier static box matching its footprint and
height (half-extents 0.4 x 1.0 x 1.1). Hedges therefore block movement, sight
lines are implied by the tall geometry, and the central corridor (about 11 m
wide between the +-5.5 m rows) remains the guaranteed route from spawn to the
north gate. The autoplay bot still clears the room, which is the regression
guard against sealing the exit.

### Adaptive Quality Fallback (Phase 8m)

| Sample | Action |
|---|---|
| 2 consecutive seconds < 40 FPS | step down: high -> medium -> low (DPR 2 -> 1.25 -> 0.85, shadows off) |
| 10 consecutive seconds > 57 FPS | step up: low -> medium -> high |
| Manual tier cycle | 20 s immunity from the automatic system |

Measured: a 5-13 FPS headless sample dropped medium to low and the next samples
recovered to 52-56 FPS, confirming the fallback buys frame time back rather than
leaving the client stuttering.

### Blender Headless Pipeline (corrected)

Blender **is** available on this machine: 5.2.1 LTS at
C:\Program Files\Blender Foundation\Blender 5.2\blender.exe (the
lender_mcp.py addon is installed in the user config). It is not on PATH, so
invoke it through the repository wrapper:

`
npm run blender -- -b --factory-startup -P tools/asset_pipeline/<job>.py -- out.glb
# or directly
node tools/asset_pipeline/blender.mjs -b -P <job>.py -- out.glb
`

The wrapper (	ools/asset_pipeline/blender.mjs) resolves the executable from
BLENDER_PATH, the standard install roots (newest version first) or PATH, then
forwards all arguments and the exit code. Verified by exporting a factory-startup
cube to GLB headlessly.

#### Asset — Runic Waystone (waystone_runic.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_waystone.py (Blender 5.2.1 LTS, headless) |
| Output | 	hreejs/public/assets/models/props/waystone_runic.glb (18.3 KB) |
| Parts | Base, Step, Shaft, Cap, Lens, Rune_0..3 (9 named nodes) |
| Materials | Waystone_Basalt, Waystone_Plinth, Waystone_Rune (emissive cyan) |
| Usage | three instances in MZ1 at [-8,-8], [8,-8], [0,10] |

Tuning note: an emissive strength of 3.2 (KHR_materials_emissive_strength)
blew the rune plates out to white under ACES tone mapping at exposure 1.15. The
final material uses base (0.02, 0.22, 0.30) with emissive (0.05, 0.55, 0.85) at
strength 1.0, and the runtime drives brightness (1.15 idle, 3.4 solved) so the
hue survives.

#### Puzzle — Waystone Trilateration (MZ1)

| Field | Value |
|---|---|
| Puzzle ID | PUZ_MZ1_WAYSTONES |
| Anchor | [0, 6] (south corridor mouth) |
| Solutions | WAYSTONE_TRILATERATION (free), FLORA_COMPASS (SKILL_VEIL_SIGHT_1), RAVEN_GUIDE (ITEM_RELIQUARY_LENS) |
| Feedback | rune plates pulse cyan; solved pulse ~3x brighter |

#### Asset — Modular Hedge Kit (hedge_module_4m.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_hedge.py (Blender 5.2.1 LTS) |
| Output | 	hreejs/public/assets/models/kit/hedge_module_4m.glb (88 KB) |
| Geometry | 4.0 m x 2.2 m x 0.9 m body, 16 leaf clumps, 0.06 m soil strip, joined into one object |
| Materials | Hedge_Foliage, Hedge_Foliage_Deep, Hedge_Soil |
| Draw cost | 3 primitives per clone (24 calls for the 8-module maze) |
| Placement | 8 modules at the collider slots: x = +-5.5 m, z = -9/-3/3/9 |

Production note: joining in Blender before export reduced the module from 18
meshes to 3 primitives - unjoined it would have added 144 draw calls to the
maze. GLTFLoader keeps the Blender *mesh datablock* names (Cube, Cube_1,
Cube_2), not the object name, so runtime tooling must identify hedge meshes by
material rather than node name.

#### Asset — Hedge Archway Gate (hedge_arch_gate.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_hedge_arch.py |
| Output | 	hreejs/public/assets/models/kit/hedge_arch_gate.glb (123 KB) |
| Construction | 2 pillars + 11 voussoir blocks on a 1.7 m radius + 14 leaf clumps + 2 soil strips, joined |
| Materials | Hedge_Foliage, Hedge_Foliage_Deep, Hedge_Soil |
| Placement | MZ1 at [0, 0, -13], framing the stone gate; pillar colliders at x = +-2.1 |

Attempt note: a bisected torus arch rendered as a thick green ring under the
room key light and its bisect plane was evaluated in local space, so it never
produced a clean half-arch. Explicit voussoir blocks are cheaper to reason about
and composite correctly from the FP camera.

### Blocker Fix — Perimeter Wall Orientation (Phase 9d)

ddRoomPerimeterArchitecture reused a single mk(w, h, d, ...) helper for
both wall axes. For north/south walls the length runs along X; for east/west
walls it must run along Z, which means swapping width and depth. The unswapped
version produced a 36 m slab through the middle of every room with an east or
west exit (JC1, GH1, OW1, ...). Measured: nearest wall vertex from a JC1 camera
at z = 6 was 5.93 m before the fix and 12.29 m after (the real south wall).

#### Asset — Jester's Plinth (jester_plinth.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_jester_plinth.py |
| Output | 	hreejs/public/assets/models/props/jester_plinth.glb (81 KB) |
| Parts | 12-sided painted dais, gilt rim band, gilt finial, Jester_Orb_0..4 |
| Placement | JC1 at [0, 0, -1.5] |
| Animation | runtime cascade: orbs orbit/bob on offset phases, each rotating |

#### Room Audit (55 scenes, post wall-fix)

| Metric | Range |
|---|---|
| Scene id after load | 55/55 correct, 0 mismatches |
| Nearest perimeter-wall vertex | 14.2 - 20.2 m |
| Mesh count per room | 115 - 381 (avg 155) |
| Triangle count | up to 53k (S00) |
| Page / console errors | 0 |

#### Asset — Gravity Lever (gravity_lever.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_gravity_lever.py |
| Output | 	hreejs/public/assets/models/props/gravity_lever.glb (27 KB) |
| Parts | stone pedestal, brass collar, angled brass arm, gem grip, rune ring |
| Placement | RC9 at [-7,0], [7,0], [0,-7], [0,7], rotated to face centre, with colliders |

#### Asset — Theatre Seat Row (	heatre_seat_row.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_theatre_row.py |
| Output | 	hreejs/public/assets/models/props/theatre_seat_row.glb (22 KB) |
| Construction | 4 seats (cushion, tilted back, gilt rail, 2 gilt legs) joined, 2 materials |
| Placement | JC1 rows at z = 7.2 / 9.0 / 10.8, rotated 180 deg to face the plinth |
| Draw cost | 2 primitives per row (6 calls for the auditorium) |

#### Asset — Orrery Armillary (orrery_armillary.glb)

| Field | Value |
|---|---|
| Generator | 	ools/asset_pipeline/gen_orrery.py |
| Output | 	hreejs/public/assets/models/props/orrery_armillary.glb (189 KB) |
| Nodes | Orrery_Plinth, Orrery_Plinth_Cap, Orrery_Column, Orrery_Star, Orrery_Ring_0..2, Orrery_Arm_0..4, Orrery_Planet_0..4 |
| Materials | Orrery_Brass, Orrery_Stone, Orrery_Planet, Orrery_Star (emissive) |
| Placement | OW9 at [0,0,-3], scale 1.18 |
| Animation | rings spin; planets orbit the star on offset phases; rings flare cyan on puzzle solve |

Staging note: the Watcher NPC originally stood on the centreline directly in
front of the armillary, hiding it from the camera. She now stands at
[-2.8, -1.2] facing inward, with the telescope prop moved to [-6, -4].

#### Mechanic — Truth-Lens Wizard Trail (MZ1)

Eight MZ1Trail_* prints run from the spawn to the north gate, offset in a
shallow serpentine (x = sin(i * 1.1) * 1.6, z = 6.5 - i * 1.9). They are
hidden until the Truth Lens is held (Q), then fade in at 0.28-0.73 opacity
with a slow pulse, turning the two contradictory plaques into a navigable
answer: the blue flora of LORE_MZ1_B is the trail, not a decoration.

Implementation note: the Truth Lens is a **hold** relic (keydown on, keyup off),
so scripted checks must use keyboard.down('q'); a quick press('q') toggles
it off before the next frame samples it.

### Static Batching (Phase 9i)

mergeStaticSubtrees(root, /^Vine_\d+$/) batches S00's five decorative vine
clusters: 150 source meshes become 3 merged meshes (one per material name/type).
S00 mesh count falls **381 -> 234**.

Implementation notes:
- The courtyard GLB streams in asynchronously, so the merge is retried from the
  update loop (0.5 s cadence, 10 attempts max, one-shot flag) rather than called
  eagerly.
- Group by material **name/type**, not identity: the courtyard material pass
  clones a material per mesh, so identity grouping yields one merged mesh per
  source mesh and saves nothing.

#### Puzzle — Gravity Rotation (RC9)

| Field | Value |
|---|---|
| Puzzle ID | PUZ_RC9_GRAVITY |
| Anchor | [0, 0] (centre of the cell) |
| Solutions | ROTATE_TO_CEILING (free), IRON_NAIL_ANCHOR (ITEM_IRON_NAIL), VEIL_SIGHT_FLOOR (SKILL_VEIL_SIGHT_1) |
| Feedback | the gravity anchor (RC9_GravityAnchor) eases to a 90 deg tilt at 2.2 rad/s; its emissive rises 0.35 -> 1.8 |
| Levers | four authored levers at the compass walls (colliders included) act as the physical prompt for the rotation |

Design intent: the room reads as "the chamber turns" the moment the puzzle
resolves, without changing the player's actual gravity vector (which would need
a full physics swap). The eased tilt is a legible stand-in that costs one
transform update per frame.

#### Town Services — The Wayfarer's Rest (WR1)

| Element | Behaviour |
|---|---|
| Steward Sterling | NPC at [-3.2, 0.6, -2], [E] opens the steward dialogue tree |
| Rest | choice "A bed" fires STEWARD_HEAL: HP restored to 100, toast confirms the clock is paused |
| Rumours | two nodes; the second links the Rest to the Observatory Watcher ("tell him the Rest still keeps a chair for him") |
| Trade | dialogue hook for the merchant row (economy UI still to come) |

The tree is intentionally written as town texture: it names the bounty on the
"shadowhand", points at the hedge/Truth Lens interaction, and gives the player a
reason to return between fortress runs.

#### Economy — Moons (WR1 and beyond)

| Element | Value |
|---|---|
| Starting balance | 60 moons |
| HUD | #hud-moons chip, top-right under the citadel-chart card |
| Buy: healing draught | 25 moons -> +35 HP (refuses and plays the locked SFX if short) |
| Sell: trinket | +15 moons |
| QA | qa.moons(), qa.setMoons(n) |

Verified flow: 60 moons / 50 HP -> purchase -> 35 moons / 85 HP with the chip
repainting to "35 moons". Prices are flat for now; the GDD's reputation scaling
can multiply these constants once faction reputation is tracked.

#### Bounties (fortress side of the economy)

| Source | Reward |
|---|---|
| Ordinary guard kill | +8 moons |
| Barbican captain | +40 moons |
| Wallet persistence | saved as moons in eilkeep.save.v1, restored on reload |
| New run | resets to 60 |

Measured loop: 60 moons -> kill a hedge stalker -> 68; saved 68; reload -> 68.
A 65 s autoplay campaign ran the wallet from 60 to 108 with two human kills.

### Spawn Safety (Phase 9n)

RapierPhysics.isInsideStatic(x, y, z, radius) treats the player as a capsule
spanning eet .. feet + 1.7 m, ignores floor slabs entirely below the feet and
geometry above the head, and tests the remaining boxes against the XZ footprint
expanded by the capsule radius.

loadScene validates every spawn (checkpoint restore, transition, scripted QA
teleport) and falls back to the room's manifest spawn when the point is
occupied. Verified: hedge centre reports occupied, room spawn and open floor
report clear, and reloading a checkpoint saved inside the hedge lands the player
clear of geometry.

### Room-Wide Static Batching (Phase 9o)

src/core/MeshBatcher.ts is now the single batching authority:

| Function | Purpose |
|---|---|
| mergeStaticSubtrees(root, pattern) | merge visible static meshes under matching subtrees |
| atchStaticRoomMeshes(root, opts) | conservative whole-room batching with a dynamic-content skip regex |
| materialBatchKey(material) | deterministic key from visual props + texture UUIDs |
| 
ormalizeGeometryForMerge(geo, matrix) | de-interleave, non-indexed, strip skinning, fix winding |
| disposeObject3D(root) | dispose unique resources, respecting userData.sharedResource |

Budgets: 65,536 triangles per merged chunk, minimum 2 meshes to batch, and a
skip pattern covering enemies, NPCs, doors, exits, orbs, beams, levers,
pickups and shards, plus userData guards (dynamic, 
oBatch, interactive,

pcId, puzzleId, enemyId, doorId, isExit).

Measured room mesh counts after batching: S00 381 -> 217, OW1 136 -> 108,
GH1 188 -> 153, MZ1 201 -> 132, WR1 -> 105, JC1 -> 118, OW9 -> 122.


pm run validate:world now reports **P0=0 P1=0 P2=0 P3=15**.
Test surface: 135 vitest tests (14 files) + new Playwright 
ew_features.spec.ts
(6 tests) covering the gravity puzzle, Truth-Lens trail, orrery, glyphs and the
town economy.


---

## 14. Room-by-Room Story Engagement, Timed Events & Bespoke Visual Anchors (All 55 Rooms)

To ensure VEILKEEP plays as a living, reactive Victorian-gothic infiltration thriller rather than a sequence of static corridors, every single one of the **55 canonical rooms** in `world_manifest.json` is authored against a unified narrative, temporal, mechanical, and visual standard. Every room exists to advance the tragic triangle of **Kaelen Voss** (the Shadowhand thief caught in an 80-year time-dilated siege), **Lady Cynthia** (whose fractured consciousness is bound into the fortress mirrors), and **Archillusionist Vaelor** (the grieving architect who froze 14 mortal years into 80 subjective winters to stave off waking loss).

---

### 14.1 Design Pillar Framework — The 4-Question Room Engagement Standard

Before any room is considered content-complete, it must answer four interlocking design questions:

1. **Narrative Purpose (*Why does this room exist?*)**
   - Every room contributes a concrete piece of Kaelen, Cynthia, or Vaelor's tragedy: an eyewitness testimony, a mechanical proof of the 80-year time dilation (`5.714�—`), a shattered memory shard of Cynthia's music box, or a confrontation with a fortress inhabitant who has been rehearsing the same night for decades.
   - No room is pure "filler connective tissue"; even transitional spaces (`GH4`, `PB4`, `RS1`) reveal how the fortress breathes, repeats, or traps its denizens.

2. **Timed Unfolding Event Arc (*How does the room evolve while Kaelen lingers?*)**
   - Every room runs a deterministic 4-beat temporal director arc driven by `StoryEventDirector.ts`:
     - **Beat 1 — Arrival `[0–2s]`**: Establishing sensory hook (lighting breath, distant chime/steam hiss, focal silhouette highlight, brief atmospheric caption) that grounds Kaelen in the chamber's mood within two seconds of crossing the threshold.
     - **Beat 2 — Escalation / Environmental Shift `[6–12s]`**: If Kaelen stays to observe or explore, the fortress reacts—mirrors fog with handprints, pendulums drop out of phase, braziers flare violet, guards shift patrol cadence, or Cynthia's distant hum bleeds through the stonework. This shift visually and audibly signposts the room's core mechanic or secret.
     - **Beat 3 — Interactive Climax / Choice**: The active turning point triggered by player agency—solving a physical mechanism, holding the **Truth Lens (`Q`)** to expose concealed illusions, ringing the **Echo Bell**, executing a lethal duel or non-lethal Thief Tradecraft sabotage, spending **Moons**, or committing a **Conviction** choice (*Rationalism*, *Empathy*, or *Solipsism*).
     - **Beat 4 — Resolution / Aftermath State**: Persistent transformation of the room's lighting, focal hero prop state (awakened/stabilized/shattered), unlocked exit gates, chronicle entry (`+1 / 55`), and ambient revisiting state so returning later reflects Kaelen's impact on the keep.

3. **Sustained Gameplay Engagement (*What keeps the player actively playing?*)**
   - Every chamber pairs its narrative reveal with at least one tactile VEILKEEP gameplay loop: stealth & line-of-sight manipulation, stamina-governed melee/parry/i-frame combat, **Truth Lens (`Q`)** optical inspection, **Echo Bell** harmonic resonance, **Cold-Iron Nail** reality grounding, **Gravity Rotation / Chronomantic Rewind** traversal, multi-step spatial puzzles, **Moons** economy & preparation, or dialogue skill/conviction checks.

4. **Bespoke Visual Anchor (*What authored Blender GLB defines the room's silhouette?*)**
   - Every room is anchored by a distinct, grounded (`localMinY = 0.0`) Blender GLB hero centerpiece from `threejs/public/assets/models/props/` that reads immediately in both First-Person (`75° FOV`) and Classic Dimetric Isometric views, and animates or awakens directly in sync with the room's 4-beat story arc.

#### Canonical 16 Bespoke Blender Hero Prop Anchors (Phase 9 + Phase 12)

| Hero Prop GLB (`assets/models/props/`) | Origin Phase | Visual Silhouette & Material Identity | Runtime Awakening State (`StoryEventDirector`) | Primary Assigned Rooms |
| :--- | :---: | :--- | :--- | :--- |
| `orrery_armillary.glb` | Phase 9 | Multi-ring brass armillary sphere orbiting an emissive star core atop a carved stone plinth | Ring spin accelerates; planets align on phase solve; emissive star flares cyan/gold | `OW9`, `AT1`, `AT3`, `SAN1` |
| `jester_plinth.glb` | Phase 9 | 12-sided painted theatrical dais with gilt rim band, finial, and 5 orbiting `Jester_Orb_0..4` spheres | Orbs shift from erratic jitter to harmonic cascade; gilt finial pulses amber | `JC1`, `BQ1`, `CO3` |
| `waystone_runic.glb` | Phase 9 | Moss-cracked gothic standing stone etched with luminescent veil-sigils | Sigil grooves glow cyan under Truth Lens (`Q`) and lock bright gold when calibrated | `S00`, `OW1`, `MZ1`, `AG1` |
| `gravity_lever.glb` | Phase 9 | Stone pedestal, brass collar, angled lever arm, faceted gem grip, and compass rune ring | Lever throws `90°`, rune ring emissive spikes `0.35 → 1.8`, local chamber/anchor tilts | `RC1`, `RC9`, `RS1`, `RS2`, `RS3`, `RS4`, `RS5`, `RS6` |
| `chronos_hourglass.glb` | Phase 12 | Tall Victorian brass-and-obsidian hourglass with floating reverse-falling violet star-sand | Sand stream reverses upward during Escalation; freezes in golden stasis on Resolution | `CR1`, `HM1`, `SAN1` (secondary) |
| `maestro_harpsichord.glb` | Phase 12 | Lacquered ebony concert harpsichord with gilded lid struts, ivory keys, and glass-armonica resonators | Keys depress spectrally on Beat 2; lid resonators emit concentric harmonic gold rings on solve | `MS3`, `SQ1` |
| `belfry_pendulum.glb` | Phase 12 | Suspended wrought-iron tower pendulum with etched moon-phase bob and brass escapement arc | Swings out of sync at Beat 2 (`+15%` amplitude); locks to true resonant beat on chime solve | `BT1`, `GH4` |
| `warden_ledger_desk.glb` | Phase 12 | Heavy mahogany inquisitorial writing desk with brass lamp, iron-bound ledger, inkwell, and secret false drawer | Brass lamp flickers warm/cold; false bottom slides open to expose key/confession on Beat 3 | `GH1`, `PB1`, `PB3`, `WR1` |
| `alchemy_alembic.glb` | Phase 12 | Multi-bulb copper-and-borosilicate distillation rig with coiled condenser, glowing reagent flasks, and brass burner | Reagent fluid shifts volatile crimson → lunar crystal blue; steam plume calms on stabilization | `AL1`, `AL2`, `AL3` |
| `void_monolith.glb` | Phase 12 | Floating fractured obsidian obelisk ringed by shattered mirror slivers and violet phase-arcs | Slivers orbit faster and hum sub-bass on Beat 2; fracture lines seal or shatter into clear glass on Beat 3 | `VR1`, `VR2`, `VR3`, `GH2` |
| `trophy_pedestal.glb` | Phase 12 | Velvet-draped marble exhibition plinth with brass specimen plaque and crystalline reflection bell-jar | Specimen mirage ripples inside glass on Beat 2; jar clears to reveal hidden mechanism/truth on Beat 3 | `TR1`, `TR2`, `TR3`, `TR4` |
| `crypt_reliquary.glb` | Phase 12 | Carved gothic stone ossuary altar with wrought-iron grate, funerary candles, and resonance crystal chamber | Soul-fire candles flare jade-green; grate parts to expose Cynthia's echo relic on Beat 3 | `U1`, `U2`, `U3`, `U4` |
| `colosseum_brazier.glb` | Phase 12 | Massive tiered bronze arena fire-bowl on clawed iron legs with chained heat-shroud and radiant sigils | Flame leaps from smoldering ember to blinding solar flare; cools to steady cerulean fire on victory | `CO1`, `MH1` |
| `rooftop_windvane.glb` | Phase 12 | Tall verdigris-copper weathervane mast with cardinal compass arms, spinning anemometer cups, and aeolian flutes | Vane whips violently against storm gusts; snaps to magnetic north and whistles a harmonic chord when solved | `RG1`, `RG2`, `RG3`, `RG4` |
| `barracks_wartable.glb` | Phase 12 | Reinforced oak tactical sand-table inlaid with brass fortress relief map, miniature sentinel tokens, and pinned patrol orders | Patrol tokens slide across map corridors during Beat 2; secret postern route illuminates in amber on Beat 3 | `B1`, `GH3`, `PB2`, `PB4` |
| `constellation_table.glb` | Phase 12 | Circular inlaid slate-and-silver celestial chart table with rotating brass meridian rings and starlight projection lenses | Overhead star-beams drift across floor; lock into full Veil constellation lattice on alignment | `AT2` (plus `AT1`/`AT3` celestial network) |

---

### 14.2 All 55 Rooms Matrix & Wing Breakdowns

Every single one of the **55 canonical scenes** from `world_manifest.json` is detailed below across the **15 fortress wings**. Each entry specifies its **Room Purpose**, **Timed Event Timeline (Beats 1–4)**, **Core Gameplay Aspect & Story Alignment**, and **Bespoke Blender Hero Prop**.

---

#### Wing 1: Approach & Outer Wards (`S00`, `OW1`, `OW9`, `WR1`) — 4 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`S00`** — *The Approach & Sunken Courtyard* | Establishes Kaelen Voss's infiltration entry into the 80-year frozen keep and introduces the Veil Brambles guarding the outer gatehouse. | **B1 (0–2s):** Moonlight washes over wet cobblestones; distant tolling bell cues the night-loop clock.<br>**B2 (6–10s):** Veil Brambles pulse violet and release drifting spore-motes toward the optical beacon; water sluice ripples.<br>**B3 (Climax):** Clear `PUZ_S00_BRAMBLES` via optical beacon focus, Gutter-Alchemist sulfur burn, or high-AGI cliff trellis bypass.<br>**B4 (Aftermath):** Brambles wither into translucent ash; north barbican gate unseals to `OW1` and town postern to `WR1` unlocks once `ITEM_GATEHOUSE_KEY` is earned. | Multi-solution immersive-sim onboarding (origin check, optical puzzle, stealth terrain noise across stone/moss/water) establishing Kaelen's thief toolkit vs. Vaelor's living wards. | `waystone_runic.glb` *(paired with authored `s00_courtyard.glb` bramble arch)* |
| **`OW1`** — *Outer Wards Courtyard & Panopticon* | Central hub of the lower fortress where Vaelor's sweeping Panopticon eye proves the keep actively watches and catalogues every intruder. | **B1 (0–2s):** Sweeping golden searchlight cuts across weathered masonry; iron nails glinting near the wrecked supply cart catch the eye.<br>**B2 (7–11s):** Panopticon beam narrows and locks onto movement shadows; distant Risen Watchmen tighten patrol arcs.<br>**B3 (Climax):** Solve `PUZ_38_PANOPTICON_GAZE` (mirror-shield reflection, boiler soot fouling with `ITEM_BRASS_COG`, or Zephyr cloak drape), gather `ITEM_IRON_NAIL` & `SHARD_01_GATE`, and stealth-slip or duel outer guards.<br>**B4 (Aftermath):** Panopticon shutter jams open in harmless silver haze; central hub shortcuts (`GH1`, `B1`, `SQ1`, `OW9`, `JC1`) stabilize for safe backtracking. | Stealth timing, line-of-sight evasion, first Memory Shard (`SHARD_01_GATE`) recovery, and hub-routing discipline; introduces cold iron as the fortress's counter-illusion anchor. | `waystone_runic.glb` *(paired with `panopticon_beacon.glb`)* |
| **`OW9`** — *Orrery of Last Light* | High-perch observatory annex where the Watcher tracks the last real sunset from 14 mortal years ago, proving Vaelor's night loop is artificial. | **B1 (0–2s):** Brass armillary rings creak softly into view; the Watcher turns slowly from the terrace telescope.<br>**B2 (8–12s):** False-dawn glow flickers across the dome ceiling as the armillary drifts off true solstice; Watcher murmurs about the chair kept at Wayfarer's Rest.<br>**B3 (Climax):** Speak with the Watcher, align `PUZ_OW9_ORRERY` planetary arms, and claim `ITEM_ORRERY_LENS`.<br>**B4 (Aftermath):** Orrery rings flare cyan and lock into true celestial cadence; Watcher grants safe-passage insight connecting `OW9` to Steward Sterling in `WR1`. | Optical calibration puzzle, lore dialogue cross-linking (`OW9` ↔ `WR1`), and acquisition of `ITEM_ORRERY_LENS` needed to pierce upper-fortress illusions. | `orrery_armillary.glb` |
| **`WR1`** — *Wayfarer's Rest* | The lone grounded sanctuary outside the time-dilated nightmare—a quiet Victorian tavern-annex run by Steward Sterling where Kaelen rests, trades, and hears mortal rumors. | **B1 (0–2s):** Warm hearth amber replaces violet moon-fog; the relentless night-loop clock audibly pauses.<br>**B2 (6–10s):** Sterling wipes a ledger glass and remarks on the Shadowhand bounty and the blue flora rumor in the hedge maze.<br>**B3 (Climax):** Spend **Moons** on healing draughts (`25 moons`), fence recovered trinkets (`+15 moons`), rest (`STEWARD_HEAL` to 100 HP), or deliver the Watcher's rumor.<br>**B4 (Aftermath):** Ledger updates with current bounty/chronicle tallies; hearth burns steadier as Kaelen returns between deep-wing runs. | Economy hub (**Moons**), HP recovery, rumour-driven quest signposting (Truth Lens + Hedge Maze + Observatory Watcher), and emotional contrast between mortal warmth and Vaelor's frozen spire. | `warden_ledger_desk.glb` *(paired with `rest_fountain.glb`)* |

---

#### Wing 2: Gatehouse & Bastion (`GH1`, `GH2`, `GH3`, `GH4`, `B1`) — 5 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`GH1`** — *Gatehouse Exterior & Orin's Watch* | First major human tragedy: **Gatekeeper Orin** has stood the same watch for 80 subjective winters, terrified he is merely one of Vaelor's mirror-phantoms. | **B1 (0–2s):** Halberd iron scrapes flagstones; Orin's lantern swings defensively as Kaelen approaches the barbican post.<br>**B2 (6–10s):** Steam hisses from the jammed lift gate; Orin's shadow splits briefly into two silhouettes against the wall, triggering his identity spiral.<br>**B3 (Climax):** Resolve `SCENE_02_ORIN` by pressing `ITEM_IRON_NAIL` into his palm (Empathy/grounding), passing `STAT_CHA_9` persuasion, `STAT_STR_11` intimidation, or triggering `EVENT_ORIN_PANIC_STEAM_JAM` fail-forward.<br>**B4 (Aftermath):** Orin exhales in grounded relief, lowers the inner portcullis to `GH2`, and opens branching access toward `MZ1`, `GH4`, and `BT1`. | Branching CRPG dialogue checks, fail-forward design, and introduction of the central theme: cold iron proves who is real inside an illusionist's prison. | `warden_ledger_desk.glb` |
| **`GH2`** — *Gatehouse Mirror Lock Interior* | The optical security throat of the barbican where Vaelor first teaches Kaelen that mirrors in Veilkeep are mechanical locks—and thresholds. | **B1 (0–2s):** A violet beam fractures across dust motes inside the octagonal mirror chamber.<br>**B2 (7–11s):** Reflections in the beveled glass lag `0.4s` behind Kaelen's movement, whispering scraps of Captain Malakor's patrol warnings.<br>**B3 (Climax):** Solve `PUZ_GH2_MIRROR_LOCK` via 45°/90°/135° mirror rotation, `ITEM_IRON_NAIL` ground-fault short, or `ITEM_BRASS_COG` steam-piston bypass.<br>**B4 (Aftermath):** Beam snaps into white coherence; north gate retracts to `GH3`, and side corridors to `PB1` (Prison) and `RG1` (Rooftops) unbar. | Multi-path mechanical/optical puzzle rewarding observation, tool synergy, or stealth sabotage; unlocks three major mid-game fortress wings. | `void_monolith.glb` *(paired with authored `mirror_lock.glb`)* |
| **`GH3`** — *Captain's Landing & Bastion Overlook* | Climactic Gatehouse confrontation with **Brutus the Iron Cleaver (Barbican Captain)**, who remembers being haunted by a mirror wearing his own face. | **B1 (0–2s):** Heavy iron boots echo along the parapet; the suspended counterweight cage groans overhead in the wind.<br>**B2 (6–10s):** Brutus spots Kaelen, slams his oil-soaked halberd down, and calls the alcove bell—shifting lighting to molten forge-orange.<br>**B3 (Climax):** Resolve `ENC_GH3_CAPTAIN` via 3-phase stamina/parry/dodge duel (`MELEE_PARRY`) OR non-lethal Thief Tradecraft (`DROP_COUNTERWEIGHT_CAGE` / `STEALTH_PICKPOCKET_KEY`) for `+150` bonus XP.<br>**B4 (Aftermath):** Claim `ABILITY_WALL_LEAP` (*Shadow Mantle*) and `ITEM_GATEHOUSE_KEY`; war-table reveals routes into `HM1`, `VR1`, and `RS1`. | Flagship 3-phase boss fight with equal-reward non-lethal sabotage; grants core traversal brand `ABILITY_WALL_LEAP` and +40 Moons bounty. | `barracks_wartable.glb` |
| **`GH4`** — *Gatehouse Vent Ascent* | Claustrophobic vertical steam-shaft scratched with frantic graffiti claiming the fortress walls are hollow lungs breathing in unison. | **B1 (0–2s):** Pressurized steam rushes upward past iron baffles; distant rhythmic thumping reverberates like a giant heartbeat.<br>**B2 (6–10s):** Boiler pressure surges (`160 PSI` pulse), venting scalding steam bursts on a timed cadence that tests vertical footing.<br>**B3 (Climax):** Time `ABILITY_WALL_LEAP` / vent-grate climbs (`PUZZLE_VENT_ASCENT`; boosted `+30%` for `TRAIT_CLAUSTROPHILE`) and inspect the wall graffiti (`LORE_GH4`).<br>**B4 (Aftermath):** Upper damper locks open, silencing the scalding jets and establishing a permanent fast vertical link between `GH1` and `AT1`. | Vertical traversal timing, trait-reactive exploration (`TRAIT_CLAUSTROPHILE`), and uncanny horror establishing Veilkeep as a living clockwork organism. | `belfry_pendulum.glb` *(steam-damper pendulum regulator)* |
| **`B1`** — *Barracks Postern* | Off-duty garrison post where Quartermaster ledgers expose internal dissent—duplicated armory keys, confiscated cold iron, and borrowed chronomancy phials. | **B1 (0–2s):** Lanterns sway softly over snoring cots and stacked halberd racks; a brass tactical map sits unguarded at room center.<br>**B2 (7–12s):** A patrolling guard shifts rounds past the postern arch while a loose floorboard creaks near the quartermaster's inventory (`LORE_B1`).<br>**B3 (Climax):** Execute `PUZZLE_BARRACKS_RAID`—pickpocket or bypass garrison sentries, uncover the false-bottom armory intel on the war-table, and claim covert supplies.<br>**B4 (Aftermath):** Garrison patrol awareness drops along the postern corridor; branching paths to `TR1` (Trophy Hall) and `CR1` (Chronomantic Scriptorium) stand open. | Classic stealth infiltration & tactical patrol reading; connects mundane soldier logistics to the high-arcane conspiracies of the Chronomancy and Trophy wings. | `barracks_wartable.glb` *(paired with `barracks_bunk.glb` & `training_dummy.glb`)* |

---

#### Wing 3: Servants & Hearth (`SQ1`, `BQ1`, `JC1`) — 3 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`SQ1`** — *Servants Quarters* | Domestic underbelly where household staff hid diaries revealing that Vaelor's daughter Cynthia is still singing inside the mirrors—and where Mister Bartholomew Sterling maintains secret dumbwaiter passages. | **B1 (0–2s):** Kettle steam and faint, heartbreaking music-box notes drift from behind the hearth mantle.<br>**B2 (7–11s):** Spectral Dreamwalker silhouettes glide silently through the plaster wall without noticing Kaelen, leaving frost trails toward the hidden diary (`LORE_SQ1`).<br>**B3 (Climax):** Solve `PUZZLE_SERVANT_SECRET` via the dumbwaiter counterweight mechanism and read the servant's diary while evading or distracting domestic automatons.<br>**B4 (Aftermath):** Hidden pantry shaft unlocks straight down to `U1` (Undercrypt) and sideways to `MS3` (Music Conservatory), while `JC1` connects back through the service landing. | Stealth exploration, environmental storytelling, and key emotional revelation—shifting Kaelen's job from "heist for a gem" to "rescuing a trapped soul." | `maestro_harpsichord.glb` *(servant's parlor spinet variation)* |
| **`BQ1`** — *Banquet of Satiety* | An endless candlelit Victorian feast where hollow guests lift empty goblets every night, embodying Vaelor's delusion that ritual repetition can replace grief. | **B1 (0–2s):** Crystal stemware chimes in unison as golden chandeliers flare over a pristine, untouched banquet spread.<br>**B2 (6–10s):** Holding still reveals the feast flickering into gray ash and bone for half-second intervals; the *Tantalus Goblet* pulses cold violet at the head setting.<br>**B3 (Climax):** Solve `PUZZLE_FEAST_SATIETY` using the **Truth Lens (`Q`)** to separate real silver vessels from illusionary courses and seat the counterweight goblet without triggering phantom diners.<br>**B4 (Aftermath):** The illusory banquet dissolves cleanly into dignified dust; the gilt archway to `AG1` (Ancient Bough) unbars. | Truth Lens (`Q`) discernment puzzle + social/illusion contrast; exposes how Vaelor starves his household on beautiful lies. | `jester_plinth.glb` *(re-dressed as gilded centerpiece epergne dais)* |
| **`JC1`** — *Jester's Court* | A gilded miniature amphitheater annexed off the outer court where the Court Jester mocks Vaelor's obsession through riddles, juggling spheres, and stagecraft truths no lord dares speak. | **B1 (0–2s):** Velvet auditorium curtains rustle; five painted orbs lift smoothly into slow orbital cascade around the 12-sided plinth.<br>**B2 (6–10s):** Footlights snap from warm gold to theatrical crimson as the Jester's laughter echoes across the three `theatre_seat_row.glb` tiers, scrambling the glyph ring.<br>**B3 (Climax):** Converse with the Jester (`jester` dialogue tree) and solve `PUZ_JC1_GLYPHS` by matching the orbiting sphere cadence to the true theatrical mask glyph.<br>**B4 (Aftermath):** Footlights settle into warm applause-gold; Jester bows and yields a court secret + safe shortcut to `SQ1`. | Pattern recognition, comedic-tragic dialogue banter, and spatial glyph deduction anchored by the animated 5-orb plinth. | `jester_plinth.glb` *(paired with `theatre_seat_row.glb`)* |

---

#### Wing 4: Labyrinth & Mirrors (`HM1`, `MZ1`) — 2 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`HM1`** — *Halls of Mirrors* | The fortress's psychological fulcrum—a shimmering gallery of anamorphic mirrors where Cynthia's true reflection is buried beneath dozens of Vaelor's decoy memories. | **B1 (0–2s):** Dozens of tall silvered frames throw splintered moonlight across marble; the north portcullis stands barred ("REQUIRES TRUE MIRROR CLEANSED").<br>**B2 (7–12s):** Mirror hounds stir inside the glass; one frame bleeds golden star-sand backward while false reflections mimic Kaelen with a half-second delay.<br>**B3 (Climax):** Hold **Truth Lens (`Q`)** to expose false reflections, defeat or evade phantasmal hounds, and cleanse the True Mirror (`PUZZLE_TRUE_MIRROR`).<br>**B4 (Aftermath):** False frames frost harmlessly matte; the True Mirror beams silver clarity, retracting the north portcullis toward `BQ1` and opening the side fold into `RC1`. | Signature Truth Lens (`Q`) + stealth/combat climax; cleansing the True Mirror is a critical campaign keystone gating late-game mirror vaults (`U4`). | `chronos_hourglass.glb` |
| **`MZ1`** — *Arcane Hedge Maze* | A shifting 9�—9 topiary labyrinth outside the Gatehouse where two contradictory archival plaques (`LORE_MZ1_A`, `LORE_MZ1_B`) test whether Kaelen trusts rumor or optical evidence. | **B1 (0–2s):** Wet yew leaves rustle under chill mountain fog; the Seeker Plaque invites Kaelen toward the dark hedge throat.<br>**B2 (6–10s):** Distant hedge walls groan as if turning; faint blue bioluminescent motes rise along the hidden serpentine Wizard Trail.<br>**B3 (Climax):** Hold **Truth Lens (`Q`)** to illuminate the eight `MZ1Trail_*` footprints (`0.28–0.73` pulsing opacity), evade Bramble Stalkers, and attune the runic waystones (`PUZ_MZ1_WAYSTONES`).<br>**B4 (Aftermath):** The hedge's rotational illusion breaks; waystone runes burn steady cerulean, guiding Kaelen back to `GH1` with full labyrinth mastery. | Iconic **Truth Lens (`Q`)** navigation loop + stealth/combat pacing through dense sightline corridors; turns contradictory lore into playable visual proof. | `waystone_runic.glb` |

---

#### Wing 5: Ancient Bough & Sanctum (`AG1`, `MH1`, `SAN1`) — 3 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`AG1`** — *Ancient Bough* | A primordial star-lit tree grown straight through the upper masonry, tended by **Yggdra the Star-Weeper**, whose sap preserves the memory of the world before Vaelor's lockdown. | **B1 (0–2s):** Silver blossom petals drift downward across moss-laced flagstones; deep resonant harp-chords hum from the roots.<br>**B2 (7–11s):** Bioluminescent sap veins flare bright cyan along the canopy as Yggdra's weeping silhouette materializes beside the runic root-stone.<br>**B3 (Climax):** Complete `PUZZLE_ARBOREAL_WEAVE` and confront/commune in `ENC_AG1_YGGDRA` (non-human mythic trial testing agile dodge-rolls and arcane timing).<br>**B4 (Aftermath):** Claim `ABILITY_STARLIGHT_DASH`; the bough blooms warm gold and unseals the root-arch toward `MH1`. | Mythic boss/trial encounter awarding `ABILITY_STARLIGHT_DASH` (`C` key); links the fortress's ancient natural roots to the artificial illusion draped over them. | `waystone_runic.glb` |
| **`MH1`** — *Mother Hazel Hearth* | The eerie domestic sanctum of **Mother Hazel**, an ancient hearth-spirit who feeds on comfort and tries to lull Kaelen into surrendering his quest before the final door. | **B1 (0–2s):** Crackle of a roaring hearth fire and spiced tea aroma fill the timber-ribbed hall; Mother Hazel greets Kaelen by name.<br>**B2 (6–10s):** Shadows behind the hearth stretch into iron-cage bars as the embers shift from warm orange to hypnotic violet—revealing the Hospitality Gambit.<br>**B3 (Climax):** Navigate Hazel's dialogue (`hazel` tree), break `PUZZLE_HOSPITALITY_GAMBIT`, and endure `ENC_MH1_HAZEL` to claim `ITEM_HEARTH_EMBER`.<br>**B4 (Aftermath):** The hypnotic haze clears into clean forge-light; the twin final thresholds to `SAN1` (Vaelor's Sanctum) and `CO1` (Veil Colosseum) unseal. | Psychological temptation dialogue + mythic encounter (`ENC_MH1_HAZEL`); final emotional checkpoint testing Kaelen's resolve before facing Vaelor. | `colosseum_brazier.glb` *(massive hearth fire-cauldron)* |
| **`SAN1`** — *Sanctum of Vaelor* | The pinnacle obsidian observatory and throne of **Archillusionist Vaelor**, housing the floating **Heart of Mirrors** and the culmination of Cynthia's music-box restoration and Kaelen's Conviction arc. | **B1 (0–2s):** Cathedral silence; eight shattered mirror monoliths frame Vaelor standing beneath the suspended Heart of Mirrors.<br>**B2 (6–10s):** Vaelor speaks across the astral floor as the armillary/hourglass rings accelerate—splitting the chamber between 1900 mortal dawn and eternal violet midnight.<br>**B3 (Climax):** Multi-phase finale `ENC_SAN1_VAELOR` (Mirror Decoys → Chronomantic Slow-Domes → Shattered Veil + **Echo Bell** Aether Conduit dispel) culminating in the 4-ending Conviction choice (*Rationalism*, *Empathy*, *Solipsism*, or *Restored Music Box True Ending*).<br>**B4 (Aftermath):** Claim `ITEM_HEART_OF_MIRRORS`; the 80-year veil shatters or stabilizes per Kaelen's verdict, opening the dawn return portal to `S00`. | Climactic 3-phase boss fight synthesizing every mechanic (parry, i-frames, Truth Lens, Echo Bell, Starlight Dash, Mirror Phase) and resolving all 3 character arcs. | `orrery_armillary.glb` *(paired with `heart_of_mirrors_prop.glb` & `chronos_hourglass.glb`)* |

---

#### Wing 6: Colosseum & Theater (`CO1`, `CO3`) — 2 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`CO1`** — *The Veil Colosseum* | A sunken gladiatorial sand pit ringed by silent Dreamwalker spectators who are themselves mirrors—where Vaelor forces subjects to fight the physical shape of their own fear. | **B1 (0–2s):** Roar of phantom applause swells and dies instantly as Kaelen steps onto blood-dark sand; tiered arches glow with amber braziers.<br>**B2 (6–10s):** The central bronze brazier erupts skyward, summoning the **Major Captain of the Colosseum** and waking the arena's chained lion-trap hazards.<br>**B3 (Climax):** Defeat `ENC_CO1_MAJOR_CAPTAIN` (3-phase duel + heliostat/brazier blind or non-lethal counterweight/pickpocket sabotage) to earn `ITEM_ARENA_TOKEN`.<br>**B4 (Aftermath):** Phantom spectators shatter into harmless silver motes; the gilded stage doors into `CO3` (Crystal Theater) swing open. | High-intensity arena combat with tactical stamina/parry mastery, non-lethal sabotage option, and spectator-mirror lore (`LORE_CO1`). | `colosseum_brazier.glb` *(paired with `sundial_falsedawn.glb`)* |
| **`CO3`** — *Crystal Theater* | An opulent glass-mirrored opera hall presided over by **Duchess Seraphina Vane**, who stages endless tragic recitals to keep Cynthia's voice imprisoned in prismatic acoustics. | **B1 (0–2s):** Crystalline chandeliers tinkle softly; spotlight beams sweep an empty gilded stage.<br>**B2 (7–11s):** Prism curtains drop into place as Seraphina steps through a solid mirror frame, fracturing the stage into three simultaneous decoy silhouettes.<br>**B3 (Climax):** Break `PUZZLE_CRYSTAL_THEATER` stage optics and defeat or outmaneuver `ENC_CO3_SERAPHINA` (human boss with non-lethal stage-rigging sabotage) to claim `ABILITY_MIRROR_PHASE`.<br>**B4 (Aftermath):** Stage prisms chime in true major harmony; Seraphina bows out of the illusion, granting Kaelen the Mirror Phase brand (`U4` prerequisite) and a fast return to `S00`. | Boss encounter + acoustic/optical stage puzzle awarding the critical traversal/unlock brand `ABILITY_MIRROR_PHASE`. | `jester_plinth.glb` *(crystal-faceted theatrical dais)* |

---

#### Wing 7: Undercrypt (`U1`, `U2`, `U3`, `U4`) — 4 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`U1`** — *Undercrypt Entrance* | Threshold of the sealed catacombs built by devout monks who came to pray for Cynthia—and were entombed by Vaelor for discovering that "God is a broken reflection." | **B1 (0–2s):** Cold subterranean draft extinguishes overhead torch embers into pale jade soul-fire; prayer beads rattle faintly on the reliquary grate (`LORE_U1`).<br>**B2 (7–11s):** Spectral chanting rises from the recessed wall niches while a Crypt Skeleton Archer un-slumps along the far archway.<br>**B3 (Climax):** Sneak past or defeat the crypt sentry, inspect `LORE_U1`, and unlatch the stone reliquary seal blocking descent into `U2`.<br>**B4 (Aftermath):** Reliquary candles burn steady warm white; the catacomb descent to `U2` remains lit and cleared. | Atmospheric horror transition, stealth/ranged-parry skirmish, and theological reframing of Vaelor's hubris. | `crypt_reliquary.glb` |
| **`U2`** — *Monk Tombs* | Burial gallery of Brother Aldric and the sealed builders, whose epitaphs (`LORE_U2`) encode the harmonic sequence needed to pierce the deeper crypt. | **B1 (0–2s):** Water drips rhythmically into shallow sarcophagus channels; carved templar effigies cast elongated shadows.<br>**B2 (6–10s):** A Mourning Wraith (`floating: true`) drifts out from Brother Aldric's niche, illuminating carved verse numerals along three reliquary alcoves.<br>**B3 (Climax):** Solve `PUZZLE_MONK_TOMBS` by aligning the funerary urns/epitaph seals in Aldric's liturgical order while evading or banishing the Wraith.<br>**B4 (Aftermath):** The Wraith kneels and dissipates in gold dust; the heavy resonance vault to `U3` grinds open (and links upward from `TR4`). | Spatial epitaph deduction + floating spectral enemy encounter; deepens the human cost of Vaelor's fortress construction. | `crypt_reliquary.glb` |
| **`U3`** — *Echo Chamber* | A domed acoustic catacomb where sound echoes from the *future* rather than the past (`LORE_U3`), warning Kaelen in his own voice before he speaks. | **B1 (0–2s):** Complete acoustic stillness—every footstep answers back a fraction of a second *before* Kaelen's heel strikes stone.<br>**B2 (6–10s):** The central resonant mirror hums at rising pitch while future-echo whispers warn Kaelen of Vaelor's sanctum trap; lectern `LORE_U3` glows off-axis at `(-3.0, 1.2)`.<br>**B3 (Climax):** Approach the central reliquary bell altar and strike **"Resonate the Echo Bell"** (`PUZZLE_ECHO_CHAMBER`).<br>**B4 (Aftermath):** The resonant mirror shatters cleanly (`visible = false`), bell harmonic fades into serene silence, checkpoint saves, and the vault path to `U4` opens. | Signature **Echo Bell** harmonic interaction; verified core campaign beat bridging the Undercrypt to the Secret Vault. | `crypt_reliquary.glb` *(paired with `acoustic_crystal.glb`)* |
| **`U4`** — *Secret Vault* | Vaelor's deepest buried admission (`LORE_U4`): Cynthia is not *inside* the mirrors—Cynthia *is* the mirrors, and waking from the dream means letting go. | **B1 (0–2s):** Mirror-plated vault door reflects an empty chamber—showing Kaelen standing alone even when shadows move behind him.<br>**B2 (7–11s):** Vault glyphs pulse crimson if `ABILITY_MIRROR_PHASE` is absent, or ripple liquid silver once Seraphina's brand is held.<br>**B3 (Climax):** Phase through the sealed mirror bulkhead (`PUZZLE_MIRROR_VAULT` requiring `ABILITY_MIRROR_PHASE`) to unlock the inner reliquary and recover `SHARD_07_CRYPT`.<br>**B4 (Aftermath):** Reliquary opens in brilliant lunar white; the secret subterranean stairwell unlocks directly back to `S00` for endgame staging. | Metroidvania ability-gated payoff (`ABILITY_MIRROR_PHASE`) delivering the deepest story revelation and final crypt memory shard (`SHARD_07_CRYPT`). | `crypt_reliquary.glb` *(paired with `treasury_dial_vault.glb`)* |

---

#### Wing 8: Trophy Hall (`TR1`, `TR2`, `TR3`, `TR4`) — 4 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`TR1`** — *Trophy Hall Entrance* | Grand exhibition foyer displaying Vaelor's "hunted" oddities, introducing the Curator's obsession with pinning living illusions behind velvet ropes and brass tags. | **B1 (0–2s):** Velvet stanchions and spotlighted plinths line a polished marble gallery; brass specimen tags glint under warm gallery sconces.<br>**B2 (6–10s):** The specimen inside the central glass bell-jar shifts silhouette whenever Kaelen turns his camera away, emitting a faint metallic scrape.<br>**B3 (Climax):** Inspect the exhibition plaques with **Truth Lens (`Q`)** to expose which mounted trophy hides the disarm latch for the gallery security grate.<br>**B4 (Aftermath):** Exhibition lights dim to museum-night indigo; the gilded arch into `TR2` (Beast Row) unlatches. | Optical observation + environmental irony ("the fortress collects illusions like big-game taxidermy"); clean pacing shift off the Barracks (`B1`). | `trophy_pedestal.glb` *(paired with `heraldic_shield_mount.glb`)* |
| **`TR2`** — *Beast Row* | Corridor of Void-captured "beasts" (`LORE_TR2`) that have no physical bodies—only reflected shapes mirroring the viewer's own fear. | **B1 (0–2s):** Six towering display pedestals cast bestial shadows twice the size of the specimens inside.<br>**B2 (7–11s):** Specimen 7's reflection ripples outward onto the marble floor, spawning a stalker mirage that prowls between plinths.<br>**B3 (Climax):** Outflank or shatter the phantasmal beast with `Aether Pulse` / heavy poise strike, then examine the Beast Handler's Field Notes (`LORE_TR2`).<br>**B4 (Aftermath):** The aggressive reflections collapse back into harmless glass; the inner exhibition archway opens to `TR3`. | Combat-plus-positioning skirmish where plinths provide cover against mirage lunges; builds lore anticipation for the Colosseum and Void Realm. | `trophy_pedestal.glb` |
| **`TR3`** — *The Slain Beast* | Centerpiece gallery displaying Specimen 7—the "Slain" Colosseum Beast whose tag (`LORE_TR3`) admits it was never killed, only *unmade* when its mirror broke. | **B1 (0–2s):** A single towering pedestal occupies a sunken octagon; shards of silvered glass crunch quietly underfoot.<br>**B2 (6–10s):** The shattered bell-jar reforms itself in reverse-time shimmer, projecting the Hunter's Lie riddle across the gallery walls.<br>**B3 (Climax):** Solve `PUZZLE_HUNTERS_LIE` by aligning the specimen's shadow angle with cold iron / Truth Lens to unmake the decoy trophy and expose the hidden mechanism behind the chimera.<br>**B4 (Aftermath):** Specimen 7 dissolves permanently into clear air, revealing the Curator's private passage into `TR4`. | Multi-angle shadow/reflection puzzle (`PUZZLE_HUNTERS_LIE`) tying side-quest *S8: The Hunter's Lie* directly to the fortress's mirror metaphysics. | `trophy_pedestal.glb` |
| **`TR4`** — *Curator's Alcove* | Private study where the Curator logged 47 trophies—only to realize Trophy #48 is a mirror showing himself cataloguing the mirror (`LORE_TR4`). | **B1 (0–2s):** Quiet ticking of a pocket watch; a neat wooden desk sits facing a full-length antique mirror draped in half-drawn velvet.<br>**B2 (7–11s):** The reflection in the 48th trophy keeps writing with a quill even though the desk chair is empty, gesturing subtly toward a loose floor flagstone.<br>**B3 (Climax):** Read `LORE_TR4`, weigh a **Conviction** response (shatter the 48th mirror for *Rationalism* or drape it respectfully for *Empathy*), and claim the Curator's concealed vault key/hunter cloak.<br>**B4 (Aftermath):** The secret crypt drop behind the alcove unseals, providing an atmospheric shortcut directly into `U2` (Monk Tombs). | Moral Conviction micro-choice, reward cache discovery, and interconnected Metroidvania shortcut looping Trophy Hall back into Undercrypt. | `trophy_pedestal.glb` *(paired with `reliquary_shadowbox.glb`)* |

---

#### Wing 9: Astronomy Wing (`AT1`, `AT2`, `AT3`) — 3 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`AT1`** — *Star Chamber* | Astromancer Zephyra's domed observatory (`LORE_AT1`), where she discovered the "Constellation of the Veil" is actually an architectural blueprint of Veilkeep itself. | **B1 (0–2s):** Starlight filters down through an open brass oculus; silver ink glitters across Zephyra's unrolled star chart.<br>**B2 (6–10s):** The overhead dome rotates with a slow clockwork rumble, sweeping three focused star-beams across the chamber floor during Phase 3 Midnight cadence.<br>**B3 (Climax):** Solve `PUZZLE_STAR_MAP` by matching the armillary lens azimuth to Zephyra's chart notes (enhanced with `ITEM_ORRERY_LENS`) while dodging/parrying a Scholar Specter.<br>**B4 (Aftermath):** The star-beams converge on the north transit lens, unlocking the illuminated threshold to `AT2`. | Celestial optical alignment puzzle + aerial specter encounter; links the fortress's floorplan to cosmic timekeeping. | `orrery_armillary.glb` |
| **`AT2`** — *Constellation Floor* | Vast slate chamber inlaid with silver constellations (`LORE_AT2`) where each star corresponds to a room and each silver line to a hidden door. | **B1 (0–2s):** Silver floor inlays softly ignite beneath Kaelen's boots like stepping across an inverted night sky.<br>**B2 (7–11s):** Overhead zenith markers drift slowly across the slate; stepping on misaligned false stars triggers a brief arcane shockwave pushback.<br>**B3 (Climax):** Solve `PUZZLE_CONSTELLATION` at the central celestial table by stepping the true Veil constellation sequence when its guiding star crosses zenith.<br>**B4 (Aftermath):** All silver lines lock into luminous gold, sliding back the false masonry panel into `AT3` (Hidden Room). | Floor-spatial sequence puzzle synced to overhead celestial cueing; directly tests spatial memory and Truth Lens inspection of false stars. | `constellation_table.glb` |
| **`AT3`** — *Hidden Room* | Vaelor's secret astrometric vault (`LORE_AT3`) revealing that the true Sanctum lies mirrored beneath the courtyard fountain—sealed in starlight. | **B1 (0–2s):** Dust-mote silence in a forgotten triangular sanctum; a miniature silver model of the entire fortress hovers gently above an armillary plinth.<br>**B2 (6–10s):** Projected starlight draws a glowing meridian thread from the miniature spire straight down into the S00 courtyard fountain.<br>**B3 (Climax):** Inspect `LORE_AT3`, calibrate the hidden astrometric cipher to log the Sanctum vulnerability bonus, and claim a starlight shard/reagent cache.<br>**B4 (Aftermath):** Secret spiral descent unseals directly back to `S00`, giving Kaelen full architectural omniscience over the keep's layout. | High-payoff lore revelation + permanent strategic shortcut back to `S00` + boss-intel bonus for `SAN1`. | `orrery_armillary.glb` |

---

#### Wing 10: Alchemy Wing (`AL1`, `AL2`, `AL3`) — 3 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`AL1`** — *Lab* | Master Alchemist Vex's scorched workshop (`LORE_AL1`), where he experimented with starlight reagents that crystallize under moonlight yet detonate in sunlight. | **B1 (0–2s):** Acrid ozone and sulfur hang in the air; coiled copper condensers bubble with erratic crimson light.<br>**B2 (6–10s):** Sunlight-imitation prism leaks widen across the workbench—heating the unstable alembic toward critical flashpoint every 8 seconds.<br>**B3 (Climax):** Time valve vents and shutter the false-sun beam (`PUZZLE_UNSTABLE_FORMULA` Stage 1; Gutter-Alchemist origin gains shortcut calibration) while reading `LORE_AL1`.<br>**B4 (Aftermath):** Alembic stabilizes to calm lunar blue; blast doors to `AL2` (Storage) unlock safely without singeing Kaelen. | Timed environmental hazard management + Origin-reactive alchemy gameplay (`ORIGIN_ALCHEMIST`); cross-references Rooftop Gardens starlight pepper catalyst. | `alchemy_alembic.glb` |
| **`AL2`** — *Storage* | Volatile reagent vault (`LORE_AL2`) holding sulfur, starlight extract, a Cracked Pocket Watch from Master Vane, and a borrowed Tachyon Phial—marked by the blast scar of a missing east wall. | **B1 (0–2s):** Clinking glass shelves rattle softly from boiler vibrations; caution placards warn against open flames near the sulfur racks.<br>**B2 (7–11s):** A stray spark arcs across the east breach, igniting a crawling fuse-trail of spilled reagent dust toward the central distillation cask.<br>**B3 (Climax):** Extinguish or redirect the reagent trail using cold-iron grounding or sluice-water before detonation, then loot the stabilized reagent flasks and inspect `LORE_AL2`.<br>**B4 (Aftermath):** Fire hazard neutralized; reinforced apothecary vault door slides open into `AL3` (Vex Office). | Urgency-driven timed mitigation challenge + rich resource looting linking Master Vane's clockwork watch and Chronomancy phials into one web. | `alchemy_alembic.glb` |
| **`AL3`** — *Vex Office* | Vex's final sanctuary (`LORE_AL3`), containing his chilling theorem: the unstable formula is not a weapon—it is a key, because the fortress itself *is* the unstable formula. | **B1 (0–2s):** Parchments flutter around a quiet distillation desk; an iridescent crystal phial levitates gently inside the brass condenser ring.<br>**B2 (6–10s):** As Kaelen reads `LORE_AL3`, the room's walls briefly turn translucent like blown glass, pulsing in time with the alembic's boil.<br>**B3 (Climax):** Synthesize the stabilized Catalyst Key (`PUZZLE_UNSTABLE_FORMULA` finale) and make a Conviction choice: stabilize the reagent (*Rationalism*—anti-illusion ward) or overcharge it (*Solipsism*—high-damage alchemical burst).<br>**B4 (Aftermath):** Alembic seals in crystalline gold; a concealed apothecary drop-chute returns Kaelen straight to `S00`. | Crafting/Conviction climax rewarding a build-defining tactical consumable/buff and unlocking a fast exit to the courtyard. | `alchemy_alembic.glb` |

---

#### Wing 11: Prison Block (`PB1`, `PB2`, `PB3`, `PB4`) — 4 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`PB1`** — *Cell Row* | Grim tiered cellblock where dissenters and mirror-touched prisoners were isolated behind starlight siphons—especially the infamous Cell 7. | **B1 (0–2s):** Iron bars groan under damp chill; distant soft singing drifts down the corridor from Cell 7.<br>**B2 (6–10s):** Cell locks rattle rhythmically while a patrol shadow sweeps the upper catwalk; holding still lets Kaelen hear the singing shift into Cynthia's melody.<br>**B3 (Climax):** Stealth past cell-row sentries, manipulate the cell lever bank to free or question a lucid inmate, and unlock the security choke into `PB2`.<br>**B4 (Aftermath):** Cellblock spotlights dim to muted amber; liberated prisoner slips Kaelen a guard-pattern tip for Castellan Dredge. | Stealth infiltration, light-and-sound discipline, and eerie foreshadowing of the Standing Orders in `PB2`. | `warden_ledger_desk.glb` *(paired with `prison_lever_bank.glb` & `iron_maiden.glb`)* |
| **`PB2`** — *Guard Post* | Fortified watchhouse of **Castellan Dredge the Iron Gaoler** (`ENC_PB2_DREDGE`), governed by six terrifying Standing Orders (`LORE_PB2`) about the singing that has not stopped for 300 years. | **B1 (0–2s):** Heavy chain keys jingle beside the tactical lock-map; Standing Orders are nailed straight into the oak beam.<br>**B2 (7–11s):** The singing abruptly *stops*—triggering Order #5 as Dredge's iron lantern snaps alert and sweeps the choke point.<br>**B3 (Climax):** Defeat `ENC_PB2_DREDGE` in disciplined parry/poise combat OR execute a non-lethal Thief Tradecraft takedown/pickpocket to claim `ITEM_PRISON_KEYRING`.<br>**B4 (Aftermath):** The singing resumes softly; `ITEM_PRISON_KEYRING` unlocks the heavy armored bulkhead into `PB3` (Warden Office). | High-stakes human mini-boss encounter with full non-lethal parity; tension-driven audio Beat 2 ("the singing stops") directly echoes written lore. | `barracks_wartable.glb` *(paired with `torture_rack.glb`)* |
| **`PB3`** — *Warden Office* | Seat of the centuries-trapped Warden (`LORE_PB3`), whose locked drawer hides the confession that Vaelor did not crystallize Cynthia—he crystallized himself. | **B1 (0–2s):** Rain taps softly against barred clerestory glass; a single green-shaded brass desk lamp illuminates stacks of century-old intake ledgers.<br>**B2 (6–10s):** The mirror behind the Warden's desk clouds over with frost, tracing the outline of Cynthia's music box over the locked drawer seam.<br>**B3 (Climax):** Unlock the Warden's desk using `ITEM_PRISON_KEYRING` (or Master Lockpick / Gutter-Alchemist acid), read `LORE_PB3`, and trigger the hidden release behind the hearth.<br>**B4 (Aftermath):** Desk lamp settles to warm gold; the brick-concealed hatchway into `PB4` (Escape Tunnel) swings open. | Investigative payoff + lockpicking/key progression delivering one of the campaign's sharpest narrative twists. | `warden_ledger_desk.glb` |
| **`PB4`** — *Escape Tunnel* | A hand-dug smuggler's burrow (`LORE_PB4`) carved by a prisoner 200 years ago who reached the outside world—and voluntarily crawled back into his cell because "outside felt like the dream." | **B1 (0–2s):** Damp earth and braced oak timbers close in; charcoal tunnel markings map the route back to the outer cliffs.<br>**B2 (6–10s):** Structural timbers creak and dust cascades from the ceiling as the fortress tries to fold the tunnel inward (`PUZZLE_PRISON_ESCAPE`).<br>**B3 (Climax):** Drive `ITEM_IRON_NAIL` into the load-bearing keystone or dash through the collapsing timber braces (`ABILITY_STARLIGHT_DASH` / sprint timing) before the illusory cave-in seals.<br>**B4 (Aftermath):** Tunnel braces lock permanently solid in cold-iron stasis, creating a clean clandestine shortcut straight to `S00`. | Kinetic escape sequence testing sprint/dash timing or cold-iron grounding; haunting psychological cap to the Prison Block. | `barracks_wartable.glb` *(concealed smuggler's escape-plan table)* |

---

#### Wing 12: Rooftop Gardens (`RG1`, `RG2`, `RG3`, `RG4`) — 4 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`RG1`** — *Terrace* | High alpine botanical terrace overlooking the mountain abyss—home to bioluminescent starlight flora, belief flowers, and the starlight pepper sought by Alchemist Vex. | **B1 (0–2s):** Brisk mountain gale sweeps moonlight across rain-slicked slate and glowing lily beds; copper weathervane creaks overhead.<br>**B2 (6–10s):** A squall gust bends the anemometer cups to full spin while a Tempest Harpy (`floating: true`) circles above the parapet.<br>**B3 (Climax):** Evade or down the Harpy, harvest starlight flora catalyst, and open the water-sluice latch feeding the rooftop wind baffles.<br>**B4 (Aftermath):** Terrace mist clears into crisp indigo night; stone walkways to `RG2` (Wind Maze) dry and open. | High-altitude open-air visual contrast, aerial enemy engagement, and botanical cross-link to the Alchemy Wing (`AL1`). | `rooftop_windvane.glb` *(paired with `garden_water_sluice.glb`)* |
| **`RG2`** — *Wind Maze* | Acoustic stone-baffle labyrinth (`LORE_RG2`) where every gust is a spoken word and every silence a sentence telling Kaelen to wake up. | **B1 (0–2s):** Whistling wind-chimes ring across slotted parapet walls; wind-stream ribbons visibly trace gale vectors.<br>**B2 (6–10s):** Crosswind direction shifts 90° on an 8-second cycle, pushing Kaelen off open tiles unless sheltered behind stone baffles.<br>**B3 (Climax):** Rotate the copper vane baffles to solve `PUZZLE_WIND_SECRET` / `PUZZLE_AEOLIAN_CHIME`, reading the carved wind-message (`LORE_RG2`).<br>**B4 (Aftermath):** Gales harmonize into a steady upward thermal draft; the storm gate onto `RG3` (Glider Launch) unbars. | Environmental wind-vector puzzle + directional movement timing; transforms raw weather into audible story prose. | `rooftop_windvane.glb` |
| **`RG3`** — *Glider Launch* | Precarious cliffside timber launch deck (`LORE_RG3`) whose inscriptions warn that the glider does not move Kaelen across the sky—it reflects the world beneath him. | **B1 (0–2s):** Canvas wing-frame snaps loudly in the thermal updraft; clouds drift *below* the stone parapet.<br>**B2 (7–11s):** Thermal gusts peak into glowing silver ribbons while a Clockwork Sentinel steps out to guard the launch release winch.<br>**B3 (Climax):** Defeat or stealth-sabotage the Sentinel, align the windvane pitch to the thermal updraft, and trigger the Glider Launch transition.<br>**B4 (Aftermath):** Launch rail locks in glowing brass alignment; Kaelen glides effortlessly across the spire gap to `RG4`. | High-drama kinetic set-piece combining combat/stealth clearance with wind-alignment timing; verified endpoint of Phase 3 full-campaign autoplay routing. | `rooftop_windvane.glb` |
| **`RG4`** — *Vista Point* | Vertiginous crown parapet (`LORE_RG4`) overlooking the entire fortress—courtyard, gatehouse, spire, and gardens—where the inscription reminds Kaelen that he is everywhere and nowhere in the mirror. | **B1 (0–2s):** Sweeping panoramic vista of moonlit spires opens before Kaelen; wind drops to breathless alpine quiet.<br>**B2 (6–10s):** Looking out across the vista, a faint silver reflection of Kaelen's own silhouette appears standing far below in `S00`.<br>**B3 (Climax):** Inspect `LORE_RG4`, attune the summit weathervane to clear the upper-spire storm haze (granting permanent visibility/map reveal), and claim a high-altitude cache.<br>**B4 (Aftermath):** Summit beacon shines clear across the skyline; the vertigo zipline/stair descent opens directly back to `S00`. | Contemplative emotional breather & panoramic landmark reward reinforcing Veilkeep's spatial cohesion and mirror motif. | `rooftop_windvane.glb` |

---

#### Wing 13: Void Realm (`VR1`, `VR2`, `VR3`) — 3 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`VR1`** — *Threshold* | The seam beyond physical stonework where a Dreamwalker walked straight through a wall (`LORE_VR1`) and realized the fortress is a shared dream, not Vaelor's alone. | **B1 (0–2s):** Masonry walls dissolve at their upper cornices into starless indigo void; floating obsidian shards hum in low sub-bass.<br>**B2 (6–10s):** Gravity mist pulls upward along the monolith while flickering doorway outlines blink in and out of existence.<br>**B3 (Climax):** Anchor reality with **Truth Lens (`Q`)** or `ITEM_IRON_NAIL` to solidify the true obsidian bridge tiles and inspect `LORE_VR1`.<br>**B4 (Aftermath):** The monolith's violet fractures calm to steady amethyst; the stabilized void bridge spans safely into `VR2`. | Surreal tone shift + Truth Lens platforming/pathfinding; challenges Kaelen's assumption that Vaelor is the sole dreamer. | `void_monolith.glb` |
| **`VR2`** — *Dream Logic Room* | Non-Euclidean surreal chamber (`LORE_VR2`) where up is down, left is right, and the door you enter is never the door you leave through. | **B1 (0–2s):** Inverted chandeliers hang upward from floor tiles; mirrored arches reflect rooms that do not match the cardinal compass.<br>**B2 (7–11s):** Every 9 seconds a soft dream-bell tolls and two archway destinations swap sigils unless pinned by Kaelen's observation.<br>**B3 (Climax):** Solve `PUZZLE_DREAM_DESCENT` Stage 1 by reading `LORE_VR2`, holding **Truth Lens (`Q`)** to expose the single non-swapping lucid portal, and stepping through on the true beat.<br>**B4 (Aftermath):** Dream-bell stasis locks the room's geometry; the true portal opens straight into `VR3` (The Core). | Pure lateral-thinking / perception puzzle rewarding patience and optical scrutiny over brute force. | `void_monolith.glb` |
| **`VR3`** — *The Core* | The existential abyss at the heart of the Void (`LORE_VR3`)—which turns out not to be emptiness at all, but a stark mirror reflecting the dreamer waking up. | **B1 (0–2s):** Vast floating obsidian platform suspended over infinite starlight; the Void Monolith pulses like a slow dark heart.<br>**B2 (6–10s):** Reflections of Kaelen's past choices erupt from the monolith as **The Dream Descent** (`ENC_VR3_DREAM_DESCENT`), darkening the perimeter with mirror shockwaves.<br>**B3 (Climax):** Survive and resolve `ENC_VR3_DREAM_DESCENT` (non-human spectral/illusion boss requiring i-frame dodge-rolls, Truth Lens clone spotting, and Echo Bell disruption) to claim `ITEM_DREAM_EMBER`.<br>**B4 (Aftermath):** The Void Core clears into tranquil glass; `LORE_VR3` unlocks and a radiant wake-portal returns Kaelen directly to `S00`. | Endgame surreal boss confrontation awarding `ITEM_DREAM_EMBER` and deepening the metaphysical stakes before `SAN1`. | `void_monolith.glb` |

---

#### Wing 14: Relativity Cloister (`RC1`, `RC9`, `RS1`, `RS2`, `RS3`, `RS4`, `RS5`, `RS6`) — 8 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`RC1`** — *Relativity Cloister* | Grand Escheresque hub (`LORE_RC1`) where Architect Escher's notes explain that gravity is merely a social convention—and that Iron Nails anchor which surface counts as "down." | **B1 (0–2s):** Upside-down arches and sideways lanterns frame an impossible cloister; Escher's pinned page flutters gently from an inverted column.<br>**B2 (6–10s):** Dust motes drift sideways toward the east wall as the central gravity lever hums, testing Kaelen's spatial footing.<br>**B3 (Climax):** Complete `PUZZLE_RELATIVITY_ANCHOR` by driving `ITEM_IRON_NAIL` or throwing the brass gravity lever to lock the hub plane, opening transitions to `RC9`, `HM1`, and `S00`.<br>**B4 (Aftermath):** Compass rune ring locks gold; the cloister serves as a stable anchor hub for all perspective puzzles. | Introduces VEILKEEP's signature Escher gravity-convention ruleset and Iron Nail anchoring mechanic. | `gravity_lever.glb` |
| **`RC9`** — *Tumbling Chamber* | Annexed rotational puzzle cell where four compass-wall gravity levers turn the entire chamber around a luminous central anchor (`PUZ_RC9_GRAVITY`). | **B1 (0–2s):** Four brass gravity levers stand at N/S/E/W perimeter walls facing the hovering `RC9_GravityAnchor`.<br>**B2 (6–10s):** The central anchor begins a slow pendular sway while faint compass chimes call out the unaligned cardinal lever.<br>**B3 (Climax):** Solve `PUZ_RC9_GRAVITY` via `ROTATE_TO_CEILING`, `IRON_NAIL_ANCHOR`, or `VEIL_SIGHT_FLOOR`—easing `RC9_GravityAnchor` to a full `90°` tilt at `2.2 rad/s` (`emissive 0.35 → 1.8`).<br>**B4 (Aftermath):** The room locks permanently at its dramatic rotated angle, awarding a relativity chronicle mark and clear return to `RC1`. | Verified interactive multi-solution spatial rotation puzzle with crisp visual feedback (`90°` eased tilt + emissive surge). | `gravity_lever.glb` *(4 compass levers framing `RC9_GravityAnchor`)* |
| **`RS1`** — *Entry Landing* | First threshold of the six-chamber Escher progression off `GH3`, showing how Dreamwalkers casually stroll along vertical balustrades while mortals cling to flat stone. | **B1 (0–2s):** Twin inverted stairwells soar past one another in warm limestone twilight.<br>**B2 (6–10s):** A non-hostile Dreamwalker walks calmly across the ceiling balustrade overhead, dropping a glowing perspective chalk-mark beside the lever.<br>**B3 (Climax):** Pull the entry `gravity_lever.glb` to align the upper threshold bridge and step safely onto `RS2`.<br>**B4 (Aftermath):** Bridge rune locks warm amber; Kaelen commits to the first chosen floor plane. | Gentle mechanical onboarding into the `RS1`–`RS6` perspective gauntlet without punishing failure. | `gravity_lever.glb` |
| **`RS2`** — *Double-Sided Stair* | Iconic Escher dual-surface staircase where the underside of one flight is simultaneously the walkway of the next (`PUZZLE_RELATIVITY_STAIRS`). | **B1 (0–2s):** Footsteps echo from *beneath* the stone risers as if someone walks upside down under Kaelen's soles.<br>**B2 (7–11s):** Spectral lantern-light slides underneath the stair underside, revealing a hidden brass counterweight lever mounted inverted.<br>**B3 (Climax):** Solve `PUZZLE_RELATIVITY_STAIRS` by throwing the paired gravity levers in alternating sequence to flip the staircase landing into reach.<br>**B4 (Aftermath):** Both stair faces lock into navigable alignment, unsealing the angled gallery into `RS3`. | Two-stage spatial lever choreography teaching players to read upside-down architecture as navigable space. | `gravity_lever.glb` |
| **`RS3`** — *Wall-Floor Gallery* | Portrait gallery hung on what becomes the floor—forcing Kaelen to walk across framed paintings of Vaelor's court while chandeliers jut horizontally from the walls. | **B1 (0–2s):** Horizontal iron chandeliers extend like spears from vertical walls; portraits of Cynthia and Vaelor gaze straight up from beneath Kaelen's feet.<br>**B2 (6–10s):** Painted eyes track Kaelen's stride while a patrol sentinel marches perpendicular along the left wall-plane.<br>**B3 (Climax):** Use stealth timing across perpendicular sightlines (or flip the gallery lever to drop the guard off-plane) to unlock the exit into `RS4`.<br>**B4 (Aftermath):** Portraits settle into peaceful stillness; horizontal sconces burn golden toward the Perspective Hub. | Clever perpendicular-stealth encounter + haunting visual storytelling (walking across Vaelor's family portraits). | `gravity_lever.glb` |
| **`RS4`** — *Perspective Hub* | Three-axis nexus where North, East, and Zenith planes intersect—testing whether Kaelen can synthesize every gravity rule learned across `RS1`–`RS3`. | **B1 (0–2s):** Three distinct gravity vectors hum in harmonic dissonance around a faceted compass hub.<br>**B2 (7–12s):** Floating lantern orbs orbit in three orthogonal loops; one loop slows whenever Kaelen aims the **Truth Lens (`Q`)** along the true horizon.<br>**B3 (Climax):** Synchronize the hub's gravity lever with the Truth Lens horizon line to merge the fractured stair segments into a single walkable causeway to `RS5`.<br>**B4 (Aftermath):** Dissonant hum resolves into a clear fifth chord; the sunlit conservatory arch into `RS5` unlocks. | Synthesis puzzle combining Truth Lens optical inspection with Relativity lever calibration. | `gravity_lever.glb` |
| **`RS5`** — *Window Garden* | Sun-dappled Escher courtyard where ivy grows horizontally out of stained-glass casements and water trickles sideways across stone sills. | **B1 (0–2s):** Birds chirp softly from impossible sideways cypress trees; golden shafts of afternoon memory pierce the violet sky.<br>**B2 (6–10s):** Sideways rainwater pools against a tall window casement, shimmering like a vertical pond that reflects a dining table beyond.<br>**B3 (Climax):** Throw the garden lever to tilt the casement basin flat, bridging the ivy terrace to the final door into `RS6`.<br>**B4 (Aftermath):** The garden exhales a rare moment of uncorrupted beauty—Cynthia's favorite pre-lockdown afternoon preserved in miniature. | Atmospheric palette cleanser and poetic lead-in to the cloister's philosophical finale in `RS6`. | `gravity_lever.glb` |
| **`RS6`** — *The Dining Table* | Quiet culmination of the Relativity Wing (`LORE_RS6`)—the one place where all perspectives agree, where a silent Dreamwalker has waited 300 years for someone to sit across from him. | **B1 (0–2s):** A long oak dining table sits perfectly level in a serene stone hall; two chairs face each other across untouched silver settings.<br>**B2 (6–10s):** The eternally seated Diner turns his head gently toward Kaelen and slides a glowing crystalline **Perspective Lens** across the tablecloth.<br>**B3 (Climax):** Choose to sit and share the silent meal (*Empathy* conviction—peaceful gift of `LORE_RS6` & `SHARD_05_PERSPECTIVE`) or snatch the lens with stealth/force (*Solipsism*—triggers a brief gravity-shock defense).<br>**B4 (Aftermath):** All inverted architecture around the room settles gently upright; the Diner nods in peace and opens the calm descent back to `S00`. | Memorable non-violent narrative set-piece rewarding patience and Conviction choice; delivers `SHARD_05_PERSPECTIVE` and the true meaning of "true up." | `gravity_lever.glb` *(stabilized dining-hall compass anchor)* |

---

#### Wing 15: Chronomancy & Music (`BT1`, `CR1`, `MS3`) — 3 Rooms

| Scene ID & Name | Room Purpose | Timed Event Timeline (Beat 1 → Beat 2 → Beat 3 → Beat 4) | Core Gameplay Aspect & Story Alignment | Bespoke Blender Hero Prop |
| :--- | :--- | :--- | :--- | :--- |
| **`BT1`** — *Belfry of the Void* | Towering resonance chamber (`LORE_BT1`) whose five bronze bells sing notes corresponding to the fortress floors—and carry answers back from the Void ("The mirror is already broken"). | **B1 (0–2s):** Cold night air rushes through open belfry louvers; the massive wrought-iron tower pendulum swings overhead with a solemn brass tick.<br>**B2 (6–10s):** The pendulum slips out of phase (`+15%` arc), causing the bronze louvers to rattle out a dissonant warning cadence.<br>**B3 (Climax):** Pull the `harmonic_pullrope.glb` dampers in sync with the pendulum's zero-crossing (`TRAIT_CLOCKWORK_EAR` grants `+20%` timing window) to open the Aeolian baffles and read `LORE_BT1`.<br>**B4 (Aftermath):** The Void answers with a haunting resonant chime; the pendulum locks into true tempo and unseals the arcane passage into `AL1` (Alchemy Lab). | Rhythm/timing mechanical puzzle with Trait reactivity (`TRAIT_CLOCKWORK_EAR`); links the Gatehouse (`GH1`) directly to the Alchemy Wing (`AL1`). | `belfry_pendulum.glb` *(paired with `harmonic_pullrope.glb`)* |
| **`CR1`** — *Chronomantic Scriptorium* | Temporal archive where Lady Aurelia's backward-flowing sand clocks preserve the moment Vaelor fractured time—housing the Retrocausal Paradox Portcullis and Tachyon Phials. | **B1 (0–2s):** Parchment dust floats *upward* off brass desks; the towering `chronos_hourglass.glb` glows pale violet at room center.<br>**B2 (6–10s):** The portcullis ahead slams shut *before* Kaelen reaches it while sand streams backward to the upper bulb, visually telegraphing temporal inversion.<br>**B3 (Climax):** Solve `PUZZLE_RETROCAUSAL_PORTCULLIS` by triggering the hourglass inversion *after* stepping through the temporal echo marker (walking backward through the cause-and-effect loop) to claim `SHARD_06_COG` / chronos intel.<br>**B4 (Aftermath):** Hourglass sand suspends motionless in golden equilibrium; the scriptorium's exit opens cleanly back to `S00` and `B1`. | Signature temporal-inversion puzzle turning VEILKEEP's `5.714�—` time-dilation lore into a tactile retrocausal mechanic. | `chronos_hourglass.glb` |
| **`MS3`** — *Parquet of Resonant Harmonies* | Grand inlaid ballroom of Maestro Niccolò's Harmonic Conservatory, where Cynthia's music-box lullaby still lingers inside an ebony harpsichord and glass-armonica floor plates. | **B1 (0–2s):** Waxed geometric parquet gleams under crystal sconces; three soft harpsichord notes drift unplayed across the empty ballroom.<br>**B2 (6–10s):** Spectral hands depress the ivory keys of `maestro_harpsichord.glb`, lighting three parquet dance-rings in golden harmonic intervals.<br>**B3 (Climax):** Complete `PUZZLE_RESONANT_HARMONIES` by stepping the resonant parquet rings or striking **Echo Bell** intervals in 3-movement cadence (`Harmony → Grief → Truth`), recovering `SHARD_04_CALLIOPE` / `CYLINDER_01_HARMONY_MS5`.<br>**B4 (Aftermath):** The full music-box melody swells briefly in warm amber light before fading; ballroom doors unseal back to `S00` and `SQ1`. | Musical cadence / spatial rhythm puzzle delivering an essential piece of Cynthia's Music Box Restoration (`CYLINDER_01_HARMONY_MS5`) for the True Ending. | `maestro_harpsichord.glb` |

---

### 14.3 Runtime `StoryEventDirector` Architecture Contract

To execute all 55 timed room arcs cleanly at runtime without bloating `main.ts` or introducing per-frame allocations, VEILKEEP uses a data-driven two-part architecture: **`room_story_events.json`** (declarative room scripts) and **`StoryEventDirector.ts`** (deterministic beat state machine).

#### 1. Data Contract — `threejs/src/data/room_story_events.json`
Contains exactly **55 top-level entries** keyed by canonical `world_manifest.json` scene ID (`S00` through `JC1`). Every entry obeys the following TypeScript interface:

```ts
export type StoryBeatStage = 'ARRIVAL' | 'ESCALATION' | 'CLIMAX' | 'AFTERMATH';

export interface RoomStoryBeat {
  delaySec: number;             // ARRIVAL: 0–2s, ESCALATION: 6–12s; 0 for event-driven beats
  caption: string;              // Concise 1-line atmospheric narrative banner (<= 110 chars)
  moodTint?: string;            // Optional hex lighting/fog tint shift (e.g. '#5b3c8a', '#d4a359')
  fogDensityDelta?: number;     // Subtle atmospheric density shift (-0.008 .. +0.012)
  sfxCue?: string;              // SoundFX cue ID (e.g. 'bell_distant', 'whisper_veil', 'chime_resolve')
  propAnimation?: 'idle' | 'awaken' | 'pulse' | 'stabilize' | 'shatter';
  emissiveIntensity?: number;   // Target emissive intensity for the focal Blender hero prop
}

export interface RoomStoryEventSpec {
  sceneId: string;              // Canonical ID from world_manifest.json (55/55)
  wing: string;                 // One of the 15 fortress wings
  roomName: string;
  heroPropGlb: string;          // Filename under assets/models/props/ (e.g. 'chronos_hourglass.glb')
  narrativePurpose: string;
  gameplayLoop: string;
  climaxTrigger: {
    type: 'PUZZLE' | 'ENCOUNTER' | 'DIALOGUE' | 'TRUTH_LENS' | 'ECHO_BELL' | 'LORE' | 'ECONOMY';
    targetId: string;           // e.g. 'PUZZLE_ECHO_CHAMBER', 'ENC_GH3_CAPTAIN', 'LORE_PB3'
  };
  beats: {
    arrival: RoomStoryBeat;
    escalation: RoomStoryBeat;
    climax: RoomStoryBeat;
    aftermath: RoomStoryBeat;
  };
  chronicleSummary: string;     // Short journal sentence unlocked in the 0–55 Fortress Chronicle
}
```

#### 2. Runtime Director Contract — `threejs/src/systems/StoryEventDirector.ts`
`StoryEventDirector` plugs directly into `main.ts`'s scene-load lifecycle, fixed/frame update loop, `EventBus`, and save-state serializer:

| Method / Hook | Responsibility & Runtime Guarantees |
| :--- | :--- |
| `enterRoom(sceneId, focalPropRoot, sceneLights)` | Resets the local room timer (`elapsedSec = 0`). If `resolvedRooms.has(sceneId)`, immediately applies the room's persisted **`AFTERMATH`** visual/prop state (calm tint, stabilized focal prop emissive) without replaying one-shot climax shocks. Otherwise sets stage to `ARRIVAL` and queues Beat 1 (`0–2s`). |
| `update(dt, { overlayOpen, truthLensActive, playerPos })` | **Modal Pause-Safety:** Freezes `elapsedSec` whenever dialogue, pause, map, inventory, character folio, or lore modals are open so timed beats never fire unseen behind UI overlays. Advances `ARRIVAL → ESCALATION` when `elapsedSec >= spec.beats.escalation.delaySec` (`6–12s`), smoothly lerping `moodTint`, fog density, and `focalPropRoot` emissive/animation state. |
| `notifyInteraction(type, targetId)` | Subscribes to `EventBus` / quest-runtime hooks (`puzzleSolved`, `encounterResolved`, `dialogueCompleted`, `loreInspected`, `echoBellRung`, `truthLensReveal`, `stewardService`). When a room's `climaxTrigger` matches (or any primary room puzzle/boss resolves), fires Beat 3 (**`CLIMAX`**) immediately, followed after a `2.5s` settle window by Beat 4 (**`AFTERMATH`**). |
| `resolveRoom(sceneId, outcome?)` | Adds `sceneId` to `resolvedRooms: Set<string>`, increments **Fortress Chronicle Completion (`0–55`)**, displays a non-blocking story toast stacked cleanly below the HUD top card row (`top >= 110px`), plays the resolution SFX cue, and triggers checkpoint autosave. |
| `serialize() / hydrate(saveData)` | Persists `resolvedRooms: string[]` and `seenEscalations: string[]` inside `veilkeep.save.v1` so chronicle progress (`0/55` → `55/55`) and awakened room states survive reload cleanly. |
| `getChronicleStatus()` | Returns `{ completedCount, totalRooms: 55, percentage, byWing, currentRoomStage }` for the Character Folio / Citadel Chart UI and automated QA inspection (`window.__veilkeep.storyDirector`). |

#### 3. Verification & Zero-Regression Guarantees
- **100% Scene Coverage Assertion**: At boot (and in unit/smoke checks), `StoryEventDirector` validates that every one of the **55 scene IDs** in `world_manifest.json` has a matching entry in `room_story_events.json` and a valid `heroPropGlb` filename.
- **No Unbounded Allocations**: Lighting tints and prop emissives reuse pre-allocated `THREE.Color` scratch instances; focal prop animations hook into the existing single per-frame update loop with zero added draw calls.
- **Non-Blocking Presentation**: Story captions use a subtle, auto-fading narrative strip anchored cleanly clear of the first-person crosshair (`#fp-crosshair`), HUD top card row, and combat parry/stealth badges—never stealing pointer lock or blocking player movement.

---

## 15. Core Gameplay Feel, Movement Architecture, Clear Path-of-Play, Tactical Combat & RPG Encounter Pacing

To guarantee that **Kaelen Voss's** infiltration of **Archillusionist Vaelor's** frozen Victorian gothic steampunk castle feels crisp, fair, and deeply tactical from the first cobblestone step in `S00` to the final confrontation beneath the shattered mirrors of `SAN1`, every movement vector, room layout, guard patrol, duel rhythm, and modal overlay obeys the deterministic runtime contracts specified below. Every system reinforces VEILKEEP's twin fantasy: precision thiefcraft while recovering **Lady Cynthia's 7 Music Box memory shards**, and disciplined steel-and-harmonic combat while seizing Vaelor's harmonic treasure.

---

### 15.1 Skyrim-Style Cardinal & First-Person Movement Specification

VEILKEEP supports both **First-Person Infiltration** (default immersive view) and **Classic Dimetric Isometric** perspective, unified by mathematically exact Y-up right-handed basis math so directional inputs never invert, drift, or fight the castle's orthogonal door grid.

#### 1. First-Person Basis Vectors & Strafe Fix (Three.js Y-Up Right-Handed)
Under Three.js right-handed coordinates (`+X` East, `+Y` Up, `+Z` South, `-Z` North), the first-person camera applies Euler orientation via:
```ts
cam.rotation.set(fpPitch, fpYaw + Math.PI, 0);
```
Because a default Three.js camera looks down `-Z = (0, 0, -1)`, rotating by `θ = fpYaw + π` around `+Y` aligns the horizontal look direction to:
$$\mathbf{f} = (\sin(\text{fpYaw}),\; 0,\; \cos(\text{fpYaw}))$$
The orthogonal horizontal right vector MUST obey the right-handed cross product $\mathbf{r} = \mathbf{f} \times \mathbf{u}$ with world up $\mathbf{u} = (0, 1, 0)$:
$$\mathbf{r} = \mathbf{f} \times (0, 1, 0) = (-\cos(\text{fpYaw}),\; 0,\; \sin(\text{fpYaw}))$$

| Input | Vector Contribution | Verification at `fpYaw = Math.PI` (Facing North `-Z`) |
| :--- | :--- | :--- |
| **`W` (Forward)** | `+forward` = `(sin(fpYaw), 0, cos(fpYaw))` | `(0, 0, -1)` → Moves **North (`-Z`)** |
| **`S` (Backward)** | `-forward` = `(-sin(fpYaw), 0, -cos(fpYaw))` | `(0, 0, +1)` → Moves **South (`+Z`)** |
| **`D` (Strafe Right)** | `+right` = `(-cos(fpYaw), 0, sin(fpYaw))` | `(+1, 0, 0)` → Moves **East (`+X`)** |
| **`A` (Strafe Left)** | `-right` = `(+cos(fpYaw), 0, -sin(fpYaw))` | `(-1, 0, 0)` → Moves **West (`-X`)** |

> [!IMPORTANT]
> **Regression Fix (Inverted Strafe & Mouse Yaw):** Earlier prototypes computed `right = (cos(fpYaw), 0, -sin(fpYaw))` and `fpYaw += movementX * 0.0022`. At `fpYaw = Math.PI`, that pushed `D` toward `-X` (West) and rotated the camera counter-clockwise (leftward) when moving the mouse right. Both are permanently corrected by `right = (-cos(fpYaw), 0, sin(fpYaw))` and the mouse-look sign convention below.

#### 2. Mouse-Look Sign Convention
- Positive `MouseEvent.movementX` (moving the mouse **right**) must rotate the camera **clockwise** when viewed from above (`+Y`), which decreases `fpYaw` in Three.js right-handed rotation:
  ```ts
  fpYaw   -= e.movementX * sensitivity; // default sensitivity = 0.0022 rad/px
  fpPitch  = clamp(fpPitch - e.movementY * sensitivity, -1.36, 1.36); // ±78°
  ```
- Verification: Starting at `fpYaw = π` (North `-Z`), moving the mouse right yields `fpYaw = π - δ`, turning `forward = (sin(π - δ), 0, cos(π - δ)) ≈ (+δ, 0, -1)` toward **East (`+X`)**—matching player expectation across all first-person PC action-RPGs.
- Diagonal movement vectors `(moveX, moveZ)` are normalized whenever `Math.hypot(moveX, moveZ) > 1` so diagonal strafing never exceeds cardinal speed.

#### 3. Third-Person Skyrim-Style Cardinal WASD Default & Velocity Feel
When `firstPersonMode === false` (Isometric / Third-Person view), VEILKEEP defaults to **Skyrim-Style Cardinal WASD** so `W/A/S/D` align directly with the castle's North/South/East/West doorways, courtyard spines, and hedge corridors:

| Key | World Cardinal Vector | Castle Orientation |
| :--- | :--- | :--- |
| **`W`** | `(0, 0, -1)` | **North** (`-Z`) |
| **`S`** | `(0, 0, +1)` | **South** (`+Z`) |
| **`A`** | `(-1, 0, 0)` | **West** (`-X`) |
| **`D`** | `(+1, 0, 0)` | **East** (`+X`) |

- **Velocity Smoothing (`accel = 16`, `decel = 14`)**:
  - Horizontal velocity `(velX, velZ)` interpolates exponentially toward `(targetDirX * speed, targetDirZ * speed)` at `rate = hasInput ? 16 : 14` (`alpha = 1 - Math.exp(-rate * dt)`), giving immediate theft-agile start-up with grounded boot-weight on deceleration rather than instant binary snapping or ice-skating drift.
- **Shortest-Angle Character Yaw Turning (`turnRate = 12`)**:
  - Kaelen's cloak-and-dagger rig turns smoothly toward `targetYaw = Math.atan2(moveX, moveZ)` via wrapped shortest-arc delta `wrapAngle(targetYaw - currentYaw)` multiplied by `Math.min(1, 12 * dt)`, preventing 360° spin glitches when reversing direction (`W ↔ S` or `A ↔ D`).

#### 4. Optional Pause Menu Movement Mode Toggle
Inside `#hud-pause-modal`, players can switch third-person traversal at any time without restarting:
- **`Cardinal WASD (Skyrim)`** *(Default)*: `W = -Z`, `S = +Z`, `A = -X`, `D = +X`, aligned to the cardinal door grid.
- **`Isometric Diagonal`**: Classic dimetric screen-aligned vectors (`W = (-1, -1)`, `S = (+1, +1)`, `A = (-1, +1)`, `D = (+1, -1)`, normalized), tailored for isometric CRPG veterans.
- Preference persists in `localStorage` / `veilkeep.save.v1` and syncs live controls hints immediately.

---

### 15.2 Clear Path-of-Play & Region Spatial Contract (All 15 Castle Wings)

Every chamber across VEILKEEP's **15 castle wings (55 canonical rooms)** is engineered around an explicit **Clear Path-of-Play** spatial contract so Kaelen never snags on centerpiece statues, drops onto traps upon room load, or loses line of sight to the next exit.

#### 1. The 3.4 m Cardinal Travel Spine
- **N/S Unobstructed Spine**: Every room with North (`-Z`) and/or South (`+Z`) doors reserves a continuous **3.4 m-wide** obstacle-free lane across **`x ∈ [-1.7, 1.7]`** running straight between door thresholds.
- **E/W Unobstructed Spine**: Every room with East (`+X`) and/or West (`-X`) doors reserves a continuous **3.4 m-wide** obstacle-free lane across **`z ∈ [-1.7, 1.7]`** running straight between door thresholds.
- **Zero Spine Blockers**: Static props, braziers, pillars, tables, loot chests, mirrors, bushes, vents, and biome rock arches are **strictly prohibited** inside the `[-1.7, 1.7]` cardinal corridors (save for explicitly puzzle-gated portcullises/barriers that cleanly retract `visible = false` / disable collision upon solve).

#### 2. Inward-Facing Arrival Threshold Contract
- On any door transition into a room of half-width `hw` and half-depth `hh`:
  - Entering from **South door (`+Z`)**: Spawn at `(0, 0, +(hh - 3.8))`, facing **North** (`fpYaw = Math.PI`, `playerYaw = Math.PI`).
  - Entering from **North door (`-Z`)**: Spawn at `(0, 0, -(hh - 3.8))`, facing **South** (`fpYaw = 0`, `playerYaw = 0`).
  - Entering from **West door (`-X`)**: Spawn at `(-(hw - 3.8), 0, 0)`, facing **East** (`fpYaw = -Math.PI / 2`).
  - Entering from **East door (`+X`)**: Spawn at `(+(hw - 3.8), 0, 0)`, facing **West** (`fpYaw = +Math.PI / 2`).
- Keeping spawn **`3.8 m`** inside the threshold wall guarantees Kaelen clears door arch colliders, never triggers an accidental immediate exit bounce, never drops onto central hero props (`x ≈ 0, z ≈ 0` is converted to off-axis framing), and enters looking directly into the room's narrative focal silhouette.

#### 3. Off-Axis Alcove Framing (`x = ±3.4` to `±4.4`)
- Centerpiece Blender hero props (`orrery_armillary.glb`, `alchemy_alembic.glb`, `crypt_reliquary.glb`, `warden_ledger_desk.glb`, etc.), loot chests, notice boards, mirrors, steam vents, topiary bushes, and biome rock arches are staged in **off-axis lateral alcoves at `x = ±3.4` to `±4.4`** (or `z = ±3.4` to `±4.4` in E/W halls).
- This frames the room dramatically along the player's arrival sightline while keeping the central `3.4 m` spine completely navigable for stealth flanking, dodge-rolls, and clean backtracking.

#### 4. Wing-by-Wing Spatial Layout & Encounter-Pacing Table (All 15 Castle Wings)

| # | Castle Wing (Prompt / Canonical Wing) | Canonical Scenes (`world_manifest.json`) | Typical Footprint (`2�—hw` �— `2�—hh`) & Primary Spine Axis | Off-Axis Alcoves (`±3.4` to `±4.4 m`) | Arrival Threshold & Patrol Pacing | Core Thief / Combat / Shard Loop |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **S00 Courtyard** *(Approach & Sunken Courtyard)* | `S00` | `22m �— 24m` (`hw=11, hh=12`) · **N/S spine** (`x ∈ [-1.7, 1.7]`) | West: `waystone_runic.glb` & notice board (`x=-3.8`); East: overturned cart, cold-iron nail & bramble basin (`x=+3.8`) | South arrival `(0, +8.2)` facing North; 0 hostile patrols on entry (safe stealth/optic tutorial) | Clear Veil Brambles (`PUZ_S00_BRAMBLES`) via optical beacon, sulfur, or AGI climb; unlock keep gate & postern. |
| **2** | **Outer Walls** *(Outer Wards & Panopticon)* | `OW1`, `OW9` | `20m �— 20m` (`hw=10, hh=10`) · **N/S & E/W cross-spine** | `±3.8m` NW/NE curtain-wall alcoves hold `panopticon_beacon.glb`, `orrery_armillary.glb`, supply crate, & loot chest | South `(0, +6.2)` or West `(-6.2, 0)`; Sentinel & Lantern Archer stationed `>= 7.5m` away along outer wall walk | Evade sweeping Panopticon gaze (`PUZ_38_PANOPTICON_GAZE`), claim **`SHARD_01_GATE`** & `ITEM_ORRERY_LENS`. |
| **3** | **Gatehouse** *(Gatehouse, Bastion & Barracks)* | `GH1`, `GH2`, `GH3`, `GH4`, `B1` | `18m �— 20m` (`hw=9, hh=10`) · **N/S spine** + `B1` **E/W postern** | `x = ±3.6`: `warden_ledger_desk.glb`, `mirror_lock.glb`, `barracks_wartable.glb`, steam vent grate, & weapon racks | `±(hh - 3.8)` clear of portcullis; Orin dialogue safe-zone in `GH1`; Captain stationed `8.0m` back in `GH3` | Resolve Orin's grounding (`SCENE_02_ORIN`), mirror lock (`GH2`), and **Barbican Captain** (`ENC_GH3_CAPTAIN` / cage sabotage) for `ABILITY_WALL_LEAP`. |
| **4** | **Warden's Rest Town Hub** *(Wayfarer's Rest & Hearth)* | `WR1`, `SQ1`, `BQ1`, `JC1` | `18m �— 18m` (`hw=9, hh=9`) · **E/W & N/S cross-spine** | `±3.5m` hearth alcove, Steward's counter (`warden_ledger_desk.glb`), dumbwaiter chute, `jester_plinth.glb`, & banquet sideboards | Arrival at `±5.2m`; **0 combat** in `WR1` & `JC1`; domestic Iron Stalkers/automata patrol off-spine in `SQ1`/`BQ1` | Spend **Moons**, rest (`STEWARD_HEAL`), fence stolen trinkets, uncover Cynthia's mirror secret (`SQ1`), & solve Jester glyphs (`JC1`). |
| **5** | **Mirror Hall** *(Halls of Mirrors)* | `HM1` | `20m �— 22m` (`hw=10, hh=11`) · **N/S spine** (`x ∈ [-1.7, 1.7]`) | `x = ±3.9`: 6 silvered mirror frames, `chronos_hourglass.glb` plinth, & True Mirror alcove | South `(0, +7.2)` facing North bar; **Mirror Wraith** (`145 HP`) patrols `z = -2.5` (`9.7m` from arrival) | Hold **Truth Lens (`Q`)** to expose decoys, banish Mirror Wraith, cleanse True Mirror (`PUZZLE_TRUE_MIRROR`), open `RC1` & `BQ1`. |
| **6** | **Undercroft** *(Undercrypt Catacombs & Vault)* | `U1`, `U2`, `U3`, `U4` | `18m �— 20m` (`hw=9, hh=10`) · **N/S spine** (`x ∈ [-1.7, 1.7]`) | `x = ±3.5`: `crypt_reliquary.glb`, Brother Aldric epitaph lecterns (`LORE_U3` at `x=-3.4`), resonant bell altar, & vault dial | Arrival at `±6.2m`; Lantern Archer (`U1`), Mirror Wraith (`U2`), Heavy Executioner (`U4`) anchored `>= 7.0m` deep | Parry/flank crypt undead, ring **Echo Bell** in `U3` (`PUZZLE_ECHO_CHAMBER`), phase `U4` mirror bulkhead for **`SHARD_07_CRYPT`**. |
| **7** | **Trophy Gallery** *(Trophy Hall & Beast Row)* | `TR1`, `TR2`, `TR3`, `TR4` | `20m �— 20m` (`hw=10, hh=10`) · **E/W gallery spine** (`z ∈ [-1.7, 1.7]`) | `z = ±3.8`: `trophy_pedestal.glb` display bays, Specimen #7 bell-jar, Curator desk (`TR4`), & Mimic cache | West `(-6.2, 0)` facing East; Lantern Archer & Iron Stalker stalk lateral plinth aisles (`>= 6.8m` from door) | Use Truth Lens (`Q`) on plaques, clear Specimen #7 illusion (`PUZZLE_HUNTERS_LIE`), unlock crypt shortcut to `U2`. |
| **8** | **Astral Wing** *(Astronomy Wing)* | `AT1`, `AT2`, `AT3` | `20m �— 20m` (`hw=10, hh=10`) · **N/S spine** (`x ∈ [-1.7, 1.7]`) | `x = ±4.0`: `orrery_armillary.glb`, `constellation_table.glb` off-spine console, & meridian transit lenses | South `(0, +6.2)`; Scholar Specter / Mirror Wraith hovers at `z = -2.0` (`8.2m` clear of threshold) | Align Zephyra's Star Map (`AT1`), step true Veil constellation (`AT2`), claim Sanctum shortcut & boss intel (`AT3`). |
| **9** | **Alchemy Wing** *(Vex's Labs & Storage)* | `AL1`, `AL2`, `AL3` | `18m �— 18m` (`hw=9, hh=9`) · **E/W spine** (`z ∈ [-1.7, 1.7]`) | `z = ±3.6`: `alchemy_alembic.glb` distillation rigs, sulfur racks, sluice-water valve, & reagent chests | West `(-5.2, 0)`; Iron Stalker & Sentinel patrol far lab wing (`>= 6.6m` from entry) | Shutter false-sun beams (`AL1`), quench sulfur fuse trail (`AL2`), synthesize Catalyst Key & Conviction buff (`AL3`). |
| **10** | **Rooftops** *(Rooftop Gardens & Glider Vista)* | `RG1`, `RG2`, `RG3`, `RG4` | `22m �— 22m` (`hw=11, hh=11`) · **N/S parapet spine** | `x = ±4.1`: `rooftop_windvane.glb`, starlight flora planters, stone wind-baffles, & glider launch winch | South `(0, +7.2)`; aerial Harpy / Sentinel patrols parapet ridge (`>= 7.5m` away); 4s wind-shelter grace on entry | Harvest starlight pepper, tune aeolian baffles (`PUZZLE_AEOLIAN_CHIME`), defeat/sabotage Sentinel & glide to `RG4`. |
| **11** | **Void Rift** *(Void Realm & Core)* | `VR1`, `VR2`, `VR3` | `20m �— 20m` (`hw=10, hh=10`) · **N/S obsidian causeway spine** | `x = ±3.9`: `void_monolith.glb` anchors, inverted chandeliers, & dream-bell braziers | South `(0, +6.2)`; Dream Descent boss & Mirror Wraiths manifest only past `z = 0` (`>= 6.5m` inward) | Pin flickering reality tiles with `Q` / cold iron (`VR1`–`VR2`), survive `ENC_VR3_DREAM_DESCENT`, claim `ITEM_DREAM_EMBER`. |
| **12** | **Clockwork / Belfry** *(Belfry, Scriptorium & Relativity Cloister)* | `BT1`, `CR1`, `RC1`, `RC9`, `RS1`–`RS6` | `18m �— 20m` (`hw=9, hh=10`) · **N/S or E/W spine** | `±3.7m`: `belfry_pendulum.glb`, `chronos_hourglass.glb`, `gravity_lever.glb` compass bays, & dining table (`RS6`) | Arrival at `±(hh - 3.8)`; Sentinel patrol on perpendicular wall in `RS3` (`>= 7.0m` away) | Sync belfry dampers (`BT1`), walk retrocausal portcullis (`CR1`, **`SHARD_06_COG`**), & solve Escher dining hall (`RS6`, **`SHARD_05_PERSPECTIVE`**). |
| **13** | **Maze** *(Arcane Hedge Maze)* | `MZ1` | `26m �— 26m` (`hw=13, hh=13`) · **9�—9 grid** with **3.4 m primary entry/exit spine** | Lateral hedge alcoves (`x = ±4.2` & corners): `waystone_runic.glb`, 3 Moon-Rune plates, dryad statues | South `(0, +9.2)` facing Seeker Plaque; Bramble Stalkers (`Iron Stalker` chassis) patrol outer hedge loops (`>= 8.0m` clear) | Hold **Truth Lens (`Q`)** to reveal pulsing `MZ1Trail_*` footprints, evade Stalkers, step 3 Moon-Rune plates, claim `ITEM_CLOCKWORK_GEAR`. |
| **14** | **Royal Conservatories** *(Harmonic Conservatory, Colosseum & Crystal Theater)* | `MS3`, `CO1`, `CO3` | `22m �— 22m` (`hw=11, hh=11`) · **N/S & E/W cross-spine** | `±4.0m`: `maestro_harpsichord.glb`, `colosseum_brazier.glb`, heliostat mirror pedestals, & `jester_plinth.glb` stage dais | Arrival at `±7.2m`; Major Captain (`CO1`) & Seraphina (`CO3`) hold stage center/north (`>= 7.2m` clear) | Step harmonic parquet (`MS3`, **`SHARD_04_CALLIOPE`**), defeat/sabotage `CO1` & `CO3` to earn **`ABILITY_MIRROR_PHASE`**. |
| **15** | **Grand Sanctum** *(Ancient Bough, Mother Hazel & Vaelor's Sanctum)* | `AG1`, `MH1`, `SAN1` | `24m �— 24m` (`hw=12, hh=12`) · **N/S ceremonial spine** (`x ∈ [-1.7, 1.7]`) | `x = ±4.2`: `waystone_runic.glb`, `colosseum_brazier.glb` hearth, 8 mirror monoliths, & off-axis Aether Conduits (`SAN1`) | South `(0, +8.2)`; **Tree Guardian** (`AG1`, `340 HP`) & **Archillusionist Vaelor** (`SAN1`, `520 HP`) wait at north dais (`z = -4.5`, `12.7m` ahead) | Uproot Tree Guardian (`ABILITY_STARLIGHT_DASH`), break Hazel's Gambit (`MH1`), duel Vaelor (`SAN1`) & assemble all **7 Music Box Shards** for the True Ending. |

> [!NOTE]
> **All 7 Music Box Memory Shards Mapping:** Across these 15 wings, Kaelen recovers Cynthia's 7 shattered Music Box shards—spanning `SHARD_01_GATE` (`OW1`), `SHARD_02`–`SHARD_03` across the mid-keep progression (`GH3`/`CO3` & `AL3`/`TR4` harmonic caches), `SHARD_04_CALLIOPE` (`MS3`), `SHARD_05_PERSPECTIVE` (`RS6`), `SHARD_06_COG` (`CR1`), and `SHARD_07_CRYPT` (`U4`)—prior to confronting Vaelor in `SAN1`.

---

### 15.3 Three-Stage RPG Encounter Build-Up & Room Entry Grace

Stealth and tactical positioning collapse if enemies aggro on frame 1 of a door transition. VEILKEEP enforces a strict three-stage detection pipeline governed by a mandatory grace window on every scene transition.

#### 1. `ROOM_ENTRY_GRACE_SECONDS = 4.0` Contract
- Whenever Kaelen transitions into any region (`loadScene(sceneId, entryDir)`):
  1. `roomEntryGraceTimer` initializes to **`4.0` seconds** (`ROOM_ENTRY_GRACE_SECONDS = 4.0`).
  2. Every enemy in the loaded room resets `detection = 0.0`, clears combat lock, and spawns at its authored patrol station **`>= 6.5 m`** from the active arrival door.
  3. During the `4.0s` grace window, ambient perception accumulation is suppressed—guaranteeing **zero instant ambushes** while the camera settles and Beat 1 (`ARRIVAL`) establishes the room's silhouette.
  4. **Early Break Rules**: The grace window ends immediately *only* if the player initiates an attack (melee swing, dagger cast, or thrown projectile) or sprints directly into close melee range (**`<= 2.2 m`**) of an enemy.

#### 2. Three-Stage Detection State Machine

| Stage | Detection Meter | Diegetic Indicator | Guard Behavior & Audio Cue | Player Counterplay Window |
| :--- | :---: | :--- | :--- | :--- |
| **Stage 1: Unaware Patrol** | `0.00 – 0.34` | None (stealth eye closed / dim) | Enemy walks authored patrol loop or holds watch post (`>= 6.5 m` from doors); sight cone (`110°`) and surface-noise radius active. | Line up a **Backstab Opener (`60 base dmg`)**, slip down the `3.4 m` spine behind off-axis cover, or inspect illusions with **Truth Lens (`Q`)**. |
| **Stage 2: Suspicious Investigation** | `0.35 – 0.99` | **Yellow `?`** above head (~`2.2s` build-up at medium range) | Enemy **halts patrol**, pivots smoothly toward Kaelen's last seen/heard coordinate, raises lantern/blade, and barks a **Victorian guard callout** (*"Who treads the frost?"*, *"Show yourself, shadow!"*, *"Halt—state your writ!"*). | **~2.2 s tactical counterplay:** Crouch (`Ctrl`/`C`) behind an off-axis plinth/pillar to bleed detection back to `0`, toss a **Glass Decoy** to lure the guard off-spine, flank into rear-arc blind spot, or strike first. |
| **Stage 3: Hostile Engagement** | `>= 1.00` *(or player first strike)* | **Red `!`** flash + poise/HP bar reveal | Enemy commits to combat AI, calls nearby linked squadmates within `9 m`, and **crossfades ambient exploration music into rhythmic clockwork combat percussion** (`SoundFX.ts`). | Transition into disciplined stamina, Guard-Break, Amber Parry (`[R]`), and Red Dodge-Roll (`[Shift]`) duel cadence. |

---

### 15.4 Tactical Multi-Hit Combat Rebalance

Earlier whitebox rooms allowed 1–2 hit steamrolls that bypassed parrying, stamina pacing, and enemy telegraphs entirely. VEILKEEP rebalances every enemy archetype and player action around **deliberate 5–8 hit duels** where stamina management, guard breaking, and telegraph reading decide survival.

#### 1. Canonical Enemy Archetype Stat Table (Adept Baseline `1.0�—`)

| Enemy Archetype | Base HP | Max Poise | Active Guard? | Primary Role & Signature Threat | Expected Hits to Defeat (Light / Tactical Mix) |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Sentinel** | **`135 HP`** | **`65 Poise`** | **Yes** | Disciplined Victorian halberd/blade watchman; raises Active Guard after rapid light spam. | `7–9` light hits / `4–5` mixed (Guard-Break + Riposte) |
| **Lantern Archer** | **`105 HP`** | **`45 Poise`** | No | Ranged bolt sniper casting amber/red aim beams from off-axis alcoves; low poise rewards closing gap. | `5–7` light hits / `2–3` hits post-Backstab or Parry |
| **Iron Stalker** | **`115 HP`** | **`50 Poise`** | No | Agile dual-clawed/dagger prowler (`MZ1`, `AL2`, `TR2`); dashes around flanks with fast parriable lunges. | `6–7` light hits / `3–4` with Perfect Parry Riposte |
| **Mirror Wraith** | **`145 HP`** | **`60 Poise`** | No | Phasing spectral reflection (`HM1`, `U2`, `VR`); blinks short distances on hit and projects red mirror-bolts. | `7–9` light hits / `4–5` with **Echo Bell (`[F]`)** stagger |
| **Heavy Executioner** | **`220 HP`** | **`95 Poise`** | **Yes** | Armored great-axe/cleaver enforcer (`U4`, `TR4`, `PB2`); mixes guarded sweeps with Red Unblockable overhead cleaves. | `11–14` light hits / `6–8` tactical Heavy + Riposte |
| **Barbican Captain** | **`320 HP`** | **`120 Poise`** | **Yes** | Gatehouse Bastion boss (`GH3`); 3-phase halberdier calling alcove pressure & oil-ignited slams (or Counterweight Cage non-lethal finish). | Multi-minute duel (`~14–18` tactical exchanges + Ripostes) |
| **Tree Guardian** | **`340 HP`** | **`130 Poise`** | No | Mythic arboreal sentinel (`AG1`); sweeping root-cleaves (`Red` AoE) and parriable branch thrusts guarding `ABILITY_STARLIGHT_DASH`. | Multi-minute duel (`~15–19` tactical exchanges + i-frames) |
| **Archillusionist Vaelor** | **`520 HP`** | **`150 Poise`** | **Yes** *(Phase 2 at 50% HP)* | Sanctum climax boss (`SAN1`); combines Active Guard wards, Mirror Decoys, and **Phase 2 Reality Fracture at `50% HP`** (`260 HP`), weaving Amber scythe lunges with Red chronomantic shockwaves. | Epic multi-phase finale (`20+` tactical blows, Ripostes, & **Echo Bell** interrupts) |

#### 2. Player Stamina Economy & Damage Matrix

| Player Action | Input | Stamina Cost / Refund | Base Damage | Poise / Guard Effect | Tactical Role |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Light Strike (Hit 1)** | `LMB` / `J` | `-10 Sta` | `16 base dmg` | `14 Poise` | Fast opener (`0.38s`); safe probe to bait or interrupt unguarded casters. |
| **Tier-2 Follow-up (Hit 2)** | `LMB` / `J` *(chained)* | `-10 Sta` | `19 base dmg` | `18 Poise` | Mid-chain pressure; note that hitting a Guard-capable foe twice in a row triggers **Active Guard Stance**. |
| **Heavy 3rd-Hit Finisher** | `RMB` / `K` / 3rd combo heavy | `-18 Sta` | **`30 base dmg`** | **Guard-Shatter** (`45 Poise`) | High-commitment cleave that **shatters Active Guard Stance** cleanly and opens stagger windows. |
| **Dodge Roll** | `Shift` *(or `Space`)* | `-16 Sta` | `—` | `—` | `0.50s` directional evade with crisp i-frames; mandatory counter to **Red Unblockable** telegraphs. |
| **Parry Attempt** | `R` | `-6 Sta` | `—` | `—` | Low-cost defensive timing window (`0.24s` active deflection); blocks light chip on near-miss. |
| **Perfect Parry Riposte** | `R` *(during Amber window)* | **`+25 Sta refund`** | **`52 riposte dmg`** | **`50 Poise`** | High-skill reversal: negates 100% damage, breaks Active Guard, refunds stamina, and deals massive poise/HP burst. |
| **Stunned Execution** | `LMB` *(on Poise-broken foe)* | `-12 Sta` | **`2.0�—` multiplier** | Resets poise after hit | Punishes full poise depletion (`Poise === 0`) with a cinematic Shadowhand finisher (`~104` off riposte chain). |
| **Backstab Opener** | `LMB` *(unaware rear arc)* | `-12 Sta` | **`60 base dmg`** | `40 Poise` | Rewards Stage 1 stealth positioning with a decisive opening chunk without trivially 1-shotting full-HP elites (`135–220 HP`). |

#### 3. Active Guard Stance Mechanic (Anti-Button-Mash Counterplay)
- **Trigger Condition**: When a Guard-capable archetype (**Sentinel**, **Heavy Executioner**, **Barbican Captain**, or **Archillusionist Vaelor**) absorbs **2 rapid Light Strikes** within `1.2s`, they snap blades up into **Active Guard Stance** (metallic clang SFX + golden/iron buckler spark).
- **Duration & Mitigation**: Active Guard lasts **`2.4s`** and reduces incoming Light Strike damage by **`60%`** (`16 → 6 dmg`, `19 → 8 dmg`), halting mindless `LMB` spam.
- **Four Clean Guard-Break Solutions**:
  1. **Heavy 3rd-Hit Finisher** (`18 Sta / 30 base dmg`): Shatters Active Guard on impact and deals full stagger.
  2. **Perfect Parry (`[R]`)** against the enemy's guard-counter strike (`+25 Sta / 52 dmg / 50 Poise`).
  3. **Echo Bell (`[F]`)**: Harmonic pulse rings through metal shields, immediately breaking Active Guard across a `4.5 m` arc.
  4. **Rear Flank**: Dodge-roll (`[Shift]`) behind the guarding foe's `120°` frontal arc to bypass the shield completely.

#### 4. Dual Color-Coded Attack Telegraphs
Every enemy melee and arcane wind-up projects a crisp ground/weapon telegraph silhouette and distinct audio chime so players never guess between parrying and dodging:

| Telegraph Visual & Audio | Wind-Up Duration | Defensive Input | Outcome on Correct Timing | Outcome on Miss / Wrong Input |
| :--- | :---: | :---: | :--- | :--- |
| **Amber Parriable Arc** *(golden flash + high steel ring)* | **`0.55 s`** | **`[R]` Parry** *(or Dodge Roll)* | Triggers **Perfect Parry Riposte** (`+25 Sta`, `52 dmg`, `50 Poise`, breaks Active Guard). | Full hit damage + poise stagger; holding guard mitigates partial chip. |
| **Red Unblockable Surge** *(crimson pulse + deep bass horn)* | **`0.80 s`** | **`[Shift]` Dodge Roll** *(or `Starlight Dash`)* | Clean i-frame evasion through the hitbox, preserving stamina tempo and opening rear-flank counter window. | **Unblockable:** pierces `[R]` Parry attempts, dealing full heavy damage + knockdown. |

---

### 15.5 Universal Modal UX & Navigation Standard

No player should ever become trapped inside a lore note, dialogue box, puzzle panel, or endgame screen without an immediate, legible exit path. Every interactive overlay in `threejs/index.html` and `threejs/src/main.ts` adheres to one universal closure and accessibility contract.

#### 1. Mandatory Three-Way Dismissal Contract
Every modal overlay must support **all three** exit mechanisms simultaneously (unless explicitly blocked by a mandatory binary confirmation prompt):
1. **High-Contrast Top-Right `�—` Close Button (`32 �— 32 px`)**:
   - Anchored consistently at top-right (`width: 32px; height: 32px; border-radius: 6px`), styled with a high-contrast gold/ivory border (`1.5px solid rgba(212, 175, 55, 0.85)`), dark slate fill (`rgba(15, 23, 42, 0.95)`), and crisp `#f8fafc` / `#d4af37` **`�—`** glyph (`font-size: 20px; line-height: 1`) with visible `:hover` and `:focus-visible` states.
2. **`[Esc]` Keyboard Close Support**:
   - Pressing `Escape` closes the topmost open modal cleanly, restores movement input, and re-enables gameplay without leaking a second `Escape` press straight into opening the Pause Menu on the same frame (`e.stopPropagation()` / single-modal-per-keypress guard).
3. **Safe Outside-Backdrop Dismissal**:
   - Clicking the dimmed backdrop outside the modal card safely dismisses non-destructive inspection and menu overlays (while ignoring clicks that originate inside the modal body or drag-selections), and automatically releases or restores pointer-lock state cleanly.

#### 2. Full Modal Audit Checklist (All 12 Interactive Overlays)

| Modal / Panel ID | Feature Domain | Top-Right `32�—32` `�—` | `[Esc]` Close | Outside-Backdrop Click | Notes & Runtime Guards |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`#hud-dialogue-modal`** | NPC & Guardian Dialogue | Required | Required | Safe Dismiss | Clears `activeDialogue`, unfreezes movement & `StoryEventDirector` timer. |
| **`#story-focal-modal`** | Hero Prop Story Focus | Required | Required | Safe Dismiss | Paired with `[Esc] Leave` footer button; closes cleanly from either control. |
| **`#puzzle-solution-panel`** | Dynamic World Puzzle Overlay | Required | Required | Safe Dismiss | Dynamically constructed in `main.ts`; injects the standardized `32�—32` `�—` header button on creation. |
| **`#hud-ending-modal`** | Endgame Verdict & Epilogue | Required | Required | Safe Dismiss | Closes cleanly to resume free-roam / post-verdict courtyard exploration (`ending-close-btn` + top-right `�—`). |
| **`#hud-inventory-modal`** | Thief Satchel & Relics | Required | Required | Safe Dismiss | Resets `isInventoryOpen = false` and clears item inspection focus. |
| **`#hud-quest-modal`** | Field Journal & Contracts | Required | Required | Safe Dismiss | Resets `isQuestLogOpen = false`; preserves selected contract tab. |
| **`#hud-lore-modal`** | Archival Lore Reader | Required | Required | Safe Dismiss | Resets `isLoreOpen = false`; stops any active whisper audio cue. |
| **`#hud-map-modal`** | Citadel Cartography / World Map | Required | Required | Safe Dismiss | `#map-close-btn` upgraded to `32�—32` high-contrast standard; keeps fast-travel dossier state clean. |
| **`#hud-character-modal`** | Character Sheet & Folio | Required | Required | Safe Dismiss | Resets `isCharFolioOpen = false`; syncs skill/conviction bars on reopen. |
| **`#hud-crafting-modal`** | Alchemical Satchel Crafting | Required | Required | Safe Dismiss | `#craft-close-btn` standardized to `32�—32`; clears pending reagent preview cleanly. |
| **`#hud-lore-codex-modal`** | Discovered Lore Codex | Required | Required | Safe Dismiss | `#lore-codex-close-btn` standardized to `32�—32`; returns focus to canvas. |
| **`#hud-pause-modal`** | Pause & Movement Settings | Required | Required | Safe Dismiss | `#pause-close-btn` (`32�—32`) + `[Esc]` + backdrop click all trigger `resumeGame()`, including `Cardinal WASD (Skyrim)` / `Isometric Diagonal` toggle persistence. |

---

## 16. Studio Visual Polish, Cutaway Architecture, Prop Collision Parity & Smooth Auto-Battler Standard

Version 3.1 establishes the **Studio Visual Polish & Gameplay Parity Standard** across `threejs/src/` and `threejs/index.html`, resolving isometric foreground wall occlusion, physics-vs-pathfinding divergence, cross-wall NPC interaction exploits, abrupt room pops, and HUD overlap.

### 16.1 Isometric Front-Wall Cutaway & First-Person Enclosure Standard

Because the dimetric isometric camera looks toward the origin from the South-East (`+X, +Z`) quadrant, full-height South and East perimeter walls otherwise obscure Kaelen, loot chests, NPCs, and exit thresholds near foreground edges. Rather than relying solely on semi-transparent fading that leaves blurry masonry silhouettes over characters, perimeter walls enforce a dual-mode geometric cutaway standard:

| Wall Orientation | Isometric Mode (`fpMode = false`) | First-Person Mode (`[Z]`, `fpMode = true`) | Architectural Profile & Threshold Handling |
| :--- | :--- | :--- | :--- |
| **North (`-Z`) & West (`-X`) Back Walls** | **Full `5.2 m` Victorian Masonry** | **Full `5.2 m` Victorian Masonry** | Retained at full height with stone buttress piers, molded skirting plinth, mid-wall string course, and upper gothic cornice. |
| **South (`+Z`) & East (`+X`) Camera-Facing Front Walls** | **`0.95 m` Chamfered Gothic Wainscot Cutaway Parapet** | **Full `5.2 m` Enclosed Masonry** *(seamlessly restored)* | Lowered cleanly to a `0.95 m` beveled stone wainscot lip in Isometric Mode so Kaelen, NPCs, chests, and doorway thresholds remain **100% unobstructed** at every edge of the screen; full `5.2 m` masonry, piers, and lintels restore instantaneously upon toggling `[Z]` into First-Person. |

- **Gateways & Doorway Archways**: South and East exits retain clear threshold jamb markers and glowing transition runes within the `0.95 m` cutaway height in Isometric Mode, preventing blind doorway hunts while preserving full stone gate arches in First-Person exploration.

---

### 16.2 Smooth Auto-Battler Navigation & Prop-Collider Parity

Manual play and the Autonomous Campaign Auto-Battler share one single source of truth for solid obstacles and fluid steering, eliminating ghosting through furniture and robotic grid locomotion.

#### 1. Unified Solid Prop Registry (`NavigationCollisionSystem.getRoomPropColliders`)
- **Single Collider Source**: `NavigationCollisionSystem.getRoomPropColliders` exports the canonical list of solid room obstacle bounds covering tables, bookshelves, pillars, boilers, market stalls, mirrors, sarcophagi, braziers, and architectural pedestals.
- **Physics & Pathfinding Parity**:
  - **Rapier 3D Physics**: Constructs static rigid-body cuboids directly from `getRoomPropColliders`, enforcing identical collision extents for manual player movement and enemy knockback.
  - **Auto-Battler A\* Grid (`autoObstacles()`)**: Consumes the exact same `getRoomPropColliders` footprints (padded by agent radius) rather than approximate placeholder boxes, guaranteeing neither Kaelen under player control nor the Auto-Battler can clip or ghost through solid room geometry.

#### 2. Path Smoothing & Pure-Pursuit Steering
Rigid 8-directional grid paths and instantaneous velocity snapping are replaced with a three-stage continuous steering pipeline:
1. **String-Pulling Line-of-Sight Smoothing (`Pathfinder.smoothPath`)**: Prunes redundant collinear and visible intermediate A\* waypoints via obstacle ray/swept-circle line-of-sight checks, producing clean diagonal corridors across open floors.
2. **Lookahead & Tangential Obstacle Avoidance (`computeSmoothSteering`)**: Projects a dynamic pure-pursuit lookahead target along the smoothed polyline while applying smooth tangential slide vectors around nearby prop edges (`NavigationCollisionSystem` / `autoObstacles`), preventing corner snags on pillars, stalls, and doorway jambs.
3. **Exponential Velocity Integration (`stepSmoothVelocity`)**: Blends `(smoothMoveX, smoothMoveZ)` toward the desired steering vector over `dt`, eliminating 90° snap turns, jitter, and stair-stepping across both manual gamepad/WASD smoothing and Auto-Battler traversal.

---

### 16.3 Anti-Wall-Talk NPC Line-of-Sight & Transition Guard

Players and the Auto-Battler must physically enter the same room space and share a clear sightline before initiating dialogue with an NPC or Guardian.

- **`canInteractLineOfSight(...)` Verification Gate**:
  Every `[E]` / Auto-Battler NPC interaction check enforces three simultaneous preconditions:
  1. **Proximity Radius**: Euclidean XZ distance between Kaelen and the NPC lies within the NPC's interaction radius.
  2. **Settled Transition Cooldown (`exitCooldown <= 0.75`)**: Blocks stray interactions triggered immediately after crossing a room threshold before the player has settled inside the new scene.
  3. **Unobstructed Collider Sightline**: Casts a segment check across all static wall and solid prop colliders (`getRoomPropColliders` + perimeter partitions). Any wall or closed gatehouse barrier between Kaelen and the NPC returns `'blocked_by_wall'`, preventing cross-wall or cross-region dialogue exploits.
- **Automatic Mutual Facing**: Entering dialogue smoothly rotates Kaelen toward the speaking NPC and pivots the NPC to face Kaelen so conversations read cleanly in both Isometric and First-Person cameras.
- **S00 Starlight Raven Perch Alignment**: In the starting Sunken Courtyard (`S00`), Guildmaster Sable's **Starlight Raven** is positioned at the open plaza perch **`(-2.4, -2.8)`**, completely clear of gatehouse stonework and flanking masonry so both manual players and the Auto-Battler establish immediate unobstructed line-of-sight.

---

### 16.4 Studio Visual Transitions, Character Grounding & HUD Clarity

#### 1. Scene Transition Curtain, Zone Banner & Toast Hygiene
- **`220 ms` Midnight Transition Curtain (`#scene-transition-curtain`)**: Every room transition triggers a crisp `220 ms` dark-midnight crossfade curtain (`#scene-transition-curtain`) masking geometry swaps, cutaway updates, and camera recentering so scenes never pop abruptly.
- **Gothic Zone Title Card (`#hud-zone-banner`)**: Upon curtain lift, `#hud-zone-banner` animates in with the zone's canonical title and wing subtitle before fading gracefully out of the combat sightline.
- **Automatic Stale Toast Dismissal**: Transitioning between rooms immediately clears pending/stale notification toasts from the prior room so obsolete puzzle or pickup prompts never linger across thresholds.

#### 2. Character Grounding, Silhouettes & Atmospheric Lighting
- **Grounded Radial Contact Shadows (`createContactShadow`)**: Kaelen, every NPC, and every enemy rig receive a soft, floor-anchored radial contact shadow (`createContactShadow` at `Y ≈ 0.01 m`) that tracks XZ motion, visually pinning feet to stone tiles regardless of directional light angle.
- **Sculpted Multi-Part Victorian Gothic Enemies (`EnemyFactory`)**: Enemy archetypes in `EnemyFactory` feature layered multi-part silhouettes—layered cloaks, pauldrons, articulated limbs, halberd/lantern/rapier profiles, and emissive eye/ward accents—giving clear visual readability at isometric distance and close-up scrutiny in First-Person.
- **Architectural Perimeter Masonry (`BiomeDressing`)**: Scattered unlit geometric rock blobs in `BiomeDressing` are retired in favor of cohesive architectural perimeter masonry (buttresses, carved stone plinths, arched colonnades, wrought-iron railings, and sunken floor trim) tuned per biome.
- **Balanced Three-Point Lighting & Spring-Damped Isometric Camera (`Engine.ts`)**: `Engine.ts` establishes balanced three-point lighting pairing cool nocturnal moonlight key/rim illumination with warm amber hearth/brazier fill lights, while the isometric camera follows Kaelen via spring-damped interpolation (`setTargetSmooth`) to eliminate micro-stutter on movement start/stop.

#### 3. Non-Overlapping HUD Anchors & Consistent `X/55` Room Telemetry
- **Clear Bottom-Right Anchor (`#hud-autosave`)**: `#hud-autosave` is anchored cleanly clear of the Soft Clock widget so save confirmation badges never collide with time-of-day telemetry.
- **Unified `X/55` Fortress Room Count**: Both the **Citadel Chart** (`#hud-map-modal`) and the **Auto-Battler HUD** (`#auto-scene-label`) report discovery and campaign progression against the full canonical **`55`** fortress rooms (`X/55`), eliminating mismatched `1/50` vs `55`-scene counters.



#### Waystone Attunement (MZ1)

| Step | Behaviour |
|---|---|
| Proximity prompt | "Attune Waystone" within 2.4 m of an unattuned stone |
| [E] | adds the stone to mz1Attuned, toast "Waystone attuned (n/3)" |
| Visual | attuned stones pulse at 2.4 +- 0.35 emissive vs 1.15 idle |
| Complete | third stone solves PUZ_MZ1_WAYSTONES ("All three waystones sing") |

#### Transition Arrival Semantics

getTransitionSpawn(from, to, explicitSpawn?) returns, in order:
1. xplicitSpawn when the door data provides x/z;
2. the destination room's manifest spawn otherwise.

Room-entry heuristics (expanded-room offsets) were removed because they
disagreed with the manifest and the level suite. qa.spawnFor(scene) is now the
single source of truth for "where a transition lands".

#### Regression Notes (Phase 9q)

- Batching opt-out: rooms that animate authored props by node name
  (OW9, JC1, RC9, MZ1, WR1) skip atchStaticRoomMeshes; merging
  erased those names and silently froze the animations.
- Known open issue: OW9/JC1 currently build their authored prop group twice, so
  two overlapping copies exist and name lookups hit the static copy. Tracked as
  VK-P9-022; the duplicate-root guards are in place but the duplication happens
  at group level, upstream of them.

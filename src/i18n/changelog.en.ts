import type { ChangelogEntry } from '../utils/package.js';

/** English release notes keyed by version; dates and ordering come from the original changelog. */
export const CHANGELOG_EN: Record<string, Pick<ChangelogEntry, 'summary' | 'features' | 'bugfixes'>> = {
  '1.0.0': {
    summary: "First official release with offline pet raising, battle, chat, idle rewards and daily systems.",
    features: [
      "Create a player profile, receive and name a random starter pet.",
      "Six rarities: Common, Rare, Super Rare, Epic, Legendary, Mythic.",
      "19 species across Zodiac and Cute series.",
      "All pets can evolve from Common to Mythic.",
      "Turn-based wild and training battles with skills, element counters, buffs and debuffs.",
      "26 skills including basic, active, passive, ultimate, buff, debuff and healing skills.",
      "Six historical elements: Fire, Water, Wind, Lightning, Light and Dark, with counters.",
      "Intimacy, loyalty and mood companion systems.",
      "Rule-based chat uses personality, mood, time and special events.",
      "Offline rewards capped at 8 hours, affected by rarity, mood and talents.",
      "Daily check-in, first-action rewards, battle missions and login streak rewards.",
      "Rarity-based talents affect EXP, idle rewards, crit and training costs.",
      "Atomic local JSON save at ~/.pet-cli/save.json.",
      "Stamina regenerates automatically while offline.",
    ],
    bugfixes: [
      "Fixed passive skills, speed buffs and attack/defense statuses not taking effect.",
      "Corrected local-time date handling for login streaks and daily quests.",
      "Fixed incorrect package name/version in version info and update checks.",
      "Unified global package and CLI command as wangmiao-pet-game.",
    ],
  },
  '1.0.1': {
    summary: "Fixed startup after global installation and improved release path compatibility.",
    features: [
      "Unified package metadata reader for source, build and global installs.",
      "Improved metadata loading across installation paths.",
    ],
    bugfixes: [
      "Fixed package.json loading after global pnpm/npm installation.",
      "Fixed package paths in release version and help screens.",
    ],
  },
  '1.0.2': {
    summary: "Added short CLI commands for global installations.",
    features: [
      "Added wm command alias.",
      "Added p alias for play (wm p).",
      "Standardized -v and -h flags.",
    ],
    bugfixes: [
      "Fixed published bin configuration for aliases.",
      "Updated documentation examples.",
    ],
  },
  '1.0.3': {
    summary: "Simplified user documentation.",
    features: [
      "README focuses on game information, installation and launch.",
      "Simplified command examples.",
    ],
    bugfixes: [
      "Removed developer-only save implementation details from user documentation.",
    ],
  },
  '1.0.4': {
    summary: "Protected saves against incomplete settings-menu data and corruption.",
    features: [
      "Validate saves at startup and restore recoverable fields.",
      "Back up unrecoverable corrupt saves.",
    ],
    bugfixes: [
      "Fixed update-check returning undefined from Settings and overwriting the save with only lastExitTime.",
      "Safely return to new-save flow instead of crashing on corrupt saves.",
    ],
  },
  '1.0.5': {
    summary: "Corrected pnpm global installation instructions.",
    features: [
      "Unified npm and pnpm global installation examples.",
    ],
    bugfixes: [
      "Changed pnpm install -g to pnpm add -g.",
    ],
  },
  '1.0.6': {
    summary: "Improved companion progression, main screen, pet and monster content.",
    features: [
      "Improved readability of the main status panel.",
      "Added pet and monster information and expanded progression and battle.",
      "Restored save location in user documentation.",
    ],
    bugfixes: [
      "Improved chat, companion days and offline reward logic.",
      "Rebalanced growth and monsters for mid-to-late game pacing.",
    ],
  },
  '1.0.7': {
    summary: "Added pet utilities for time, calculator and stock quotes.",
    features: [
      "Added in-game time, calculator and stock tools.",
      "Stock and index quotes.",
      "Persistent utility fields in saves.",
    ],
    bugfixes: [
      "Added iconv-lite for quote text encoding.",
      "Improved main menu utility entry.",
    ],
  },
  '1.0.8': {
    summary: "Expanded pet utilities with trending news and IP location.",
    features: [
      "Renamed tools to Pet Utilities.",
      "Added Baidu, Douyin and Weibo trending lists.",
      "Added standalone IP location lookup.",
    ],
    bugfixes: [
      "Unified utility menu naming.",
      "Separated news and location services.",
    ],
  },
  '1.0.9': {
    summary: "Improved pet details and browsing trending news.",
    features: [
      "Restored full pet card with level, stats and talents.",
      "View trending news by individual platform.",
    ],
    bugfixes: [
      "Removed duplicate pet portrait on detail page.",
      "Restored missing pet info heading and details.",
    ],
  },
  '1.0.10': {
    summary: "Expanded trending news to more platforms.",
    features: [
      "Added 18 ranking sources including Weibo, Douyin, Baidu, Bilibili, SSPAI, Tencent News, GitHub and TapTap.",
      "Show all available sources and source count.",
    ],
    bugfixes: [
      "Improved CodeLife header compatibility with platform-specific fp, signaturekey and token.",
      "Improved fallback for missing titles and popularity.",
    ],
  },
  '1.0.11': {
    summary: "Improved pet portrait generation.",
    features: [
      "Generate 2D portraits based on species, rarity and personality.",
    ],
    bugfixes: [
      "Fixed portrait generation failures for some pets.",
    ],
  },
  '1.0.12': {
    summary: "Added IP-based location and weather forecasts.",
    features: [
      "Location now automatically fetches local live weather.",
      "Show conditions, temperature, humidity, wind, air quality, sunrise/sunset and daily forecast.",
    ],
    bugfixes: [
      "Fixed changelog loading in published packages.",
    ],
  },
  '1.0.13': {
    summary: "Major battle expansion: chain battles, bosses, elite hunts, 240 Stamina cap and broader rewards.",
    features: [
      "Chain 3/5/10 fights or until stamina runs out or defeat; +5% per win up to +50%.",
      "Six daily elemental bosses refresh every 24 hours with rich rewards.",
      "Three legendary weekly bosses refresh every 7 days.",
      "Repeatable Lv.50/100/150/200 milestone bosses cost Boss Tokens.",
      "Elite hunts cost 20 Stamina and drop rare materials.",
      "Normal battles have a 5% rare encounter chance.",
      "Stamina cap increased from 100 to 240; restores 10/hour.",
      "Added evolution materials, Skill Books, Mythic Fragments, Boss Tokens, chests and potions.",
      "Expanded enemy pool from 16 to 38, including elite and rare enemies.",
      "Expanded Battle menu with normal, elite, chain and boss challenge/status entries.",
    ],
    bugfixes: [
      "Migrated saves to v3, increased stamina cap and filled new resource fields.",
      "Bag shows all new resource types.",
    ],
  },
  '1.0.14': {
    summary: "All battles show turn-by-turn logs; defeats grant no rewards.",
    features: [
      "Normal, chain and boss fights now render turn by turn.",
      "Logs show player and enemy actions, turn ends, attacks, skills, ultimates, control, DoT and HP changes.",
      "Implemented active self-buffs, critical rate, speed, defense reduction, poison and burn.",
    ],
    bugfixes: [
      "No EXP, gold or drops on defeat or draw.",
      "Removed duplicate pet, monster and boss config blocks causing startup errors.",
      "Fixed stale status logs after expiration or defeat.",
    ],
  },
  '1.0.15': {
    summary: "Slower combat narration, fixed boss reset times and richer chat.",
    features: [
      "Added clearer action, phase and skill pauses.",
      "Daily bosses reset at 04:00; weekly bosses Monday at 04:00, shown in challenge status.",
      "Dynamic chat considers elemental temperament, growth, companion stage, series, level and activity counts.",
    ],
    bugfixes: [
      "Fixed rolling cooldown instead of calendar reset.",
      "Added periodStart to old boss records.",
      "Improved special dialogue triggers so they do not dominate chat.",
    ],
  },
  '1.0.16': {
    summary: "Completed gear acquisition with relics, light cones, forging and a starter equipment code.",
    features: [
      "Added Relic Cavern, Light Cone Tower and material dungeons.",
      "Gear affects combat and rewards, including set effects, elemental/boss damage, energy, last-stand shields and chain healing.",
      "Light Cone Cores support random forging and targeted exchange.",
      "One-time starter gear code grants six 3-star relics and Journey Start light cone.",
      "Bag displays relics and light cones with slot/star/set/lock filters.",
    ],
    bugfixes: [
      "Fixed potion cap constant crash.",
      "Migrated old currentPet saves to pets[] and equipment inventory.",
      "Fixed missing 2-piece bonus when 4-piece bonus activates.",
    ],
  },
  '1.0.17': {
    summary: "Fixed empty-slot relic comparison and rechecked equipment release.",
    features: [
      "Revalidated relics, cones, core exchange, codes and dungeon drops for release.",
    ],
    bugfixes: [
      "Fixed first relic preview crashing on empty slots.",
      "Handled empty equipment comparison without undefined.endsWith.",
    ],
  },
  '1.0.18': {
    summary: "Completed ascension, awakening and bond effects in all battles; merchant fixes.",
    features: [
      "Ascension, awakening and bond bonuses now apply consistently in single, boss and chain battles.",
      "Merchant refreshes locally at 04:00 with stable stock and purchase state.",
    ],
    bugfixes: [
      "Fixed chain combat missing allPets and bond attack, HP, speed and crit bonuses.",
      "Resolved remaining inconsistencies after ascension, awakening, bond and shop patches.",
    ],
  },
  '1.0.19': {
    summary: "Added daily developer fortune readings, fixed once generated.",
    features: [
      "Main menu Fortune shows developer almanac and companion message.",
      "Six fortune tiers, auspicious/avoid lists, hints, daily pet message, lucky number/color.",
      "Fortune topics include debugging, releases, git, npm, CI, bosses, chains, relics, forging and feeding.",
      "Resets 04:00; first daily draw persists in save.",
      "Old saves receive fortuneStatus.",
    ],
    bugfixes: [
    ],
  },
  '1.0.20': {
    summary: "Preserved equipped gear across reinstall and improved passive descriptions.",
    features: [
      "Stable equipment reference snapshots restore worn relics and cones on load.",
      "Detailed stat comparison shows readable light cone passive names and descriptions.",
    ],
    bugfixes: [
      "Fixed equipped gear clearing after global pnpm remove/add.",
      "Replaced internal passive IDs such as chain_heal with readable text.",
    ],
  },
  '1.0.21': {
    summary: "Added encrypted saves, integrity checks and severe-tampering reset.",
    features: [
      "AES-256-GCM saves with machine-derived key.",
      "HMAC-SHA256 integrity checks for external changes.",
      "Account-age plausibility checks for resources, progress and battles: CLEAN/SUSPICIOUS/SEVERE.",
      "Severe tampering resets progress while retaining ID, name and redeem records; backs up original save.",
      "Plaintext legacy saves upgrade automatically.",
    ],
    bugfixes: [
      "Fixed undefined summary ReferenceError in chain settlement.",
    ],
  },
  '1.0.22': {
    summary: "Expanded multi-pet collection and equipment growth, scoring and loadouts.",
    features: [
      "Pet list sorts by level, rarity, intimacy and name, with active switching.",
      "Pet codex tracks 12 Zodiac and 16 Cute species.",
      "Main menu shortcut shows pet count.",
      "Bond overview separates active and inactive, showing missing requirements.",
      "All active-pet flows follow the switched pet.",
      "13 one-time collection reward milestones.",
      "Three achievements per Zodiac/Cute series with persistent progress and claims.",
      "Automatic titles based on rarity, awakening, ascension, companionship, battles and intimacy.",
      "Single/bulk relic dismantling returns dust and gold; excludes locked/worn items.",
      "Relic enhancement costs dust and gold; dismantling supplies dust.",
      "Bulk dismantle trash, 3-star, 4-star or all eligible items with preview.",
      "One-click lock all 5-star relics and trash filtering.",
      "Gear comparisons show colored per-stat gains/losses.",
      "Role-based equipment recommendations respect locks and ownership.",
      "Historical light cone enhancement up to +10, +5% base stats per level, costs dust and gold.",
      "Save/view/apply/delete gear loadouts with conflict handling.",
      "Weighted main/substat scoring with S/A/B/C/D details.",
    ],
    bugfixes: [
      "Fixed recommendations overwriting locked gear.",
      "Fixed multiple pets wearing the same relic; manual transfer asks confirmation.",
    ],
  },
  '1.0.24': {
    summary: "Expanded long-term dungeons, economy, weekly rankings, endless tower and events.",
    features: [
      "Relic Cavern T1–T10 affects strength, star weights and drops; T9–T10 80% 5-star chance.",
      "Light Cone Tower T1–T10; high tiers yield 6–10 cores, direct cone drops rise 10% to 70%.",
      "Material dungeons split into gold, EXP, skill books and mixed.",
      "Rebalanced shop box/core prices to prioritize dungeon farming.",
      "Boss exchange adds dust; merchant offers books and dust.",
      "Dynamic recommended dungeon tiers by pet level and progression stage.",
      "Tier selector marks recommended tier, cost and description.",
      "Weekly and all-time ranking; weekly resets Monday 04:00.",
      "Endless Tower records highest floor and differentiates first/repeat rewards.",
      "Weekly rotating limited-attempt themed events with separate rewards.",
    ],
    bugfixes: [
      "Fixed EXP dungeon multiplier not included in actual settlement.",
    ],
  },
  '1.0.25': {
    summary: "Deepened builds and skill growth with specializations, elemental statuses and boss phases.",
    features: [
      "Skill Books and Gold level active/ultimate skills, improving damage, healing, debuffs, status hit and duration.",
      "Five specializations: Balanced, Burst, Sustain, Control and Tempo, affecting stats, multipliers, initial MP and strategy.",
      "Pet Management adds Skill Growth and Build Analysis.",
      "Analysis shows role, damage/survival/control, speed thresholds, skill growth, relic scores and gear synergy.",
      "Historical six-element status chains include Wet, Wind Mark, Shock, Light Blessing and Dark Corrosion.",
      "Boss phases add announcements, stat buffs, shields and rotations.",
      "Battle logs show skill levels, statuses and phase transitions.",
    ],
    bugfixes: [
      "Specialization switching unlocks at Lv.40.",
    ],
  },
  '1.0.26': {
    summary: "Expanded divine beasts, monster codex, contracts, event themes and gear.",
    features: [
      "Eight divine beasts: Qilin, Phoenix, Xuanwu, Zhuque, Pixiu, Dragon Turtle, Divine Eagle, Baihu General, integrated with collection and acquisition.",
      "Defeat corresponding elites/bosses then spend sigils and resources to recruit divine pets.",
      "Monster codex and collection overview track ownership, kills, missing targets and suggested goals.",
      "Pet and monster collection rewards include wild, elite, boss and total milestones.",
      "Expanded divine enemy pool with wild enemies, elites and daily/weekly bosses.",
      "Six rotating event themes with distinct rewards.",
      "Added Elemental Resonance, Master of Control, Divine Protection sets and three cones to dungeon/event pools and build tips.",
      "Divine filter and persistent codex page/filter state; old saves receive missing fields.",
      "Boss key b disguises any menu as a work terminal; any key returns.",
    ],
    bugfixes: [
      "Fixed divine achievement progress and claims.",
      "Event dungeons now award themed relics and cones as well as resources.",
    ],
  },
  '1.0.27': {
    summary: "Improved shortcuts, compensation, chests, boss information and save preservation.",
    features: [
      "Deep menus support m and Home return, plus b boss key.",
      "Boss mode simulates dependency installs, builds and downloads.",
      "Mailbox added with one-time 300 Jade, six 5-star relics and a 5-star cone.",
      "Added two one-time compensation redemption codes for 300 Jade and five chests.",
      "Open 1/5/all chests without keys.",
      "Boss challenge shows difficulty and recommendations.",
      "Added one-time 24 Stamina Potion compensation.",
    ],
    bugfixes: [
      "Preserved EXP, levels, gear drops and resources when leaving battle results via m, Home or b.",
      "Mail attachments now enter equipment inventory.",
      "Fixed inaccessible chests.",
      "Fixed relic upgrade targets is not defined crash.",
      "Boss cooldown starts only after victorious reward settlement.",
      "Removed automatic reset for suspicious saves; warn and retain backup.",
      "Added independent online/offline stamina regeneration timestamp and overflow cap.",
      "Fixed unhandled main-menu signal when returning from dungeon/boss.",
    ],
  },
  '1.0.28': {
    summary: "Reworked onboarding, return rewards, help, save management and statistics.",
    features: [
      "Staged tutorial covers growth, battles, dungeons, gear, shops and Fortune; review in Help.",
      "Return bundle for absence of seven days or more, based on days and pet level.",
      "In-game help covers resources, systems, dungeons, gear, reset rules and terms.",
      "Account, pet, challenge and resource stats panel.",
      "Back up, restore, export JSON and inspect saves in Save Management.",
      "Main menu organized into Pet, Adventure, Daily, Information & Tools and System sections with Collection shortcut.",
    ],
    bugfixes: [
      "Old saves receive onboardingCompleted and lastCatchupDate.",
    ],
  },
  '1.0.29': {
    summary: "Introduced separate player level and four-pet teams.",
    features: [
      "Independent player EXP curve capped at Lv.200.",
      "Four-pet team with add/remove/reorder/set leader.",
      "Team Management in main and pet menus.",
      "Profile allows changing Trailblazer name; pet names fixed.",
      "Player level and EXP progress in status panel.",
      "Battle menu previews all team members.",
      "Normal, elite, chain, boss and dungeon fights award player EXP equal to 30% of pet EXP.",
      "Leader automatically syncs activePetId.",
    ],
    bugfixes: [
      "Old saves receive playerLevel/playerTotalExp and default team; save v8.",
    ],
  },
  '1.0.30': {
    summary: "Chain battles support teams and preserve HP/MP across fights.",
    features: [
      "Teams of more than one fight together and carry individual HP/MP/exhaustion between rounds.",
      "Chain streak EXP/gold bonuses use team distribution and bonds.",
    ],
    bugfixes: [
    ],
  },
  '1.0.31': {
    summary: "Bosses and all dungeon modes support team battles.",
    features: [
      "Daily, weekly and level bosses support team EXP/drop settlement.",
      "Relic, cone and material dungeons support teams.",
      "Endless Tower and event dungeons support teams.",
      "Team battle loop handles boss phase transitions.",
    ],
    bugfixes: [
    ],
  },
  '1.0.32': {
    summary: "Independent player curve, unlocks and weighted pet EXP.",
    features: [
      "New player EXP curve; old saves migrate by level ratio.",
      "Dungeon tiers T1–T10 unlock by player level.",
      "Pet EXP weighted by survival/exhaustion.",
      "Feeding, training and chat give small player EXP.",
      "Stats panel shows level, cumulative EXP and neighboring curve.",
      "Save v9 adds team presets.",
    ],
    bugfixes: [
    ],
  },
  '1.0.33': {
    summary: "Expanded team bonds, resonance analysis and presets.",
    features: [
      "New team-specific, stackable bonds.",
      "Resonance and bond analysis plus up to five save/load/delete presets.",
    ],
    bugfixes: [
    ],
  },
  '1.0.34': {
    summary: "Four-pet starters, unified pet gear and Traces entry points.",
    features: [
      "New saves receive four random, preferably distinct pets; first wears Journey Start, with starter gear/materials.",
      "Pet Management groups Relics, Light Cones and Traces; Traces integrates skill upgrades and specialization.",
      "Help and docs standardize Relics/Light Cones/Traces terminology.",
      "Dev seed aligns full team, player EXP, fourth pet gear and trace levels.",
    ],
    bugfixes: [
    ],
  },
  '1.0.35': {
    summary: "Refreshed dev seed on launch and added global growth entry.",
    features: [
      "Source-only dev command overwrites separate wangmiao-dev save each run.",
      "Dev Trailblazer at Lv.200 for aligned unlocks.",
      "Global Relics/Light Cones/Traces selects a pet first; pet menu targets current pet.",
      "Growth menu titles show target; missing targetPetId opens picker.",
    ],
    bugfixes: [
    ],
  },
  '1.0.36': {
    summary: "Added target-specific gear and trace entry points to bag and pet list.",
    features: [
      "Bag growth entry selects target pet/character first.",
      "Pet list opens selected pet’s relics, cones or traces or switches active pet.",
    ],
    bugfixes: [
    ],
  },
  '1.0.37': {
    summary: "Action-value timeline, Paths, DoT stacks and follow-up mechanics.",
    features: [
      "Speed controls action frequency and advance/delay on timeline.",
      "Eight Paths for pets and enemies; old saves fill battlePath.",
      "Burn, poison and bleed stack; snake detonates DoT; wind slash can bleed.",
      "Hunt allies follow up after ally attacks; Destruction acts again after crits.",
      "Resonance panel suggests DoT/follow-up archetypes; build, help and codex show Paths.",
    ],
    bugfixes: [
    ],
  },
  '1.0.38': {
    summary: "Explicit enemy Paths and more reliable follow-up identity checks.",
    features: [
      "Scaled enemies set battlePath via inferEnemyPath.",
      "Low/mid-tier monsters have explicit Paths.",
      "Follow-up and extra action identity uses entityId/id consistently.",
    ],
    bugfixes: [
    ],
  },
  '1.0.39': {
    summary: "Added explicit Paths for all advanced tier2 enemies.",
    features: [
      "tier2BattlePaths.js maps all tier2 IDs.",
      "tier2 exports merge Paths with inferEnemyPath fallback.",
    ],
    bugfixes: [
    ],
  },
  '1.0.40': {
    summary: "Seven elements, weaknesses, Toughness and Break, with legacy migration.",
    features: [
      "Physical, Fire, Ice, Lightning, Wind, Quantum and Imaginary; legacy elements migrated.",
      "Enemy weaknesses, Toughness and Break; relics add Break Effect, efficiency and delay stats.",
      "Seven Break effects: bleed, burn, freeze, shock, wind shear, entanglement, imprisonment.",
      "Elementless player skills use pet element for Toughness.",
      "Save v10 retains element normalization.",
    ],
    bugfixes: [
    ],
  },
  '1.0.41': {
    summary: "Shared SP, individual Energy, queued ultimates, timeline logs and Techniques.",
    features: [
      "Each side has shared SP; basic attacks restore it and skills spend it under same AI/player rules.",
      "Individual Energy from attacking, being hit and kills; ultimates use Energy, not MP.",
      "Full Energy permits out-of-turn ultimate with a loop-prevention cap.",
      "Timeline logs show main turns, action progress, speed and push/pull.",
      "Selectable pre-battle Techniques add SP, Energy, delay enemies or break Toughness.",
      "Dungeons, challenges, bosses and chains share battleResourceContext.",
    ],
    bugfixes: [
      "Single-pet combat also offers Technique selection.",
      "Queued ultimates suppress energy/kill/SP recovery during that segment with explanation.",
      "Follow-up and extra-action logs align to timeline.",
    ],
  },
  '1.0.42': {
    summary: "Quantified team archetypes and unified battle event bus.",
    features: [
      "Scores Break, Super Break, crit, dual DPS, counter, control, summons, DoT and follow-up; recommends roles, SP, speed and missing slots.",
      "battleCtx.events and archetype logs shared by skills, Break, DoT and follow-ups.",
      "Super Break on broken targets, Preservation/Destruction counters and Remembrance summon synergy.",
      "Path bonds for Break/Super Break, dual DPS, control and memosprite resonance.",
      "Archetype information across resonance, build analysis, boss preview and codex.",
    ],
    bugfixes: [
      "Merged Nihility + Preservation into a single Break/Super Break bond to prevent double stacking.",
      "Reduced Super Break, counter and Remembrance coefficients; centralized tuning constants.",
    ],
  },
  '1.0.43': {
    summary: "Independent summons, Eidolons, major Traces and scripted character templates.",
    features: [
      "Memosprite and enemy drone join timeline independently, inherit configurable stats, receive buffs/advance/delay and can be targeted.",
      "memory_striker template has Eidolons 1–3, mem_spiral trace and mem_echo_link talent applied to combat and analysis.",
      "Wind Slash and slime skill hook examples; slime summons an ally at start.",
      "Save defaults for eidolon, characterTemplateId, traceMajorUnlocks and extraTalentUnlocks.",
    ],
    bugfixes: [
    ],
  },
  '1.0.44': {
    summary: "Three endgame modes, configurable environments, character linkage and naming/settlement consistency.",
    features: [
      "Endgame: Memory of Chaos three nodes/stars, Pure Fiction cumulative damage/waves, Apocalyptic Shadow boss/weakness stars.",
      "Environmental catalog handles buffs, affixes, Energy turbulence, half-team Path checks and minimum team size.",
      "unitLinkageRegistry maps species to skill/trace/Eidolon/semantic packages; showcase assembles pet/enemy displays.",
      "endgameState, cycle keys and save v12 aligned with normalization/migration/dev seed.",
      "One-time player-name repair uses legacy root names when distinct from pets.",
      "Normalize playerName and player.name; display Trailblazer when names conflict.",
      "Separate Trailblazer EXP and level-up logs from pet growth across activities.",
      "Cannot rename player to a pet name.",
    ],
    bugfixes: [
      "Fixed Trailblazer level-up messages mistakenly appearing to refer to pets.",
    ],
  },
  '1.0.45': {
    summary: "Added Stellar Jade, beginner/standard/limited Warps and first four collab characters and cones.",
    features: [
      "Player-facing crystals renamed Stellar Jade; save field retained.",
      "Warp menu supports single/ten pulls, history and 160 Jade ticket exchange.",
      "Beginner: regular passes, ten pulls cost eight, max 50 with 5-star pity.",
      "Standard: regular passes, 90/10 pity.",
      "Limited characters: special passes, shared 90/10 pity, 50/50 guarantee, Jing Yuan/Sparkle/Robin/Aventurine.",
      "Limited cones: special passes, shared 80/10 pity, 75/25, four banners.",
      "Existing pets enter pools by rarity; duplicates award Eidolons or Superimposition, maxed cone duplicates become dust.",
      "Changelog and version menu use chronological order.",
    ],
    bugfixes: [
    ],
  },
  '1.0.46': {
    summary: "First four Warp characters and cones integrated with team combat and builds.",
    features: [
      "Four characters have independent skills/hooks; Lightning Lord speed 60, skill +2 and ultimate +3 hits.",
      "Four limited cones’ base stats and warp passives apply in combat.",
      "Seven named relic sets recognized by build analysis.",
      "Team ally targets, Lightning Lord context, party crit and Aventurine shields/resistance.",
      "Warp dev seed provides four characters, cones and recommended sets.",
    ],
    bugfixes: [
    ],
  },
  '1.0.47': {
    summary: "Hard restart with save v14, Lv.1–80 pet/Light Cone/Trailblazer growth and star-based relic caps.",
    features: [
      "Old saves rejected and backed up; historical migration discontinued.",
      "Pet and cone EXP/ascension capped at 80; cones use level field.",
      "2–5-star relics start +0, caps +6/+9/+12/+15, substats every three levels.",
      "Tier2 enemies and evolution requirements compressed to Lv.1–80.",
      "Pet settlement uses shared EXP functions respecting breakthroughStage.",
    ],
    bugfixes: [
    ],
  },
  '1.0.48': {
    summary: "Launch mail, new redemption codes and refreshed onboarding/dev seeds.",
    features: [
      "One-time launch mail delivers Jade, relics and cones; single/all claim.",
      "Four new code groups for tickets/Jade, growth, gear materials and weekly materials; old aliases disabled.",
      "Name, tutorial and launch mail flow enables Warp and gear growth.",
      "Dev seeds align levels/resources and leave mail unclaimed for testing.",
    ],
    bugfixes: [
    ],
  },
  '1.0.49': {
    summary: "Team names and slot numbers, fixed pet names and source-only dev seed.",
    features: [
      "Saved team.name defaults to Team 1; team menu can edit and presets restore it.",
      "Team, pet list and battle preview consistently show slots #1–#4 and team members.",
      "Pet/character names are fixed; profile changes Trailblazer name only.",
      "Dev seed defaults to Jing Yuan/Sparkle/Robin/Aventurine with extra test pets.",
      "Dist never loads dev seed; seed generator rejects non-source runtime.",
    ],
    bugfixes: [
    ],
  },
  '1.0.50': {
    summary: "Bulk growth and automatic ascension for pets, Trailblazer, cones and Traces.",
    features: [
      "Growth Boost uses Travelers’ Guides for Trailblazer +1/+10/all/max Lv.80 and Condensed Aether for pets with automatic ascension.",
      "Cone +1/+10/material-cap/max with automatic ascension.",
      "Batch Traces upgrades consume Skill Books and Gold.",
      "Actual guide and material consumption reflected in bag and panels.",
      "Dev seed includes abundant materials, source-only.",
    ],
    bugfixes: [
    ],
  },
  '1.0.51': {
    summary: "Colored battle reports, information boards and action previews.",
    features: [
      "Unified colors for sides, skills, Break, DoT, Energy, queued ultimates and follow-ups.",
      "Boxed player/enemy intro, separated team settlement and boxed victory/defeat.",
      "Team turn preview and Path labels in battle state.",
      "Help glossary for SP, Energy, Break, follow-up, DoT and advance/delay.",
      "Removed inline battleLog colors in favor of presentation layer.",
    ],
    bugfixes: [
    ],
  },
  '1.0.52': {
    summary: "Bulk ticket exchange, automatic Jade top-up, instant Warp results and safe progression merge.",
    features: [
      "Bulk exchange 1/10/custom/max; pulls use tickets then top up at 160 Jade/ticket; beginner ten-pull costs eight.",
      "Insufficient funds shows tickets, gap and required Jade; categorized results, rate-up/off-banner, guarantees and duplicates recorded in history.",
      "Warp menus use main-list and withPromptSaveContext, support m return.",
      "Main-menu merge preserves maximum playerTotalExp if normalization fails.",
    ],
    bugfixes: [
      "Fixed Trailblazer level resetting to Lv.1 after chat or other menus.",
    ],
  },
  '1.0.53': {
    summary: "Improved instant Warp feedback and fixed growth/endgame menu flows.",
    features: [
      "Categorized single/ten-pull results with UP, off-banner, key guarantee events and duplicate settlement.",
      "Post-pull pity summary includes pool, beginner remaining pulls, standard pity and shared limited guarantees; waits for Enter.",
      "m returns from exchange, count, history and pool selection.",
      "Endgame menu shows team slots #1–#4 and supports m.",
    ],
    bugfixes: [
      "Fixed wrong promptActionMenu result handling, duplicate Back and exit in Growth Boost.",
      "Fixed false empty-team error from incorrect getTeamPets signature.",
    ],
  },
  '1.0.54': {
    summary: "Lightning Lord untargetable, HSR-style energy and inheritance.",
    features: [
      "Lightning Lord ignores targeting and damage, including AoE, follow-up and DoT.",
      "Inherits 1.15× ATK, 0.60× DEF, full crit stats, fixed speed 100.",
      "Only ultimate kills restore 10 Energy instead of 50; basic/skill kills no longer restore Energy.",
      "Sparkle/Robin/Aventurine effects exclude untargetable summons.",
    ],
    bugfixes: [
      "Stopped enemies targeting low-HP Lightning Lord.",
      "All DoT/Break/AoE damage respects untargetable/ignoreDamage.",
      "Target and ally-buff selection skips untargetable units.",
    ],
  },
  '1.0.55': {
    summary: "Energy per action, Lightning Lord hit cadence and public balance anchors.",
    features: [
      "Basic +20, skill +30, ultimate +5, hit +10 Energy; summons do not accumulate party Energy.",
      "Lightning Lord max 10 hits, resets to zero after action, waits when zero.",
      "Published HSR_LV80_TARGETS, HSR_ENERGY_RULE, HSR_JING_LORD and panel helpers in balance.config.",
    ],
    bugfixes: [
      "Fixed multi-hit skills restoring Energy for every hit.",
      "Fixed missing Lord hit cap, reset to three and zero-hit strikes.",
    ],
  },
  '1.0.56': {
    summary: "Expanded first collab mechanics, ten enemies, ten bosses and 1,600 Jade compensation.",
    features: [
      "Maxed dev seed: four Lv.80 E6 characters, ascension 6, evolution 5, max skills, Lv.80 S5 cones and six 5-star +15 relics each, player Lv.80.",
      "Lightning Lord uses randomized AoE scatter.",
      "Sparkle raises SP cap 5→7; ultimate adds team ATK 45%, CRIT DMG 24 and restores six SP.",
      "Robin ultimate advances whole team 100%, boosts attack and CRIT DMG 40 for three turns.",
      "Aventurine shields use revised skill/ultimate scaling and fate mark.",
      "Added ten HSR enemies including Silvermane Guards, Voidrangers, ice raptor, disciples, Mara-struck and Antimatter Legion.",
      "Ten HSR bosses including Svarog, Masked Fool, chairman, Phantylia, Lord Ravager, SAM, Argenti, stone lord, Doomsday Beast and Memory swordmaster; three join weekly pool.",
      "One-time 1,600 Jade compensation mail.",
    ],
    bugfixes: [
    ],
  },
  '1.0.57': {
    summary: "Introduced Simulated Universe exploration, blessings, resonance, curios, events, ornaments and weekly score.",
    features: [
      "Main menu Simulated Universe: choose Path, progress nodes, gather blessings/curios, defeat boss and settle.",
      "Eight Paths × five blessings × three rarities modify combat stats.",
      "Five matching blessings unlock Path Resonance, eight upgrade its formation.",
      "20 curios across five categories modify combat and exploration.",
      "Six node types and eight events with choices, rewards, costs, gambling and temporary buffs.",
      "Six planar sets drop for orb/rope from elites and bosses.",
      "Six weekly milestones award Gold, Jade, tickets and materials; Monday 04:00 reset, cap 5,000.",
      "Three worlds with HP carryover between nodes.",
      "Simulated Universe help explains Paths, blessings, resonance, curios, nodes, immersion and weekly score.",
      "Existing team participates using current SP, Energy, Break, follow-up and ultimate mechanics.",
    ],
    bugfixes: [
    ],
  },
  '1.0.58': {
    summary: "Fixed endgame presentation, set names, ticket validation, payments, tower rewards and bulk unlock.",
    features: [
      "Bag bulk unlock of all locked relics with confirmation.",
      "Tower skip-clear grants all unclaimed first-clear rewards and marks them cleared.",
      "Weekly reward display uses readable resource names.",
      "Relic and planar set names use getRelicSetName.",
      "All three endgame settlements formatted instead of raw JSON.",
    ],
    bugfixes: [
      "Fixed raw JSON in Apocalyptic Shadow.",
      "Fixed internal planar IDs in bag.",
      "Fixed NaN custom ticket exchange input.",
      "Protected payment planner against NaN on invalid input.",
      "Fixed skipped tower first-clear counts and low-floor replay status.",
      "Added missing resource labels for stamina, chests, potions, guides and character materials.",
    ],
  },
  '1.0.59': {
    summary: "Relic ownership/upgrade UI, missing set effects and 1,600 Jade compensation.",
    features: [
      "Relic picker shows current/other owner directly.",
      "Pet relic upgrade lists only worn, non-max relics.",
      "Added effective 4-piece bonuses for Keel, Salsotto and Vonwacq.",
      "One-time 1,600 Jade compensation mail.",
    ],
    bugfixes: [
      "Fixed ownership hidden until detail screen.",
      "Fixed pet upgrade listing entire bag.",
      "Fixed missing four-piece effects/descriptions.",
      "Mail preview uses display set names rather than internal IDs.",
    ],
  },
  '1.0.60': {
    summary: "Pet/Character naming, expanded Warp and Simulated Universe difficulties/events/blessings.",
    features: [
      "Renamed all player-facing Pet Management to Pet/Character Management.",
      "Silver Wolf Lv.999 preview is coming soon, never enters active pools or affects pity/results/history.",
      "SU difficulty I–IV before Path selection changes enemy stats, elites, bosses, rewards and blessing quality.",
      "SU status and settlement show difficulty.",
      "Added eight events, including auction, ancestral trial, decay, resonance, reactor, memory chapel, broken robot and preview whispers, with varied costs and rewards.",
      "Expanded all eight Paths with follow-up, DoT, Break, ultimate/Energy, shield/heal, summons and crit blessings.",
      "Added Acheron, Ruan Mei, Fu Xuan and Jingliu limited banners with shared pity.",
      "Updated SU help for difficulties, events, blessings, bosses and ornaments.",
    ],
    bugfixes: [
      "Centralized enemy scaling via BattleAdapter makeEnemy + scaleStats to fix high-world difficulty scaling.",
    ],
  },
  '1.0.61': {
    summary: "Added second signature cone set/builds, ownership UI, more boss tokens and repeatable SU purchases.",
    features: [
      "Added Along the Passing Shore, Past Self in Mirror, She Already Shut Her Eyes and I Shall Be My Own Sword with Warp, gear, combat passives and build hints.",
      "Completed second four character templates with Traces and relic, planar and main-stat recommendations.",
      "Bag, detail and cone switch lists show owner via equipmentOccupant helper.",
      "Increased token drops across all bosses and lowered exchange prices about 20%.",
      "SU trade station loops until leave, shows sold-out stock and allows browsing when short on Gold.",
      "Dev bag includes second four signature cones.",
    ],
    bugfixes: [
    ],
  },
  '1.0.62': {
    summary: "Fixed NaN Jade deduction, added chat target selection and raised boss token rewards.",
    features: [
      "Chat first lists all owned pets/characters.",
      "Pet list adds Collab Character filter.",
      "Codex series adds Collab Character.",
      "All boss token drops increased about 50%, exchange prices reduced about 20%.",
    ],
    bugfixes: [
      "Fixed bulk ticket exchange return causing NaN payment and clearing Jade.",
      "Fixed collab starter characters labeled Cute instead of Collab Character.",
      "Unified series labels with shared helper.",
    ],
  },
  '1.0.63': {
    summary: "Character-specific semantics and stable save paths.",
    features: [
      "Collab unit subtitle shows Path instead of pet personality.",
      "Character feeding/training uses preparation and simulation lines.",
      "If stable save missing, recover newest candidate from cwd/script folders or .pet-cli into ~/.pet-cli.",
      "wm, source, dist and save-path use same stable user folder.",
    ],
    bugfixes: [
      "Fixed starter collab characters displaying pet personalities.",
      "Fixed pet-style interaction text for characters.",
      "Recovered historical install saves to prevent unintended onboarding after reinstall.",
    ],
  },
  '1.0.64': {
    summary: "Pet/Character Management now targets a selected unit.",
    features: [
      "Select target before entering management instead of binding activePetId.",
      "Switch target within current menu.",
      "Target list shows series/Path, subtitle, leader and team slot.",
      "Help reflects select-target-first flow.",
    ],
    bugfixes: [
      "Fixed feeding, training, evolution and ascension using old single-pet flow.",
      "Fixed gear/Traces silently switching back to leader.",
    ],
  },
  '1.0.65': {
    summary: "Collab ultimate callouts, clearer action-value terms and 3,200 Jade compensation.",
    features: [
      "Eight collab characters have highlighted ultimate callouts for main and queued actions, including dedicated Jing Yuan line.",
      "Timeline snapshot uses Action Value/Speed, advance/delay shows Action Value X→Y.",
      "Follow-ups, extra turns, queued ultimates and archetype delay use consistent terms.",
      "Updated help glossary for timeline and ultimates.",
      "One-time 3,200 Jade compensation mail.",
    ],
    bugfixes: [
      "Replaced cryptic internal timeline abbreviations.",
      "Fixed old Action Bar wording in queued ultimate and follow-up logs.",
    ],
  },
  '1.0.66': {
    summary: "Trailblazer offline EXP and complete collab character voice events.",
    features: [
      "Offline rewards include Trailblazer EXP and level-up announcements.",
      "Eight collab characters get skill, ultimate activation/cast, Technique and victory lines.",
      "Victory lines added to normal, boss, dungeon, chain and SU fights.",
      "Highlighted log categories for ultimate activation/cast, skill, Technique and victory.",
    ],
    bugfixes: [
      "Fixed offline rewards omitting Trailblazer cumulative EXP.",
      "Fixed missing skill and victory lines beyond single ultimate callout.",
    ],
  },
  '1.0.67': {
    summary: "Added a persistent What to Eat Today utility.",
    features: [
      "Added food picker in Pet Utilities.",
      "Default choices: KFC, canteen and instant noodles.",
      "Random pick, add and remove choices.",
      "Persist settings.todayEatChoices.",
    ],
    bugfixes: [
      "Require at least two choices before random selection.",
    ],
  },
  '1.0.68': {
    summary: "Chinese/English localization, startup language and in-game switching.",
    features: [
      "New saves select Simplified Chinese or English and persist it.",
      "Settings switch language immediately.",
      "Main and submenu titles and common buttons localized.",
      "Added src/i18n t() and dictionaries.",
      "English mode hides Pet Utilities.",
      "Legacy saves default to Chinese.",
    ],
    bugfixes: [
      "Initialize language from save at main-menu entry.",
      "Localized return-to-main shortcut hints.",
    ],
  },
  '1.0.69': {
    summary: "Expanded battle, boss, dungeon and chain localization, persistent language and dungeon dictionaries.",
    features: [
      "Language immediately persists to settings.language; main menu/onboarding restore it; default Chinese.",
      "Boss challenge status, confirmations, difficulty, logs, settlement, drops and Enter prompts localized.",
      "Dungeon grouping uses stable IDs; tiers, costs, unlocks, settlement, recommendations and validation localized with dungeon dictionaries.",
      "Localized cards, combat boards, team status, summon arrivals, boss phases, statuses, weaknesses/Toughness and stats; elements, Paths and rarity use English labels.",
      "Added English display names for collab characters, summons, common enemies and skills across boards and team menus.",
      "Continued battle, chain, Warp, bag and help localization; English hides Pet Utilities.",
      "Updated 1.0.69 version, documentation and roadmap.",
    ],
    bugfixes: [
      "Fixed t() name collision in Warp upcoming-banner details.",
      "Fixed residual Chinese combat labels including battle start, side status, specialization, Lord arrival and elements.",
      "Fixed Chinese character, enemy and skill names leaking into English battle reports.",
    ],
  },
  '1.0.70': {
    summary: "Completed six-stage onboarding localization and starting-team display.",
    features: [
      "Added enOnboarding/zhOnboarding with all six tutorial stages.",
      "Localized save creation, welcome, name prompt, summoning, starting-team and gear tips.",
      "Starting-team series and personality labels follow selected language.",
      "Localized tutorial actions, Continue, Skip All and completion.",
    ],
    bugfixes: [
      "Fixed Chinese tutorial paragraphs in English mode.",
      "Fixed Chinese series/personality labels in English starting-team list.",
    ],
  },
  '1.0.71': {
    summary: "Completed bilingual divine contracts and team boss challenges.",
    features: [
    ],
    bugfixes: [
      "Localized hard-coded divine contract service messages.",
      "Localized hard-coded team level-boss error messages.",
    ],
  },
  '1.0.72': {
    summary: "Completed bilingual boss display, team archetype analysis and battle previews.",
    features: [
      "Added English display names for daily, weekly, level and divine bosses, common and collab enemies.",
      "Added English/Chinese boss descriptions, phases and mechanic hints.",
      "Localized team archetype labels, roles, missing slots and synergy recommendations.",
      "Boss previews use localized display names for characters and bosses.",
    ],
    bugfixes: [
      "Fixed Chinese boss names/descriptions in English previews.",
      "Fixed Chinese team archetype analysis in English mode.",
      "Fixed inconsistent character names between English battle entries and previews.",
    ],
  },
};

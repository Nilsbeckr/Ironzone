# How the enemy AI works

This document explains how the enemies in IRONZONE see, think, move, shoot and learn. It starts in plain language and gets more exact as you read on. Every number below is taken from the code.

*Deutsche Fassung: [README.md → So funktioniert die Gegner-KI](README.md#so-funktioniert-die-gegner-ki)*

**Contents**

1. [The short version](#1-the-short-version)
2. [What happens when you meet a bot](#2-what-happens-when-you-meet-a-bot)
3. [The loop: sense, decide, act](#3-the-loop-sense-decide-act)
4. [Seeing](#4-seeing)
5. [Hearing, being hit and call-outs](#5-hearing-being-hit-and-call-outs)
6. [Suspicion: "someone is over there"](#6-suspicion-someone-is-over-there)
7. [Deciding what to do](#7-deciding-what-to-do)
8. [Fighting](#8-fighting)
9. [When a bot is allowed to shoot](#9-when-a-bot-is-allowed-to-shoot)
10. [Aiming](#10-aiming)
11. [Moving and finding a way](#11-moving-and-finding-a-way)
12. [Learning](#12-learning)
13. [Difficulty levels](#13-difficulty-levels)
14. [Zombies and monsters](#14-zombies-and-monsters)
15. [Where the AI still gets help](#15-where-the-ai-still-gets-help)
16. [Testing it yourself](#16-testing-it-yourself)
17. [Which file does what](#17-which-file-does-what)

---

## 1. The short version

- **Bots use the same body as you.** The AI only "presses the keys": walk, turn, crouch, aim, pull the trigger. Bullets, recoil and injuries are calculated the same way for everyone.
- **A bot only shoots at someone it can actually see.** Walls, terrain, tree trunks, leaves, tall grass, smoke and water hide you. If less than about a fifth of your body is visible, it does not open fire.
- **Noticing you takes time.** Close, upright and running: almost instantly. Far away, crouched or half hidden: seconds, or never.
- **Every weapon has a maximum firing distance.** A bot with an assault rifle does not shoot beyond 75 m, one with a pistol not beyond 25 m.
- **Sounds and hits only make a bot suspicious.** It looks over, takes cover or comes to search. It never shoots at a suspicion.
- **Bots are not perfect shots.** They react late, aim wrong at first, correct themselves, and their hands always shake a little.
- **They learn a little, within limits, and forget it again.** Every match starts from zero.

There is no neural network. The AI is a set of readable rules, so every decision can be explained. The killcam shows the reason after each death, for example: *"Saw you for 1.3 s · 100 % of you visible · you were in its field of view"* (in German in the game).

## 2. What happens when you meet a bot

An example on "normal" difficulty. You stand in the open, 50 m in front of a bot that is looking your way:

| Time | What happens |
|---|---|
| 0.0 s | You step out from behind a house. The bot starts to make you out. |
| about 2 s | It has **noticed** you. It starts to turn its weapon and to aim, and calls out to team mates nearby. |
| about 4 s | Its **reaction time** is over and its weapon is on you. If it stands still and has a clear line of fire, it shoots. The first shots are often wide. |
| after that | It fires short bursts and gets more accurate. Then it stops, moves a few steps and stops again. |
| you duck behind a wall | It **stops shooting at once**. It remembers where you were last seen. |
| + 1–3 s | It keeps its weapon on that spot and waits. |
| after that | It walks over, crouches for the last few metres and searches the place. If it finds nothing, it returns to its task. |

These times were measured in the forest, where bushes and haze slow the bot down a little. If you had been **lying down** at the same distance, only half of the bots would have noticed you within 14 seconds, and those took about 5.5 seconds.

## 3. The loop: sense, decide, act

```mermaid
flowchart LR
  subgraph S["1 · Sense (every 0.2–0.32 s)"]
    A["See<br/>perceive()"]
    B["Hear<br/>hear()"]
    C["Feel<br/>onDamaged() / onNearMiss()"]
  end
  subgraph D["2 · Decide"]
    E["decide()"]
  end
  subgraph H["3 · Act (every frame)"]
    F["Walk, look around, aim<br/>update()"]
    G{"mayFire()?"}
    I["Shoot"]
  end
  A -- "enemy recognised" --> E
  B -- "only a suspicion" --> E
  C -- "only a suspicion" --> E
  M["Game mode:<br/>where to go"] --> E
  E --> F --> G
  G -- "all conditions met" --> I
  G -- "no" --> F
```

1. **Sense:** What do I see, hear or feel?
2. **Decide:** Fight, investigate, or carry on with my task?
3. **Act:** Walk, look around, aim and perhaps shoot.

Bots do not think in every frame. They think every 0.2 to 0.32 seconds, each at a slightly different moment. Only the check "can I still see my target?" runs more often, every 0.08 seconds. That way a bot stops shooting as soon as you are behind cover.

## 4. Seeing

Code: `src/ai/vision.js` (what is visible) and `perceive()` in `src/ai/bot.js` (what is noticed).

### Step 1: How much of you is visible?

The bot draws a line from its eye to **nine points on your body**: head, chest, belly, both shoulders, both knees and both shins. Each point has a weight; together they add up to 100 %.

Each line can be blocked or weakened:

| In the way | Effect |
|---|---|
| Wall, terrain, tree trunk, container, vehicle | blocks completely |
| Smoke | blocks completely |
| Water surface (you are under water) | blocks completely |
| Leaves and branches | weaken the view, depending on how dense the crown is at that spot |
| Tall grass | weakens the view close to the ground; above 0.75 m it hardly matters |
| Haze and fog | make you harder to notice with distance |

The leaf density comes from the tree models that are drawn, and the grass from the same rule that plants it. **What hides you on the screen also hides you from the AI.** A test tool compares the two with real rendered pixels (see [section 16](#16-testing-it-yourself)).

The result is a number between 0 and 1, the *visible share*:

- below **0.08**: the bot cannot notice you
- from **0.2**: enough to open fire (0.12 while a burst is already running)
- below **0.05**: a target it was already fighting is lost

### Step 2: Is the bot looking your way?

- Within ±35° of its view direction it sees normally.
- Out to ±78° it only sees you from the corner of its eye (40 % speed).
- Behind it, it sees nothing, unless you are closer than 1.8 m.

### Step 3: Noticing takes time

For each enemy the bot has an **awareness meter** that fills from 0 to 1. Only at 1 has it noticed you. When you disappear, the meter drains again in about three seconds.

How long it takes on "normal", when you are fully visible in clear air and the bot looks your way:

| Distance | standing | running | crouching | lying in the open |
|---|---|---|---|---|
| 10 m | 0.2 s | 0.1 s | 0.2 s | 0.3 s |
| 25 m | 0.4 s | 0.2 s | 0.5 s | 0.8 s |
| 50 m | 1.2 s | 0.5 s | 1.5 s | 2.7 s |
| 75 m | 2.4 s | 1.1 s | 3.2 s | never |
| 100 m | 4.2 s | 1.9 s | never | never |

These are the fastest possible times. A bot thinks only a few times per second (add up to 0.3 s), and bushes, grass and haze make it slower.

<details>
<summary><b>The formula</b></summary>

```
apparent distance  D = d / √(visible share · size)        size: standing 1, crouching 0.75, lying 0.4
speed              r = spot · view · haze / (0.15 + 0.8 · (D / 50)²)      per second
awareness          a ← a + r · Δt          noticed when a = 1
```

`spot` depends on the difficulty (0.6 to 1.3). The speed `r` is multiplied by:

| Situation | Factor |
|---|---|
| you move (faster than 1 m/s) | × 1.6 |
| you run (faster than 5 m/s) | × 2.2 |
| you fired without a silencer in the last second | × 2.5 |
| the bot is already suspicious of that place | × 1.6 |
| you are at a place you have often fired from (learning) | up to × 1.4 |

If the apparent distance is greater than the sight limit, the bot never notices you.

</details>

### The sight limit

A bot can make out a standing person up to **100 m** away: with a marksman rifle up to 130 m, with a sniper rifle up to 160 m. The map can lower this further: in the forest nobody sees farther than 120 m.

## 5. Hearing, being hit and call-outs

| What the bot perceives | Range | How exact |
|---|---|---|
| Gunshot | 110 m | rough direction and distance |
| Gunshot with silencer | 25 m | rough |
| Running steps | 15 m | rough |
| Walking upright | 7 m | rough |
| Crouching or lying | silent | – |
| Bullet passing close by | within 2.5 m | rough direction |
| Being hit | – | rough direction |
| Call-out from a team mate within 30 m | arrives after 0.8–1.8 s | accurate to about 3 m |

"Rough" means: the bot receives the place **with a deliberate error** that grows with distance. It does not know where you are, only where the sound seemed to come from.

## 6. Suspicion: "someone is over there"

Anything a bot hears or feels creates a **suspicion**: an approximate place and a reason. So does losing sight of you. Better hints replace weaker ones: shot < call-out < steps and near misses < being hit and having seen you.

A suspicion makes it look, take cover and search. **It is never a target for shooting.** For that, the bot has to see you again.

When it investigates, it goes through these steps:

1. **Under fire?** Look for cover first and stay there for 4–7 s.
2. **Wait and aim.** It points its weapon at the place for a moment (1.2–2.8 s if it had seen you there).
3. **Go there.** At walking speed, the last 13 m crouched.
4. **Search.** It looks to both sides for 3–4.8 s.
5. **Give up** and return to its task.

Distant shots (more than 45 m away) are only worth a short look. Otherwise all bots would run to the same firefight.

## 7. Deciding what to do

A bot is always in one of four states:

| State | When | What it does |
|---|---|---|
| `combat` | sees an enemy within range | takes cover, shoots, changes position |
| `hunt` | only has a suspicion | investigates (section 6) |
| `objective` | neither of the two | follows the game mode |
| `melee` | only has a knife left | runs at the enemy in a zigzag and stabs |

**Where does it go when nothing is happening?** That depends on the game mode (`assignGoal()` in `src/game/match.js`):

- **Conquest:** to a point worth taking or defending. Points where many team mates are already heading are less attractive. With little ammunition, it goes to its own point to resupply.
- **Team Deathmatch and Free for All:** to the last reported contact of its team, if that is less than 20 s old. Otherwise the map is searched in sections of 36 m, starting with those that nobody has visited for a while.
- **Campaign:** guards follow a patrol route or stand at a post. They do not know about you until they see or hear something, or find a body. After more than about a second of clear sight, or a loud shot nearby, the alarm goes off; suppressed weapons and the knife do not trigger it. If they lose you for about 45 s, they calm down again.
- **Battle Royale:** into the zone, to weapons lying around, then from place to place. 60 % of the bots are cautious and avoid distant fights.

**Weapons:** It reloads in quiet moments. If the rifle is empty it takes the pistol, and if everything is empty, the knife. If a hit to the arm makes it lose its weapon, it picks up the next one it finds.

## 8. Fighting

- **Closer than 14 m:** it shoots while moving and dodges sideways.
- **Farther away:** it behaves like a trained shooter: stop, shoot for 1.6–3.4 s, change position for 0.8–1.7 s, stop again.
- **Cover:** it looks for an obstacle of 0.75–1.75 m in height within 16 m and checks whether a bullet could reach it there. In cover it alternates between ducking and looking out. It prefers to reload behind cover.
- **Badly hurt** (less than 35 health): it looks for cover up to 26 m away and stays down for 3–6 s.
- **Under fire:** every bullet that hits or passes close by raises its *suppression* (0 to 1). It then reacts more slowly, aims worse and ducks more often.
- **Posture:** beyond 25 m it often kneels. With a sniper rifle, marksman rifle or machine gun it often lies down beyond 45 m.
- **Grenades:** only between about 10 and 32 m, only at a place where it sees you or last saw you, and never if a team mate is within 8 m of it.
- **Outranged:** if it sees someone shooting at it from beyond its own range, it does not shoot back. It leaves the line of fire.

## 9. When a bot is allowed to shoot

Before every shot, `mayFire()` checks this list. **All conditions must be met:**

- [x] It sees the enemy **right now**, at least 20 % of the body.
- [x] Its reaction time is over.
- [x] The enemy is within the maximum distance for its weapon.
- [x] The weapon is ready: not being drawn, and the bot is not sprinting or on the ground.
- [x] Beyond 14 m it is standing (almost) still.
- [x] It is not ducking behind its own cover.
- [x] The line of fire is clear, from the eye and from the muzzle. Glass may be in the way, walls may not.
- [x] No team mate is standing in the line of fire.

In addition, the weapon must be pointing almost exactly where it wants to aim.

**Maximum firing distance per weapon** (`ENGAGE` in `src/ai/bot.js`):

| Weapon | Distance | Weapon | Distance |
|---|---|---|---|
| Shotgun | 20 m | Assault rifle, bullpup rifle | 75 m |
| Pistol | 25 m | Machine gun | 80 m |
| Revolver | 30 m | Battle rifle | 90 m |
| Submachine gun | 40 m | Marksman rifle | 110 m |
| Assault rifle 39 | 70 m | Sniper rifle, anti-materiel rifle | 150 m |

## 10. Aiming

A bot aims at the **centre of what it can see**. If only your head and shoulders are visible above a wall, it aims there. Only in a few fights does it aim at the head on purpose (see section 13).

Its aim is made up of several errors, just as with a human:

1. **Reaction time:** 0.4–1.3 s depending on difficulty, with random variation, longer under fire.
2. **First error:** the first aim is off by 28–90 mrad. That is 1.5 to 4.5 m at 50 m. The error is larger at long range, under fire and when little of you is visible.
3. **Correction:** the error shrinks while it keeps aiming.
4. **Permanent shake:** it never disappears. It grows when the bot moves, when it stands instead of kneeling, when it does not use its sights, when it is under fire and when you move fast.
5. **Several shooters:** if other bots are already shooting at the same target, each of them shakes more: on "normal" 40 % more per additional shooter (at most three count). Otherwise a group would kill you at once.
6. **Recoil:** every shot pushes the aim up. When hit, the bot flinches and cannot shoot for a moment.

**Ballistics:** bullets need time to arrive and they drop. Bots use the same table as the game to lead a moving target and to aim higher at long range. On easier levels they only allow for part of it and therefore miss more often.

**Firing rhythm:** short bursts of 2–8 rounds at close range and 2–4 beyond 60 m, with pauses in between. Easier bots fire shorter bursts and pause longer, and every bot pauses longer at long range. Snipers only fire when their aim has settled.

**Turning:** the turn speeds up and slows down smoothly. It never snaps onto the target.

## 11. Moving and finding a way

Code: `follow()` and `update()` in `src/ai/bot.js`, path search in `src/ai/navgrid.js`.

- **Pace:** when all is calm, bots alternate between running (5–9 s) and walking (4–8 s). After contact with an enemy and while investigating they walk with the weapon ready.
- **Looking around:** they look left and right while walking, and straight ahead while running. Every 10–24 s they stop briefly and listen, sometimes crouched.
- **Map grid:** the map is divided into squares of 1 m. A square is walkable if the ground is solid, not too steep, not under water and not blocked by anything higher than 45 cm.
- **Path search:** the A\* algorithm finds the shortest way, which is then smoothed so that bots do not walk in a zigzag. Squares next to walls cost a little more, so they keep some distance. At most three searches run per frame, which keeps the game smooth.
- **Doors:** a door is narrower than the grid, so each door gets its own cell whose centre lies on the axis of the door. Bots walk through the middle of it and therefore reach the inside of houses. They stay on the ground floor.
- **Destruction:** if a wall or crate is destroyed, the grid is updated there.
- **Stuck?** First a step to the side, then a jump, then a new route.
- **Team mates** keep some distance from each other.

## 12. Learning

Code: `src/ai/learn.js`.

The bots share one small memory per match. It only watches **you**, the player, and has two parts.

**a) Places: "he likes to shoot from there"**

- The map is divided into squares of 12 m. Each hit you land from a square adds 0.35 to it, each kill adds 1, up to a maximum of 4.
- The value halves every **2 minutes**. At most 24 places are remembered.
- Effect: bots notice you up to 40 % faster there, and bots with nothing to do sometimes look in that direction for a second or two.

**b) Form: "he is dominating us"**

- A value between −20 % and +12 %. It makes the bots' reaction time and aiming errors against you slightly better or worse.
- Each of your kills raises it a little (0.8 percentage points at first, then less and less). After 10 kills about half the limit is reached.
- Each time a bot kills you, it drops by 5 percentage points.
- It halves every **3 minutes**.

**Why so little?** The enemies should react to you but stay beatable. They can never become much better than their difficulty level. With every new match the memory is empty.

## 13. Difficulty levels

All values are in the table `DIFF` in `src/ai/bot.js`:

| | Easy | Normal | Hard | Elite |
|---|---|---|---|---|
| Reaction time | 1.3 s | 0.9 s | 0.6 s | 0.4 s |
| First aiming error | 90 mrad | 65 mrad | 42 mrad | 28 mrad |
| Speed of correction | 0.8 /s | 1.1 /s | 1.6 /s | 2.2 /s |
| Permanent shake | 34 mrad | 24 mrad | 16 mrad | 9.5 mrad |
| Extra shake per additional shooter | 50 % | 40 % | 25 % | 10 % |
| Firing rhythm (length of bursts, shorter pauses) | × 0.65 | × 0.8 | × 0.9 | × 1.1 |
| Highest turning speed | 2.6 rad/s | 3.8 rad/s | 5.0 rad/s | 6.5 rad/s |
| Leads moving targets | 30 % | 50 % | 70 % | 90 % |
| Allows for bullet drop | 50 % | 70 % | 85 % | 100 % |
| Speed of noticing | × 0.6 | × 0.8 | × 1.0 | × 1.3 |
| Throws a grenade when possible (per decision) | 3 % | 6 % | 12 % | 20 % |
| Aims at the head on purpose (below 60 m) | 0 % | 0 % | 2 % | 5 % |

Difficulty does **not** change what a bot can see through, how far it shoots or how much damage its weapons do.

## 14. Zombies and monsters

Monster mode uses its own, simpler AI. It is meant to feel like instinct, not tactics. You defend a campfire at night, with only a weapon light.

### Zombies (`src/actors/zombie.js`)

Each zombie has one aim: **the fire** or **you**. In the first wave about 45 % head for the fire, later up to 70 %.

| Situation | A zombie notices you within |
|---|---|
| Darkness, light off | 13 m (about 10 m in the horror forest) |
| You sprint | at least 14 m |
| Light on, anywhere | 18 m |
| It is near the edge of your beam | 30 m |
| You shine the light straight at it | 48 m |
| It is on its way to the fire | 7 m at most |
| You are right next to it | 2.2 m, always |

Here, too, it has to be able to see you: walls, trunks and leaves hide you.

- **Hunting:** without contact, zombies in pursuit of you drift towards your area, not to your exact position. If they see you, they chase you. If they lose sight of you for 4 s, they go to the last place.
- **Biting:** it starts at 1.25 m and hits about half a second later, if you are still within 1.45 m. If you step back in time, it bites the air. A bite slows you down for a moment.
- **Types:** shamblers, fast walkers, runners (from wave 3) and crawlers.
- **Weak point:** the head. Shots to the body do only about half the damage. If you shoot its legs to pieces, it crawls on.
- **At the fire** they try to stamp it out. If it goes out, you have lost. It recovers slowly when nobody is near it.

### The large monster (`src/actors/monster.js`)

```mermaid
stateDiagram-v2
  [*] --> Stalk
  Stalk --> Roar: sees you
  Roar --> Charge: after 1.6 s
  Charge --> Attack: closer than 3 m
  Attack --> Charge: missed
  Charge --> Stalk: lost sight of you
  Attack --> Feed: caught you
```

- It appears from wave 2, patrols around the camp in the centre of the map and follows fresh traces of you.
- It sees you up to 28 m away, or up to 55 m if your light is on.
- The roar is your warning. It then charges at 5.7 m/s. **You are slightly faster when sprinting** (6.4 m/s).
- Before it strikes, it winds up for about half a second. A hit kills.
- The head is its weak point. Each leg you shoot off makes it 17 % slower and staggers it.

## 15. Where the AI still gets help

To be honest about it, there are a few places where the game helps the AI along. **None of them allows a bot to shoot at you.**

- **Team Deathmatch and Free for All:** if a team has had no contact for 45 s, a bot may be given a place 15–45 m away from a real enemy as its next destination. Otherwise matches on large maps would fall asleep.
- **Battle Royale:** when choosing a destination, an armed bot may head for the area (within about 18 m) of someone who has just shot at it or fired within 70 m.
- **Zombies** roughly know the area where you are. Otherwise the waves would never arrive. Zombies that fall far behind are moved closer again, out of your sight.
- **Recoil:** bots control their recoil better than a beginner would. In return they have the permanent shake.

What bots **never** have: sight through walls, more health, extra damage or rocket launchers in their loadout.

## 16. Testing it yourself

Start the game with `python3 start.py` and open this address to skip the menu:

```
http://127.0.0.1:8765/index.html?test&map=forest&mode=tdm&bots=10
```

Then, in the browser console:

```js
// Who shoots at what? Simulates 60 s of a match and checks every shot
const D = await import('/tools/duell.js');
D.shots(60);                                  // distance, visible share of the target, shots at hidden targets
D.duel({ d: 50, stance: 'prone', n: 10 });    // how long until a bot notices you and shoots?
D.danger({ d: 25, k: 3, strafe: true });      // how dangerous are three bots at 25 m if you dodge?

// Does the AI see what is on the screen? Compares it with real rendered pixels
const S = await import('/tools/sichttest.js');
const V = await import('/src/ai/vision.js');
S.compare(150, V.rule);                       // correlation between estimate and pixels (1 = identical)
```

The tools print their results with German names. `duell.js` reports, among others, `blind` (shots at hidden targets), `unter20Prozent` (targets less than 20 % visible) and `entfernung` (distance).

Results of the last measurement (forest, Team Deathmatch, 10 bots, 240 s of match time, old AI compared with the current one):

| | before | now |
|---|---|---|
| Shots at completely hidden targets | 34 % | 0 % |
| Shots at targets less than 20 % visible | 47 % | 6 % |
| Shots while running at targets beyond 14 m | 16 % | 0 % |

The remaining 6 % come from bursts that were already running when the target moved into cover: a bot finishes a burst down to 12 % visibility, and it checks its view every 0.08 s. On the other maps 0–1 % of the shots went at hidden targets.

## 17. Which file does what

| File | Task |
|---|---|
| `src/ai/bot.js` | the bot: perception, decisions, movement, aiming, shooting |
| `src/ai/vision.js` | how much of a body is visible from one point |
| `src/ai/navgrid.js` | map grid and path search (A\*) |
| `src/ai/learn.js` | the memory of a match |
| `src/game/match.js` | game modes; gives bots their next destination |
| `src/actors/soldier.js` | the body that bots and players share |
| `src/actors/zombie.js`, `src/actors/monster.js` | zombies and the large monster |
| `src/game/horde.js`, `src/game/campfire.js` | waves and campfire |
| `src/actors/killcam.js` | shows after your death who saw you and why |
| `tools/duell.js`, `tools/sichttest.js` | the tests from section 16 |

**Want to change something?** Make bots easier or harder: `DIFF`. Change how far they shoot: `ENGAGE`. Change how much they must see: `SEE_MIN` and `FIRE_MIN`. All of these are at the top of `src/ai/bot.js`.

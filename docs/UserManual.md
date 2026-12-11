# User Manual — Heroic Encounters

## Starting the game

- **Hosted:** open the link someone gave you. Nothing to install.
- **On your computer:** install Node.js 22.5+, then run `npm start` in the project folder and open <http://localhost:8080>.

Your progress and everything you create or import is saved in your browser. After the first visit the game also works offline. Use **Settings → Backup** to move it to another browser.

## Playing

**Tutorial:** on your first visit a pop-up offers the tutorial. It sends a ready-made party into Emberdeep Chasm: Koryne (damage) plus Thorne (tank) and Elara (healer) on trial. It's one gentle warm-up wave, with short hints that walk you through your first round (reading what enemies intend, giving each hero an action, aiming it, and executing the round), followed by the dungeon's boss. Your first run is always the tutorial: choose **Look around first** to explore, then start it from Home or Play when you're ready. Until you win it, the Play screen leads into the tutorial (lose, and you can try again); after that you choose your own party and dungeon.

**Account:** without an account the menu has just **Home** and **Play**. When you finish the tutorial (or win your first run) you're asked to create a free account; choose **Not now** and Home keeps a bar for it (a username and password, no email; it needs the community server, so not while offline). Once you're signed in the rest of the menu appears. Settings opens straight away and **Profile** once you've won the tutorial; the **Armory** (where you train heroes) unlocks at **level 2**, the **Daily Challenge** at **level 3**, and the **Workshop** and **Community** at **level 5**. Until then they're marked 🔒 with their level, and Home's Next goals shows how much renown is left. When the Armory, Workshop or Community opens, a bubble on the menu invites you in (one at a time), and your first visit gives a quick tour: training a hero in the Armory, making and sharing creations in the Workshop, and importing and browsing in the Community. Each editor has a guided tour too: the first time you press New hero, New enemy or New dungeon (or take up the Workshop tour's offer at its end), it remixes a built-in with you and walks through every section of the editor: Koryne for heroes (identity, stats, resistances, abilities and effects, death rattles, power rating), Kragmor for enemies (rank and behavior, and boss phases too), and Emberdeep Chasm for dungeons (rules, waves and their enemy pools, the boss). You can sign in any time with the **🔑 Sign in** button at the top.

1. **Play** → choose three heroes (click a card; click again to remove) and a dungeon.
2. Each round, every hero gets one action. Click a hero (or it's selected for you), pick an ability, then click a target if asked. Enemy cards show what they **intend** to do.
3. Press **Execute Round** (or Enter). Faster characters act first — the turn-order bar shows the order.
4. Clear each wave; survivors recover some health. Beat the boss to clear the dungeon.

**Keys:** `1`–`5` choose abilities, `Enter` executes the round, `Esc` cancels targeting. Hover a card or ability for full details.

**Combat basics:** damage = power × (1 + attack/100), reduced by the target's resistance to that school (%) and then its defense. Abilities with cooldowns recharge over rounds; the Basic Attack is always available. Watch for taunts (enemies must hit that character), stuns (lose your turn), immunities and boss phases.

## Daily challenge

With an account, from level 3, Home shows today's challenge: a fixed dungeon, team and twist — the same for every player. Win it for bonus renown and keep your streak going day after day. The first time it opens, a short tour on Home walks you through it: the twist, the set party (with trial heroes) and the reward.

## Progress

Every run earns **renown**, even a loss. Levels unlock new heroes, and clearing a dungeon unlocks the next, harder one. Achievements, hero mastery and the enemy codex are on the **Profile** page.

Heroes also level up on their own, up to level 10. Every hero in the party earns the run's renown as experience, and each level gives a **skill point**. Spend points in the **Armory**, which opens at player level 2 (from then on, **Train** also shows on the Play screen and run summary when a hero has points waiting):

| Stat | Per point | Most points |
|---|---|---|
| Health | +3 | 5 |
| Attack | +2 | 5 |
| Speed | +2 | 5 |
| Defense | +1 | 2 |

**Reset points** gives every point back for free. Trained stats count in normal runs; the daily challenge uses base stats so it's the same for everyone.

## Creating content (Workshop)

- **New hero / enemy:** set stats, pick a portrait and color, and add abilities (start from a template, then tweak). The preview card and power rating update as you type.
- **Hero roles come from abilities.** Whatever most abilities do sets the role: mostly healing makes a healer, mostly defense a tank, and mostly attacks a damage dealer. An even mix makes a **hybrid**.
- **Using custom heroes:** heroes you create or import can be taken into runs, and uploaded to the community, once you reach **player level 3**. You can design and share them by string or link before then.
- **Built-in dungeons** take built-in heroes, or custom heroes rated **Fair** or below (every built-in hero is Fair). Stronger custom heroes can still enter dungeons made by players.
- **Bosses:** set an enemy's rank to Boss to add phases — effects it gains when its health drops below a threshold.
- **New dungeon:** add waves, choose which enemies can appear in each wave and how many, then pick the boss.
- **Remix:** start from a built-in or imported item without changing the original.

## Sharing

- **Share** on any of your items gives a share string and a link. Friends paste either into **Community → Import**.
- **Publish to community** (when connected to a server and signed in; share strings and links need no account) gives a short code like `K7F2-QX9P` and lists it for everyone to browse.
- **Update published version** appears in **Share** after you edit something you published, and **Save & update community** does the same straight from the Edit screen. The code, likes and downloads stay the same, and players who imported it see **🔄 Update** under **Community**. Uploads from before accounts were required can't be changed, but your edits can go up as a new entry.
- **Remove from community** takes your upload down (from **Share**, or **🗑️ Remove** on the **Community** tab). **🗑️ Delete** in the Workshop removes your own copy and asks whether to take the upload down too. Players who already imported it keep their copy.
- Imports always show a preview first, are checked for errors, and never overwrite your own creations.

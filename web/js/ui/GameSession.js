import { DungeonRun, RunState } from '../engine/DungeonRun.js';
import { Random } from '../engine/Random.js';
import { createModifier } from '../engine/RunModifier.js';
import { DailyChallenge } from '../progression/DailyChallenge.js';
import { applyTraining } from '../progression/HeroLevels.js';
import { TUTORIAL_RUN } from '../progression/Onboarding.js';

const SAVE_KEY = 'run';
const SAVE_VERSION = 1;

/**
 * Holds the run in progress and the last team/dungeon picked, and knows how
 * to start a normal run or today's daily challenge. Screens ask the session
 * instead of building runs themselves (Single Responsibility).
 *
 * The run in progress is saved so a refresh or a closed tab doesn't lose it.
 * Rather than serializing every character, effect and cooldown, the save is
 * the recipe for the run (dungeon, party, seed) plus the orders the player
 * gave each round. A run is fully determined by its seed and those orders,
 * so replaying them rebuilds the exact same fight.
 */
export class GameSession {
  constructor(services, { adapter = services.adapter } = {}) {
    this.services = services;
    this.adapter = adapter;
    this.run = null;
    this.lastTeam = [];
    this.lastDungeonId = null;
    this.save = null; // { version, recipe, steps, check }
  }

  /** A run the player started and hasn't finished. */
  get hasActiveRun() {
    return Boolean(this.run && !this.run.isOver);
  }

  dailyChallenge() {
    return DailyChallenge.forDate(this.services.library);
  }

  startRun({ dungeonId, heroIds }) {
    const { library, progression } = this.services;
    const { profile } = progression;
    const problem = progression.partyProblem(library.get(dungeonId), heroIds);
    if (problem) throw new Error(problem);
    this.lastTeam = [...heroIds];
    this.lastDungeonId = dungeonId;
    const recipe = {
      kind: 'normal',
      dungeonId,
      heroIds: [...heroIds],
      // The training at the start of the run, so training later doesn't change a restored run
      heroPoints: Object.fromEntries(heroIds.map((id) => [id, structuredClone(profile.heroPoints(id))])),
      seed: Date.now() >>> 0,
    };
    return this.#begin(recipe);
  }

  /**
   * The tutorial run: a ready-made balanced party (tank, damage, healer) in
   * the first dungeon, cut down to one wave and the boss. The tank and healer are on trial, so the
   * usual party rules don't apply, as in the daily challenge.
   */
  startTutorial() {
    const { profile } = this.services.progression;
    const { dungeonId, heroIds, waves, modifier } = TUTORIAL_RUN;
    this.services.onboarding.startTutorialHints();
    // Next time, the Play screen starts from this party (the trial heroes drop out until unlocked)
    this.lastTeam = [...heroIds];
    this.lastDungeonId = dungeonId;
    return this.#begin({
      kind: 'tutorial',
      dungeonId,
      heroIds: [...heroIds],
      waves,
      modifier: structuredClone(modifier),
      heroPoints: Object.fromEntries(heroIds.map((id) => [id, structuredClone(profile.heroPoints(id))])),
      seed: Date.now() >>> 0,
    });
  }

  startDaily() {
    const daily = this.dailyChallenge();
    const recipe = {
      kind: 'daily',
      key: daily.key,
      dungeonId: daily.dungeonId,
      heroIds: [...daily.heroIds],
      seed: daily.seed,
      modifier: daily.modifierSpec,
    };
    return this.#begin(recipe);
  }

  endRun() {
    const run = this.run;
    this.run = null;
    this.#clearSave();
    return run;
  }

  // --- Encounters and rounds (shared by the combat screen and the replay) -----

  /** Start the next encounter: spawn the enemies and let them plan. */
  startEncounter({ replaying = false } = {}) {
    const combat = this.run.startEncounter();
    if (!combat) return null;
    if (!replaying) this.services.progression.recordEncounter(combat.enemies);
    combat.planEnemyActions();
    // Save the first wave as soon as it appears, so a reload before the first round keeps the run
    if (!replaying && this.save?.steps.length === 0) this.#writeSave();
    return combat;
  }

  /**
   * Note the heroes' orders just before a round resolves, so the round can
   * be replayed. Call before combat.beginRound().
   */
  recordOrders() {
    const combat = this.run?.combat;
    if (!combat || !this.save) return;
    const position = (character) => (character.isHero
      ? { side: 'hero', index: combat.heroes.indexOf(character) }
      : { side: 'enemy', index: combat.enemies.indexOf(character) });
    const orders = combat.queuedActions().filter((action) => action.actor.isHero).map((action) => ({
      hero: combat.heroes.indexOf(action.actor),
      ability: action.actor.allAbilities().indexOf(action.ability),
      targets: action.targets.map(position),
    }));
    this.save.steps.push({ type: 'round', orders });
  }

  /** Call after a round has resolved (and the enemies have planned the next one). */
  roundFinished() {
    this.#writeSave();
  }

  /** The party moves on from a cleared wave. */
  continueToNextWave({ replaying = false } = {}) {
    this.run.finishEncounter();
    const combat = this.startEncounter({ replaying });
    if (!replaying && this.save) {
      this.save.steps.push({ type: 'next' });
      this.#writeSave();
    }
    return combat;
  }

  // --- Saving and restoring -----------------------------------------------------

  /**
   * Rebuild a saved run, if there is one. Returns true when a run was
   * restored. A save that no longer replays to the same fight (its content
   * was changed or deleted) is dropped.
   */
  restore() {
    const save = this.adapter?.read(SAVE_KEY);
    if (!save) return false;
    try {
      if (save.version !== SAVE_VERSION) throw new Error('Old save format');
      const run = this.#buildRun(save.recipe);
      this.run = run;
      this.startEncounter({ replaying: true });
      for (const step of save.steps) {
        if (step.type === 'round') this.#replayRound(step.orders);
        else if (step.type === 'next') this.continueToNextWave({ replaying: true });
        else throw new Error(`Unknown step ${step.type}`);
      }
      if (JSON.stringify(this.#checksum()) !== JSON.stringify(save.check)) throw new Error('Replay diverged');
      this.save = save;
      if (save.recipe.kind === 'normal' || save.recipe.kind === 'tutorial') {
        this.lastTeam = [...save.recipe.heroIds];
        this.lastDungeonId = save.recipe.dungeonId;
      }
      return true;
    } catch {
      this.run = null;
      this.save = null;
      this.#clearSave();
      return false;
    }
  }

  #begin(recipe) {
    this.run = this.#buildRun(recipe);
    this.save = { version: SAVE_VERSION, recipe, steps: [], check: null };
    this.services.progression.recordRunStart(this.run);
    this.#writeSave();
    return this.run;
  }

  #buildRun(recipe) {
    const { library } = this.services;
    const definition = library.get(recipe.dungeonId);
    if (!definition) throw new Error('Dungeon missing');
    // The tutorial plays only the first `waves` waves before the boss
    const dungeon = recipe.waves ? { ...definition, waves: definition.waves.slice(0, recipe.waves) } : definition;
    const party = recipe.heroIds.map((id) => {
      const hero = library.instantiate(id);
      if (!hero) throw new Error('Hero missing');
      // Daily runs use base stats so the daily is the same for every player
      return recipe.kind === 'daily' ? hero : applyTraining(hero, recipe.heroPoints?.[id] ?? {});
    });
    return new DungeonRun({
      dungeon,
      party,
      enemyFactory: library.enemyFactory,
      rng: new Random(recipe.seed),
      modifiers: recipe.modifier ? [createModifier(recipe.modifier)] : [],
      tags: recipe.kind === 'daily' ? { daily: recipe.key } : recipe.kind === 'tutorial' ? { tutorial: true } : {},
    });
  }

  #replayRound(orders) {
    const { run } = this;
    const combat = run.combat;
    if (!combat) throw new Error('No combat to replay');
    const at = ({ side, index }) => (side === 'hero' ? combat.heroes : combat.enemies)[index];
    for (const order of orders) {
      const hero = combat.heroes[order.hero];
      const ability = hero?.allAbilities()[order.ability];
      const targets = order.targets.map(at);
      if (!ability || targets.some((target) => !target) || !combat.replaceAction(hero, ability, targets)) throw new Error('Order rejected');
    }
    if (!combat.beginRound()) throw new Error('Round could not start');
    let step;
    while ((step = combat.executeNextAction()) !== null) run.record(step.results);
    const round = combat.roundNumber;
    run.record(combat.finishRound(), round);
    if (!combat.isOver()) combat.planEnemyActions();
  }

  /** Health of everyone in the fight: a cheap check that a replay matched the original. */
  #checksum() {
    const { run } = this;
    return {
      state: run.state,
      wave: run.waveIndex,
      round: run.combat?.roundNumber ?? 0,
      party: run.party.map((hero) => hero.health),
      enemies: run.combat?.enemies.map((enemy) => enemy.health) ?? [],
    };
  }

  #writeSave() {
    if (!this.save || !this.run || !this.adapter) return;
    const combat = this.run.combat;
    // Only a cleared wave pauses on a finished fight; a lost fight or a beaten boss ends the run.
    const runEnding = combat?.isOver() && !(combat.heroesWon() && !this.run.isBossWave);
    if (this.run.state === RunState.WON || this.run.state === RunState.LOST || runEnding) {
      this.#clearSave();
      return;
    }
    this.save.check = this.#checksum();
    this.adapter.write(SAVE_KEY, this.save);
  }

  #clearSave() {
    this.save = null;
    this.adapter?.remove(SAVE_KEY);
  }
}

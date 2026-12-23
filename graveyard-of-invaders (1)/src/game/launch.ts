import { Game, GameOpts, enhance } from './core';
import { Infantry } from './infantry';
import { Flight } from './flight';
import { TankMode } from './tank';
import { AirDefense } from './aa';

export function launch(opts: GameOpts): Game {
  const game = new Game(opts);
  const m = opts.mission;
  if (m.mode === 'infantry') game.mode = new Infantry(game, m.variant);
  else if (m.mode === 'flight') game.mode = new Flight(game);
  else if (m.mode === 'tank') game.mode = new TankMode(game, m.variant);
  else game.mode = new AirDefense(game);
  if (opts.settings.quality !== 'low') enhance(game.scene);
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
  game.start();
  return game;
}

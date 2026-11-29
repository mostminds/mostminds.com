// The Carnival of Chaos: its mini-games. A STUB laid down by the MAP agent so the mode's guarded import finds a
// file; the GAMES agent owns this file and replaces it. Register each game kind with carnival.js, either by
// calling registerGame(kind, impl) at the top level (import { registerGame } from './carnival.js': only call
// functions from it at the top level, the import is a cycle), or by exporting registerGames(register).
// impl: { init?(b, item, zone), tick?(b, item, zone), unit?(b, u, item, zone), onEvent?(b, e, item, zone) }.
export function registerGames(register) { void register; }

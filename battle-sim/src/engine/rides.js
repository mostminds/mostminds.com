// The Carnival of Chaos: its rides. A STUB laid down by the MAP agent so the mode's guarded import finds a
// file; the RIDES agent owns this file and replaces it. Register each ride kind with carnival.js, either by
// calling registerRide(kind, impl) at the top level (import { registerRide } from './carnival.js': only call
// functions from it at the top level, the import is a cycle), or by exporting registerRides(register).
// impl: { init?(b, item, zone), tick?(b, item, zone), unit?(b, u, item, zone), onEvent?(b, e, item, zone) }.
export function registerRides(register) { void register; }

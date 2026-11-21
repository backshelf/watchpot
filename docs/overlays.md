# Overlays

`defineOverlays` lets a later tier send the player back into an earlier area under a toggleable or goal-driven **rule overlay** without duplicating the area or building bespoke state machines.

## Modes

- `"perTarget"` (default): each target area (`target`) can hold its own active overlay independently.
- `"exclusive"`: only one overlay can be active at a time across the entire game.

## Usage

See [examples/overlays.ts](examples/overlays.ts) for a complete example.

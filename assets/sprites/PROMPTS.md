# RIFT VFX atlas generation

Generated with the built-in ImageGen tool (not the API/CLI). The selected source is `source/rift-fx-additive-v1.png`. Two earlier transparency drafts were discarded; their generated originals remain in the generator's output directory.

## Final production prompt

```text
Use case: stylized-concept. Asset type: RIFT sci-fi game VFX sprite atlas for additive GPU particles.
Generate one precisely aligned square FOUR BY FOUR grid of sixteen isolated bright white emissive effects on a PERFECTLY FLAT PURE BLACK (#000000) background. This is a production texture, not a mockup.
All sixteen equal cells have identical centers at the middle of their tile. Every effect must fit within the middle 72% of its tile, leaving generous pure black padding. Absolutely no effect or glow in any gutter. Uniform tile sizing. No grid lines.
Row 1: four chronological frames of plasma muzzle flash: small ignition, full six-point sharp flare, broken flare, dissipating flecks.
Row 2: four chronological frames of bullet impact: hot star spark, expanding radial shockwave, large thin broken ring, dissipating sparks.
Row 3: four chronological frames of void elimination: compact faceted energy, explosive angular shards and arcs, larger fractured ring, disappearing angular fragments.
Row 4 left to right: single narrow faceted crystal shard; thin elongated electric spark; soft circular luminous halo; small curling energy wisp.
Style: gorgeous polished futuristic combat VFX, luminous near-white energy with faint icy cyan edges, high contrast crisp cores, smooth short-range glow, readable clean shapes at small sizes. All details belong to the isolated effects; absolutely no clouds, broad haze, noise, surface, environment, shadows, text, labels, checkerboard, borders, logos or watermarks. Pure black between the sixteen sprites. Image should be square and the 4 by 4 packing mathematically regular.
```

## Runtime packaging

Run `npm run assets:sprites` to reproduce both WebP atlases and their JSON manifest from the selected source. This step resizes and encodes the generated artwork; it does not generate replacement artwork. Black is intentionally transparent under the game's additive blend mode. The runtime uses a single instanced quad batch for sprite particles, muzzle flashes, impact animations and beam tracers.

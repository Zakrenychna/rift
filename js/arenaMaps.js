// Map coordinates are centered on x=200. Each layout is deliberately authored
// for a different combat rhythm; blocks are also the authoritative nav cover.
export const arenaMaps = {
  nexus: {
    identity: "Nexus / futuristic orbital warzone",
    architecture: "orbital",
    blocks: [
      [190, -10, 10, 2, 3],
      [210, 10, 10, 2, 3],
      [186, 6, 3, 9, 2.7],
      [214, -6, 3, 9, 2.7],
      [200, -6, 5, 5, 4.5],
      [180, -16, 4, 4, 2.7],
      [220, 16, 4, 4, 2.7],
    ],
    hull: "#69777c",
    trim: "#86d1d1",
    paint: "#ca8942",
    deck: "#52585b",
    horizon: "#bdc4c8",
    sky: "#627e9a",
    zenith: "#192b44",
    sun: "#ffe6ce",
  },
  crossfire: {
    identity: "Meridian / Earth modern warfare district",
    architecture: "city",
    blocks: [
      [185, -18, 7, 5, 7],
      [196, -18, 5, 5, 4],
      [215, -18, 8, 5, 8],
      [185, 18, 8, 5, 6],
      [205, 18, 6, 5, 9],
      [216, 18, 7, 5, 5],
      [190, -3, 3, 8, 3],
      [210, 3, 3, 8, 3],
      [200, -7, 5, 3, 2],
    ],
    hull: "#968e83",
    trim: "#adbec2",
    paint: "#d3a659",
    deck: "#545556",
    horizon: "#d2c6b6",
    sky: "#8297a8",
    zenith: "#405269",
    sun: "#ffdfbd",
  },
  pillars: {
    identity: "Whiteout / Earth arctic military outpost",
    architecture: "alpine",
    blocks: [
      [183, -16, 7, 7, 4],
      [195, -16, 3, 3, 6],
      [216, -16, 8, 6, 5],
      [183, 0, 3, 12, 3],
      [200, -7, 7, 4, 2],
      [216, 1, 3, 13, 4],
      [184, 17, 8, 6, 6],
      [195, 18, 3, 3, 4],
      [216, 17, 8, 7, 5],
    ],
    hull: "#a2aeb3",
    trim: "#98b6cb",
    paint: "#c5512d",
    deck: "#a7b1b5",
    horizon: "#d3d9dc",
    sky: "#8297ae",
    zenith: "#44546d",
    sun: "#f8f5ee",
  },
  arena: {
    identity: "Tidebreak / Earth tropical warzone",
    architecture: "island",
    blocks: [
      [182, -17, 8, 4, 2],
      [193, -19, 4, 7, 3],
      [214, -18, 9, 4, 2],
      [184, -1, 4, 8, 2],
      [199, -7, 8, 5, 3],
      [215, 1, 4, 9, 2],
      [184, 17, 9, 4, 3],
      [205, 18, 5, 7, 2],
      [217, 17, 8, 4, 3],
    ],
    hull: "#858369",
    trim: "#80ad9e",
    paint: "#e2ae66",
    deck: "#aa9472",
    horizon: "#d3ddd9",
    sky: "#6f9bad",
    zenith: "#314e67",
    sun: "#fff0d2",
  },
  foundry: {
    identity: "Cinderworks / futuristic weapons foundry",
    architecture: "industrial",
    blocks: [
      [184, -19, 9, 3, 4],
      [196, -19, 3, 8, 4],
      [215, -18, 8, 4, 5],
      [184, 0, 3, 13, 3],
      [192, -6, 2, 4, 9],
      [200, -6, 12, 3, 2],
      [208, -6, 2, 4, 9],
      [216, 1, 3, 12, 4],
      [184, 19, 8, 3, 5],
      [204, 19, 3, 8, 4],
      [216, 19, 8, 3, 3],
    ],
    hull: "#8b6752",
    trim: "#f39b53",
    paint: "#d68b37",
    deck: "#4e4844",
    horizon: "#c89e82",
    sky: "#7f6e66",
    zenith: "#393d49",
    sun: "#ffc595",
  },
  dunes: {
    identity: "Redglass / Earth desert war ruins",
    architecture: "desert",
    blocks: [
      [183, -16, 8, 5, 2],
      [197, -20, 5, 3, 1.5],
      [218, -14, 9, 6, 2],
      [185, 1, 5, 4, 2],
      [199, -9, 4, 8, 2.5],
      [214, 4, 7, 4, 1.5],
      [183, 16, 9, 5, 2],
      [205, 19, 5, 3, 1.5],
      [219, 16, 7, 6, 2.5],
    ],
    hull: "#bf9e79",
    trim: "#dec09a",
    paint: "#9d5431",
    deck: "#b19776",
    horizon: "#dec8ac",
    sky: "#829dab",
    zenith: "#486379",
    sun: "#ffe5bd",
  },
  ruins: {
    identity: "Ashen Vale / Earth wartorn village",
    architecture: "ruins",
    largeScale: 1.9,
    houses: [
      { x: -12, z: -12, w: 15, d: 13, height: 9, door: "south" },
      { x: 13, z: -12, w: 15, d: 13, height: 9, door: "south" },
      { x: 0, z: 13, w: 18, d: 14, height: 9.5, door: "north" },
    ],
    blocks: [
      [179, 2, 4, 7, 2],
      [193, -1, 3, 6, 2],
      [221, 2, 4, 7, 2],
      [182, 19, 5, 3, 1.5],
      [218, 19, 5, 3, 1.5],
      [196, -23, 3, 3, 10],
    ],
    trenches: [
      { x: 0, z: 0, length: 51, width: 3.2, angle: 0.12 },
      { x: -18, z: -19, length: 25, width: 3.5, angle: 0.78 },
      { x: 19, z: 18, length: 25, width: 3.5, angle: 0.78 },
      { x: -19, z: 19, length: 18, width: 3, angle: -0.58 },
    ],
    hull: "#8b7d6f",
    trim: "#d49561",
    paint: "#b8a189",
    deck: "#685948",
    horizon: "#bfb0a0",
    sky: "#777c82",
    zenith: "#454958",
    sun: "#ffcf9c",
  },
  relay: {
    identity: "Farpoint / futuristic orbital shipyard",
    architecture: "space",
    blocks: [
      [185, -18, 10, 3, 5],
      [200, -16, 3, 9, 8],
      [215, -18, 10, 3, 5],
      [185, 18, 10, 3, 5],
      [203, 16, 3, 9, 8],
      [215, 18, 10, 3, 5],
      [187, 0, 3, 10, 3],
      [213, 0, 3, 10, 3],
      [200, -7, 6, 4, 4],
    ],
    hull: "#627080",
    trim: "#84b9ca",
    paint: "#cf9c5a",
    deck: "#454c54",
    horizon: "#8f9fae",
    sky: "#445d77",
    zenith: "#0e192f",
    sun: "#dbe5ed",
  },
  frontline: {
    identity: "No Man's Land / Earth frontline",
    architecture: "battlefield",
    blocks: [
      [183, -18, 8, 5, 2],
      [198, -18, 10, 4, 2],
      [216, -18, 8, 5, 2],
      [188, -4, 4, 9, 2.5],
      [211, 0, 5, 8, 2],
      [185, 17, 9, 5, 3],
      [205, 18, 5, 8, 2],
      [216, 17, 9, 5, 2.5],
      [199, -7, 5, 4, 1.5],
    ],
    hull: "#827c68",
    trim: "#cca87c",
    paint: "#bc9d6b",
    deck: "#6e634d",
    horizon: "#bbb7a9",
    sky: "#76848c",
    zenith: "#484f5b",
    sun: "#ffe5c7",
  },
  canopy: {
    identity: "Greenline / Earth jungle outpost",
    architecture: "jungle",
    blocks: [
      [183, -17, 7, 5, 2.4],
      [199, -19, 8, 4, 2],
      [215, -16, 6, 7, 3],
      [186, 0, 5, 8, 2],
      [207, 1, 4, 12, 2.5],
      [216, 2, 7, 5, 2],
      [184, 17, 8, 5, 2.5],
      [205, 18, 6, 4, 2],
      [216, 17, 8, 5, 3],
    ],
    hull: "#71765a",
    trim: "#a8b689",
    paint: "#c2a263",
    deck: "#6c674b",
    horizon: "#c4cbb6",
    sky: "#718f93",
    zenith: "#3e5664",
    sun: "#ffeaca",
  },
};

export const CENTER_X = 200;
export const AREA_MULTIPLIER = 24;

export function sequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function mapExtent(name, teamSize = 3) {
  const teamScale = teamSize < 3 ? 0.8 : teamSize > 3 ? 1.22 : 1;
  return 26 * (arenaMaps[name].largeScale || 1.3) * teamScale * Math.sqrt(AREA_MULTIPLIER);
}

export function houseSegments(map) {
  const pieces = [];
  for (const house of arenaMaps[map].houses || []) {
    const { x, z, w, d, door, height: h } = house;
    const cx = CENTER_X + x,
      wall = 0.9,
      gap = 3.6;
    const front = door === "south" ? d / 2 : -d / 2;
    pieces.push(
      [cx - w / 2, z, wall, d, h],
      [cx + w / 2, z, wall, d, h],
      [cx, z - front, w, wall, h],
      [cx - (w + gap) / 4, z + front, (w - gap) / 2, wall, h],
      [cx + (w + gap) / 4, z + front, (w - gap) / 2, wall, h],
    );
  }
  return pieces;
}

// Both the rendered ramp and the character controller use these exact edges.
export function houseRamp(house) {
  const dir = house.door === "south" ? -1 : 1;
  return {
    x: CENTER_X + house.x + house.w * 0.29,
    width: 3.4,
    height: 3.2,
    start: house.z - dir * house.d * 0.35,
    end: house.z + dir * house.d * 0.15,
    dir,
  };
}

export function houseFloorHeight(map, x, z) {
  for (const h of arenaMaps[map].houses || []) {
    if (Math.abs(x - CENTER_X - h.x) > h.w / 2 || Math.abs(z - h.z) > h.d / 2) continue;
    const ramp = houseRamp(h);
    if ((z - ramp.end) * ramp.dir >= 0) return ramp.height;
    if (Math.abs(x - ramp.x) <= ramp.width / 2)
      return ramp.height * Math.max(0, (z - ramp.start) / (ramp.end - ramp.start));
  }
  return 0;
}

// Edges used only by ground navigation. A bot may enter an upper floor
// via the ramp, but a straight line across the edge is not a walking route.
function houseLedges(house) {
  const { x, start, end, width, dir } = houseRamp(house);
  const edges = [];
  for (const side of [-1, 1]) {
    const rail = x + (side * width) / 2;
    const wall = CENTER_X + house.x + (side * house.w) / 2;
    // Leave the first step open so a grid node can enter the ramp.
    const foot = start + dir * 0.8;
    edges.push(
      { x: rail, z: (foot + end) / 2, w: 0.01, d: Math.abs(end - foot) / 2 },
      { x: (rail + wall) / 2, z: end, w: Math.abs(wall - rail) / 2, d: 0.01 },
    );
  }
  return edges;
}

// Each compound leaves an open courtyard, two or more approaches, and a
// service road around the outside. Rotate whole footprints, including cover.
const compounds = [
  [
    // Freight yard
    [-14, -14, 14, 9, 8],
    [13, 15, 16, 8, 6],
    [-15, 9, 3, 11, 2.6],
    [-9, 17, 7, 3, 1.4],
    [12, -17, 12, 3, 2.6],
    [16, -9, 9, 3, 2.6],
    [8, -5, 3, 6, 1.3],
    [-7, 1, 3, 6, 2.4],
  ],
  [
    // Staggered residential blocks
    [-15, 2, 10, 17, 10],
    [13, -12, 12, 14, 12],
    [14, 14, 10, 9, 8],
    [0, 18, 10, 3, 2],
    [-12, -16, 12, 6, 4],
    [-2, -8, 7, 2, 1.4],
    [9, 3, 7, 2, 1.5],
    [-16, 17, 8, 3, 2.5],
  ],
  [
    // Relay station and flanking walls
    [0, -16, 16, 8, 7],
    [0, 16, 16, 8, 7],
    [-16, 0, 6, 8, 5],
    [16, 0, 6, 8, 5],
    [-15, 14, 4, 9, 2],
    [16, -14, 4, 9, 2],
    [-16, -16, 5, 4, 3],
    [16, 16, 5, 4, 3],
    [-6, -6, 7, 2, 1.3],
    [6, 6, 7, 2, 1.3],
  ],
  [
    // Two long sight lines interrupted by low revetments
    [-17, -9, 7, 19, 8],
    [17, 9, 7, 19, 8],
    [1, 19, 11, 3, 2.5],
    [-1, -19, 11, 3, 2.5],
    [-13, 14, 10, 8, 4],
    [13, -14, 10, 8, 4],
    [-7, 3, 3, 10, 2],
    [7, -3, 3, 10, 2],
    [3, 10, 6, 2, 1.4],
    [-3, -10, 6, 2, 1.4],
  ],
];

// Extend the ground in both directions. A larger arena gets more districts,
// never larger players, doorways, or cover. Coordinates below are world meters.
export function arenaLayout(name, teamSize = 3) {
  const style = arenaMaps[name];
  const half = mapExtent(name, teamSize);
  const bounds = [CENTER_X - half, CENTER_X + half, -half, half];
  const rings = Math.round(((2 * half) / 56 - 1) / 2);
  const pitch = (half * 2) / (rings * 2 + 1);
  const rng = sequence(8191 + Object.keys(arenaMaps).indexOf(name) * 631);
  const blocks = style.blocks.slice();
  const centers = [];
  const pickups = [
    [-22, -20],
    [22, -20],
    [-22, 20],
    [22, 20],
  ].map(([x, z]) => ({ x: CENTER_X + x, z, type: x * z > 0 ? "health" : "ammo" }));
  for (let row = -rings; row <= rings; row++) {
    for (let col = -rings; col <= rings; col++) {
      if (!row && !col) continue;
      const cx = CENTER_X + pitch * col,
        cz = pitch * row;
      const quarter = Math.floor(rng() * 4);
      const plan = compounds[Math.floor(rng() * compounds.length)];
      const urban = name === "crossfire";
      for (const [u, v, w, d, h] of plan) {
        const dx = [u, -v, -u, v][quarter],
          dz = [v, u, -v, -u][quarter];
        const width = quarter % 2 ? d : w,
          depth = quarter % 2 ? w : d;
        let height = h;
        if (h >= 5) {
          if (urban) height = 3.2 * (3 + Math.floor(rng() * 7));
          else if (["arena", "dunes", "canopy", "frontline", "ruins"].includes(name))
            height = 3 + Math.floor(rng() * 3) * 2.6;
          else height = h + Math.floor(rng() * 4) * 2.8;
        }
        blocks.push([cx + (dx * pitch) / 52, cz + (dz * pitch) / 52, width, depth, height]);
      }
      centers.push({ x: cx, z: cz });
      // Keep the center of each district free for a capture zone.
      if ((row + col) % 2 === 0)
        pickups.push({
          x: cx + (row % 2 ? -1 : 1) * pitch * 0.43,
          z: cz + pitch * 0.43,
          type: (row - col) % 4 ? "health" : "ammo",
        });
    }
  }
  const trees = [];
  if (name === "arena" || name === "canopy") {
    for (const { x, z } of [...centers, { x: CENTER_X, z: 0 }]) {
      for (const sign of [-1, 1]) {
        const tx = x + sign * pitch * 0.438;
        for (const offset of name === "canopy" ? [-0.26, 0, 0.26] : [-0.16, 0.16]) {
          const tz = z + pitch * offset;
          if (!blocks.some(([bx, bz, w, d]) => Math.abs(tx - bx) < w / 2 + 1.8 && Math.abs(tz - bz) < d / 2 + 1.8))
            trees.push([tx, tz, 0.56, 0.56, 7 + rng() * 7]);
        }
      }
    }
  }
  const walls = houseSegments(name);
  const ledges = (style.houses || []).flatMap(houseLedges);
  const obstacles = [...blocks, ...walls, ...trees].map(([x, z, w, d, height]) => ({
    x,
    z,
    w: w / 2 + 0.4,
    d: d / 2 + 0.4,
    height,
    padding: 0.4,
    arenaMapPiece: true,
  }));
  return { name, style, half, bounds, pitch, rings, centers, blocks, walls, trees, obstacles, ledges, pickups };
}

export function obstaclesFor(map, teamSize) {
  return arenaLayout(map, teamSize).obstacles;
}

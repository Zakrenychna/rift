// [center X, center Z, width, depth, height] in the same coordinates as the
// player. A single layout drives both the visible structures and collision.
export const arenaMaps = {
  nexus: {
    blocks: [
      [192, -10, 10, 2, 3], [208, 10, 10, 2, 3],
      [186, 6, 3, 9, 2.7], [214, -6, 3, 9, 2.7],
      [200, 0, 5, 5, 4.5], [180, -16, 4, 4, 2.7], [220, 16, 4, 4, 2.7],
    ],
    hull: "#447187", trim: "#49eeff", paint: "#ebad46", deck: "#485b6e",
    horizon: "#ffab8e", sky: "#525dba", zenith: "#0d183d", sun: "#ffcd9e",
  },
  crossfire: {
    blocks: [
      [188, -12, 14, 2, 2.6], [212, 12, 14, 2, 2.6],
      [188, 12, 2, 12, 2.6], [212, -12, 2, 12, 2.6], [200, 0, 7, 3, 1.4],
    ],
    hull: "#ad6044", trim: "#ffb36d", paint: "#ffe5bc", deck: "#695953",
    horizon: "#ffd7a0", sky: "#ff7c68", zenith: "#5c3871", sun: "#ffc78d",
  },
  pillars: {
    blocks: [
      [184, -16, 4, 4, 5], [194, -16, 4, 4, 5], [216, -16, 4, 4, 5],
      [184, 0, 4, 4, 5], [216, 0, 4, 4, 5],
      [184, 16, 4, 4, 5], [206, 16, 4, 4, 5], [216, 16, 4, 4, 5],
    ],
    hull: "#715da2", trim: "#ef9bff", paint: "#a5c4ff", deck: "#504868",
    horizon: "#ba86ff", sky: "#4332ab", zenith: "#0d0934", sun: "#ffc6ee",
  },
  arena: {
    blocks: [
      [188, -12, 8, 2, 1.8], [212, 12, 8, 2, 1.8],
      [188, 12, 2, 8, 1.8], [212, -12, 2, 8, 1.8], [200, 0, 4, 4, 1.2],
    ],
    hull: "#e5f7ff", trim: "#74d9ff", paint: "#076cac", deck: "#bfd7e5",
    horizon: "#f1fcff", sky: "#6abdff", zenith: "#114aab", sun: "#fffdfa",
  },
  foundry: {
    blocks: [
      [187, -15, 8, 3, 3.5], [213, 15, 8, 3, 3.5],
      [187, 15, 3, 10, 2.5], [213, -15, 3, 10, 2.5],
      [200, 0, 3, 18, 1.5], [210, -21, 6, 2, 2.5], [190, 21, 6, 2, 2.5],
    ],
    hull: "#865945", trim: "#ff7832", paint: "#ffb536", deck: "#53484b",
    horizon: "#ff7547", sky: "#88343a", zenith: "#200f28", sun: "#ff9a58",
  },
  dunes: {
    blocks: [
      [184, -13, 8, 4, 1.5], [216, 13, 8, 4, 1.5],
      [184, 13, 4, 8, 1.5], [216, -13, 4, 8, 1.5],
      [200, 0, 7, 5, 2.2], [190, 20, 5, 3, 1.2], [210, -20, 5, 3, 1.2],
    ],
    hull: "#cda476", trim: "#ffdf9c", paint: "#973819", deck: "#bd8857",
    horizon: "#ffdea2", sky: "#63c1d4", zenith: "#175e94", sun: "#ffcd94",
  },
};

export function obstaclesFor(map) {
  return arenaMaps[map].blocks.map(([x, z, width, depth, height]) => ({
    x,
    z,
    w: width / 2 + 0.4,
    d: depth / 2 + 0.4,
    height,
    arenaMapPiece: true,
  }));
}

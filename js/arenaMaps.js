// Map coordinates are centered on x=200. Each layout is deliberately authored
// for a different combat rhythm; blocks are also the authoritative nav cover.
export const arenaMaps = {
  nexus: {
    identity: "Nexus / futuristic orbital warzone", architecture: "orbital",
    blocks: [
      [192,-10,10,2,3], [208,10,10,2,3], [186,6,3,9,2.7], [214,-6,3,9,2.7],
      [200,0,5,5,4.5], [180,-16,4,4,2.7], [220,16,4,4,2.7],
    ],
    hull:"#447187", trim:"#49eeff", paint:"#ebad46", deck:"#263a50",
    horizon:"#ffab8e", sky:"#525dba", zenith:"#0d183d", sun:"#ffcd9e",
  },
  crossfire: {
    identity: "Meridian / Earth modern warfare district", architecture:"city",
    blocks: [
      [185,-18,7,5,7], [196,-18,5,5,4], [215,-18,8,5,8],
      [185,18,8,5,6], [202,18,6,5,9], [216,18,7,5,5],
      [190,-3,3,8,3], [210,3,3,8,3], [200,0,5,3,2],
    ],
    hull:"#677886", trim:"#61d8ff", paint:"#ffb36d", deck:"#343d48",
    horizon:"#ffd7a0", sky:"#ff7c68", zenith:"#5c3871", sun:"#ffc78d",
  },
  pillars: {
    identity:"Whiteout / Earth arctic military outpost", architecture:"alpine",
    blocks: [
      [182,-17,7,7,4], [195,-16,3,3,6], [216,-16,8,6,5],
      [183,0,3,12,3], [200,1,7,4,2], [216,1,3,13,4],
      [184,17,8,6,6], [198,18,3,3,4], [216,17,8,7,5],
    ],
    hull:"#b8d5e7", trim:"#8ce8ff", paint:"#e6f5ff", deck:"#9cb8c9",
    horizon:"#d6edff", sky:"#6d9ec8", zenith:"#172f55", sun:"#e4f4ff",
  },
  arena: {
    identity:"Tidebreak / Earth tropical warzone", architecture:"island",
    blocks: [
      [182,-17,8,4,2], [193,-19,4,7,3], [214,-18,9,4,2],
      [184,-1,4,8,2], [199,0,8,5,3], [215,1,4,9,2],
      [184,17,9,4,3], [201,18,5,7,2], [217,17,8,4,3],
    ],
    hull:"#9b8057", trim:"#38dfba", paint:"#ffd778", deck:"#c5a36c",
    horizon:"#f1fcff", sky:"#62c4c4", zenith:"#145b65", sun:"#fff1b1",
  },
  foundry: {
    identity:"Cinderworks / futuristic weapons foundry", architecture:"industrial",
    blocks: [
      [184,-19,9,3,4], [198,-20,3,8,4], [215,-18,8,4,5],
      [184,0,3,13,3], [193,0,2,4,9], [200,0,12,3,2], [207,0,2,4,9], [216,1,3,12,4],
      [184,19,8,3,5], [200,19,3,8,4], [216,19,8,3,3],
    ],
    hull:"#865945", trim:"#ff7832", paint:"#ffb536", deck:"#423a3c",
    horizon:"#ff7547", sky:"#88343a", zenith:"#200f28", sun:"#ff9a58",
  },
  dunes: {
    identity:"Redglass / Earth desert war ruins", architecture:"desert",
    blocks: [
      [181,-17,8,5,2], [197,-20,5,3,1.5], [218,-14,9,6,2],
      [185,1,5,4,2], [199,-1,4,8,2.5], [214,4,7,4,1.5],
      [181,17,9,5,2], [201,19,5,3,1.5], [219,16,7,6,2.5],
    ],
    hull:"#cda476", trim:"#ffdf9c", paint:"#973819", deck:"#bd8857",
    horizon:"#ffdea2", sky:"#63c1d4", zenith:"#175e94", sun:"#ffcd94",
  },
  ruins: {
    identity:"Ashen Vale / Earth wartorn village", architecture:"ruins",
    largeScale:1.9,
    houses:[
      {x:-12,z:-12,w:15,d:13,height:9,door:"south"},
      {x:13,z:-12,w:15,d:13,height:9,door:"south"},
      {x:0,z:13,w:18,d:14,height:9.5,door:"north"},
    ],
    blocks: [
      [-21,2,4,7,2], [-5,-1,3,6,2], [21,2,4,7,2],
      [-19,19,5,3,1.5], [18,19,5,3,1.5],
    ],
    trenches:[
      {x:0,z:0,length:51,width:3.2,angle:.12},
      {x:-18,z:-19,length:25,width:3.5,angle:.78},
      {x:19,z:18,length:25,width:3.5,angle:.78},
      {x:-19,z:19,length:18,width:3,angle:-.58},
    ],
    hull:"#776b60", trim:"#ff733c", paint:"#bd9e76", deck:"#554d47",
    horizon:"#bc7562", sky:"#645b70", zenith:"#252b42", sun:"#ffb277",
  },
  relay: {
    identity:"Farpoint / futuristic orbital shipyard", architecture:"space",
    blocks:[
      [185,-18,10,3,5],[200,-16,3,9,8],[215,-18,10,3,5],
      [185,18,10,3,5],[200,16,3,9,8],[215,18,10,3,5],
      [187,0,3,10,3],[213,0,3,10,3],[200,0,6,4,4],
    ],
    hull:"#4d6886",trim:"#5bdbff",paint:"#d89bff",deck:"#28364d",
    horizon:"#92bbdc",sky:"#315d9c",zenith:"#111a40",sun:"#c7edff",
  },
  frontline: {
    identity:"No Man's Land / Earth frontline", architecture:"battlefield",
    blocks:[
      [183,-18,8,5,2],[198,-18,10,4,2],[216,-18,8,5,2],
      [188,-4,4,9,2.5],[211,0,5,8,2],[185,17,9,5,3],
      [200,18,5,8,2],[216,17,9,5,2.5],[199,1,5,4,1.5],
    ],
    hull:"#766c5c",trim:"#f0b66b",paint:"#ccb58b",deck:"#625849",
    horizon:"#e2a987",sky:"#71839a",zenith:"#29384b",sun:"#ffe1b0",
  },
  canopy: {
    identity:"Greenline / Earth jungle outpost", architecture:"jungle",
    blocks:[
      [183,-17,7,5,2.4],[199,-19,8,4,2],[215,-16,6,7,3],
      [186,0,5,8,2],[201,0,4,12,2.5],[216,2,7,5,2],
      [184,17,8,5,2.5],[200,18,6,4,2],[216,17,8,5,3],
    ],
    hull:"#526f48",trim:"#a7df75",paint:"#d2b66a",deck:"#6c7650",
    horizon:"#b6d49a",sky:"#538b88",zenith:"#193c54",sun:"#fff0ba",
  },
};

export function houseSegments(map) {
  const houses = arenaMaps[map]?.houses || [];
  const pieces = [];
  for (const house of houses) {
    const {x,z,w,d,door} = house, wall=.9, h=house.height || 9, gap=3.6;
    const frontZ=z+(door === "south" ? d/2 : -d/2);
    const backZ=z-(door === "south" ? d/2 : -d/2);
    pieces.push(
      {x:200+x-w/2,z,w:wall,d,h}, {x:200+x+w/2,z,w:wall,d,h},
      {x:200+x,z:backZ,w,d:wall,h},
      {x:200+x-(w-gap)/4,z:frontZ,w:(w-gap)/2,d:wall,h},
      {x:200+x+(w-gap)/4,z:frontZ,w:(w-gap)/2,d:wall,h},
    );
  }
  return pieces;
}

export function houseFloorHeight(map,x,z) {
  for (const h of arenaMaps[map]?.houses || []) {
    const localX=x-200-h.x, localZ=z-h.z;
    if (Math.abs(localX)>h.w/2-.5 || Math.abs(localZ)>h.d/2-.5) continue;
    const southDoor=h.door === "south";
    const progress=southDoor ? (h.d/2-localZ)/h.d : (localZ+h.d/2)/h.d;
    const level=3.2;
    const rampX=h.w*.31;
    if (Math.abs(localX-rampX)<1.8) return level*Math.max(0,Math.min(1,progress));
    return progress>.52 ? level : 0;
  }
  return 0;
}

export function obstaclesFor(map) {
  const style=arenaMaps[map];
  const blocks=style.blocks.map(([x,z,width,depth,height]) => ({
    x,z,w:width/2+.4,d:depth/2+.4,height,arenaMapPiece:true,
  }));
  const houses=houseSegments(map).map(({x,z,w,d,h}) => ({
    x,z,w:w/2+.22,d:d/2+.22,height:h,arenaMapPiece:true,
  }));
  return [...blocks,...houses];
}

export const weapons={
 primary:['Plasma AR','Railgun','Cryo Rifle','Double Barrel','Sonic Cannon','Thunderbolt','Annihilator','Rift Boomerang','Singularity','Photon Rifle'],
 secondary:['Magnum','Machine Pistol','Shock Pistol','Portal Pistol','Hand Cannon','Twin Blasters','Ricochet Revolver','Burst Sidearm','Void Dagger','Mini Crossbow'],
 melee:['Dual Blades','Reaper','Gravity Hammer','Energy Whip','Titan Fists','Crystal Lance','Phase Blade','Twin Hatchets'],
 utility:['Decoy','Gravity Orb','Energy Wall','Portal Beacon','Scanner','Healing Drone','Shock Mine','Time Bubble','Echo Grenade','Rift Beacon','Magnetic Orb','Barrier Drone']
};
export const weaponSkins={
'Plasma AR':['Neon Circuit','Cyber Dragon','Solar Flare','Void Plasma','Celestial Reactor'],'Railgun':['Iron Hunter','Thunder Core','Railstorm','Black Hole','Godbreaker'],'Cryo Rifle':['Frozen Steel','Arctic Beast','Frostbite','Absolute Zero','Glacier King'],'Double Barrel':['Rusty Outlaw','Wild West','Infernal Twins','Blood Moon','Golden Execution'],'Sonic Cannon':['Bass Drop','Soundwave','Frequency X','Sonic Void','Harmonic God'],'Thunderbolt':['Static Shock','Storm Chaser','Thunder King','Zeus Protocol','Divine Tempest'],'Annihilator':['Scrap Metal','War Machine','Apocalypse','World Ender','Omega Destroyer'],'Rift Boomerang':['Neon Curve','Phantom Return','Dimension Cutter','Void Spiral','Infinity Loop'],'Singularity':['Dark Matter','Event Horizon','Gravitational Collapse','Eternal Void','Cosmic Devourer'],'Photon Rifle':['Laser Grid','Prism Shot','Lightbreaker','Stellar Beam','Celestial Ray'],
'Magnum':['Outlaw','Silver Bullet','Bloodshot','Golden Verdict','Final Judgment'],'Machine Pistol':['Street Runner','Cyber Rush','Neon Viper','Glitchstorm','Overdrive'],'Shock Pistol':['Static','Voltage','Thunderclap','Electric Phantom','Storm God'],'Portal Pistol':['Pink Rift','Neon Gateway','Dimension Hopper','Galaxy Splitter','Reality Shifter'],'Hand Cannon':['Heavy Metal','Iron Fist','Crimson Impact',"Titan's Wrath",'Worldbreaker'],'Twin Blasters':['Double Trouble','Cyber Twins','Starburst','Galaxy Duo','Twin Gods'],'Ricochet Revolver':['Trickshot','Silver Bounce','Pinball','Chaos Theory','Infinite Ricochet'],'Burst Sidearm':['Tactical Blue','Redline','Triple Threat','Overclock','Quantum Burst'],'Void Dagger':['Shadow Fang','Nightfall','Soul Eater','Dark Dimension','Eternal Darkness'],'Mini Crossbow':['Woodland Hunter','Toxic Arrow','Phantom String','Dragon Piercer','Celestial Hunter'],
'Dual Blades':['Neon Twins','Crimson Dance','Shadow Split','Twin Eclipse','Divine Duality'],'Reaper':['Grim Steel','Blood Harvest','Soul Collector',"Death's Whisper",'Eternal Reaper'],'Gravity Hammer':['Heavy Metal','Earthquake','Meteor Strike','Planet Crusher','Cosmic Impact'],'Energy Whip':['Neon Serpent','Electric Lash','Plasma Coil','Void Tendril','Infinity Whip'],'Titan Fists':['Iron Knuckles','Cyber Brawler','Infernal Hands',"Titan's Fury",'Godfist'],'Crystal Lance':['Sapphire','Frozen Prism','Crystal Storm','Diamond Piercer','Divine Crystal'],'Phase Blade':['Glitch Edge','Neon Phantom','Phase Shift','Reality Cutter','Dimensional King'],'Twin Hatchets':['Forest Hunter','Viking Steel','Blood Cleaver','Berserker','Ragnarok'],
'Decoy':['Pixel Clone','Hologram X','Phantom Double','Glitch Copy','Mirror Dimension'],'Gravity Orb':['Blue Planet','Dark Matter','Mini Galaxy','Cosmic Core','Infinity Sphere'],'Energy Wall':['Neon Barrier','Cyber Glass','Crystal Fortress','Void Shield','Divine Protection'],'Portal Beacon':['Pink Gateway','Purple Dimension','Star Portal','Reality Fracture','Infinity Gate'],'Scanner':['Tactical Scanner','Night Vision','Cyber Eye','Spectral Vision','Omniscient'],'Healing Drone':['Medical Bot','Neon Medic','Angel Drone','Celestial Guardian','Divine Healer'],'Shock Mine':['Static Trap','Electric Web','Thunder Core','Storm Prison','Zeus Trap'],'Time Bubble':['Clockwork','Frozen Time','Chronos','Time Fracture','Eternal Moment'],'Echo Grenade':['Soundwave','Ghost Echo','Phantom Voice','Distortion','Infinite Echo'],'Rift Beacon':['Neon Marker','Void Signal','Galaxy Beacon','Dimension Core','Eternal Rift'],'Magnetic Orb':['Iron Sphere','Magnetron','Polarity','Cosmic Magnet','Magnetic Singularity'],'Barrier Drone':['Mini Guardian','Cyber Defender','Steel Protector','Void Guardian','Divine Sentinel']
};
export const rarity=['Common','Uncommon','Rare','Epic','Legendary','Mythical','Divine','Contraband'];
export const rareByTier=['Common','Uncommon','Rare','Epic','Legendary'];
export const colors={Common:'#b2bdc6',Uncommon:'#63db92',Rare:'#58aaff',Epic:'#bf84ff',Legendary:'#ffc260',Mythical:'#f16dff',Divine:'#ffe797',Contraband:'#ff697c'};
const collectionNames=['VOIDBORN','ASCENSION','HELLBOUND','PRISMATIC','OVERDRIVE','CORRUPTED'];
const special={
'Plasma AR':['THE LAST ARTIFACT','GOD OF THE VOID','ASCENSION','HELLBOUND','PRISMATIC'],
'Railgun':['Abyssal Hunter','Black Eclipse','Void Requiem','Endless Night','GOD OF THE VOID'],
'Phase Blade':['Sunlight','Golden Angel','Divine Flame',"Heaven's Wrath",'ASCENSION'],
'Annihilator':['Infernal','Demon Core','Blood Inferno','Apocalypse Flame','HELLBOUND'],
'Singularity':['Fractured','Glitch Reality','Broken Universe','Dimension Zero','THE END OF REALITY'],
'Photon Rifle':['Meteor Shower','Supernova','Galactic Destroyer','Cosmic Monarch','UNIVERSAL COLLAPSE'],
'Reaper':['Haunted','Soulbound','Phantom Reaper','Eternal Curse','SOUL DOMINATOR']
};
export const skins=[];
for(const [type,list] of Object.entries(weapons)) for(const weapon of list){
 const names=weaponSkins[weapon]; names.forEach((name,i)=>skins.push({id:`${weapon}:${name}`,name,weapon,type,rarity:rareByTier[i],collection:i===4?collectionNames[(list.indexOf(weapon)+Object.keys(weapons).indexOf(type))%collectionNames.length]:'FIELD ISSUE',price:[0,250,500,800,1200][i],currency:'coins'}));
}
for(const [weapon,names] of Object.entries(special)){names.forEach((name,i)=>skins.push({id:`${weapon}:${name}`,name,weapon,type:Object.keys(weapons).find(k=>weapons[k].includes(weapon)),rarity:i===0&&name==='THE LAST ARTIFACT'?'Contraband':['Mythical','Mythical','Divine','Mythical','Contraband'][i],collection:['VOID SNIPER','CELESTIAL BLADE','HELLFIRE','REALITY BREAKER','STARFALL'][i%5],price:i===0?0:3500+i*1000,currency:i>2?'crystals':'coins'}));}
const contrabandDrops={
'VOID SNIPER':['Abyssal Hunter','Black Eclipse','Void Requiem','Endless Night','GOD OF THE VOID'],
'CELESTIAL BLADE':['Sunlight','Golden Angel','Divine Flame',"Heaven's Wrath",'ASCENSION'],
'HELLFIRE':['Infernal','Demon Core','Blood Inferno','Apocalypse Flame','HELLBOUND'],
'REALITY BREAKER':['Fractured','Glitch Reality','Broken Universe','Dimension Zero','THE END OF REALITY'],
'STARFALL':['Meteor Shower','Supernova','Galactic Destroyer','Cosmic Monarch','UNIVERSAL COLLAPSE'],
'SOUL SPLITTER':['Haunted','Soulbound','Phantom Reaper','Eternal Curse','SOUL DOMINATOR']
};
const showcaseWeapons={ 'VOID SNIPER':'Photon Rifle','CELESTIAL BLADE':'Phase Blade','HELLFIRE':'Annihilator','REALITY BREAKER':'Singularity','STARFALL':'Railgun','SOUL SPLITTER':'Reaper'};
for(const [collection,names] of Object.entries(contrabandDrops)) names.forEach((name,i)=>{const weapon=showcaseWeapons[collection];skins.push({id:`${weapon}:${name}`,name,weapon,type:Object.keys(weapons).find(k=>weapons[k].includes(weapon)),rarity:'Contraband',collection,price:5500+i*1200,currency:'crystals'});});
skins.push({id:'Plasma AR:THE LAST ARTIFACT',name:'THE LAST ARTIFACT',weapon:'Plasma AR',type:'primary',rarity:'Contraband',collection:'RIFT RELICS',price:0,currency:'crystals'});
const unique=new Set();for(let i=skins.length-1;i>=0;i--){if(unique.has(skins[i].id))skins.splice(i,1);else unique.add(skins[i].id);}skins.reverse();
export const cases=[
 {name:'Standard Skin Case',price:300,color:'#66ddff'}, {name:'Neon Skin Case',price:450,color:'#4dffca'}, {name:'Cyber Skin Case',price:500,color:'#b38aff'}, {name:'Frozen Skin Case',price:550,color:'#8bdfff'}, {name:'Galaxy Skin Case',price:700,color:'#b079ff'}, {name:'Blood Moon Case',price:650,color:'#ff697a'}, {name:'Divine Skin Case',price:900,color:'#ffe5a0'}, {name:'Void Skin Case',price:850,color:'#9a72ff'}, {name:'Contraband Case',price:1200,color:'#ff687f'}, {name:'Rift Anniversary Case',price:1000,color:'#67f3ff'}
];

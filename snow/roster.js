// Booth order, stance, colours and proportions are independent of the board.
// Ratings run from 1 to 20. A board shifts them without replacing the rider.
const entries=[
  ['Eddie','Freestyle', [10,16,9,12],  0xff891c,0x3c8ad6,0x623291,0xf02146, 'Spin into a grab. His loose stance gives you time to change tricks.'],
  ['Elise','BX',        [11,13,10,13], 0xe32038,0x55c3ef,0xfffaff,0x172038, 'A precise all-rounder. Hold a line through a fork and release into a flip.'],
  ['Marisol','Alpine',  [16,15,10,9],  0xe9377b,0xeee6fa,0xfaeade,0xc31656, 'Quick on an edge. Cut into a shortcut just before the split.'],
  ['Seeiah','Freestyle',[12,10,12,17], 0xe8248b,0x9d35d0,0xe6f9ff,0x75339b, 'Link a rail slide into a jump to build a big multiplier.'],
  ['Luther','BX',       [9,14,18,9],   0x354261,0x929693,0x1e2532,0xefa426, 'Strong on a landing. Save boost for the uphill sections.'],
  ['JP','Freestyle',    [12,12,11,16], 0xaa2031,0x2936a0,0xe8eaff,0x29518f, 'Use the whole width of the piste to set up spins.'],
  ['Zoe','BX',          [16,11,12,14], 0x1756ad,0x212836,0xff512d,0x161c28, 'Sharp steering makes it easier to catch a narrow rail.'],
  ['Moby','BX',         [10,13,9,15],  0xdd2028,0x178862,0x08623b,0x101b2a, 'Change grabs on the big drop. Level out before landing.'],
  ['Mac','Freestyle',   [10,11,7,19],  0x292d40,0x265bc1,0x3dbbfa,0xd2eaff, 'Light on the board. Spin off a lip and finish with a grab.'],
  ['Kaori','Freestyle', [15,10,10,17], 0xffe4ef,0xee4867,0x18cce6,0xff4984, 'Carve hard to line up a jump. Combine flips and grabs for points.'],
  ['Psymon','BX',       [8,14,14,16],  0xd5dcff,0x275487,0x191327,0x27243c, 'Build speed at the start of a straight and send a long flip.'],
  ['Brodi','Alpine',    [12,17,14,8],  0x354266,0xf7ae30,0x1c2235,0x1d1a25, 'Fast on an open slope. Use a wide line through the valley.']
];
export const riders=entries.map(([name,style,stats,top,pants,trim,glove,bio],i)=>({
  name,id:name.toLowerCase(),style,stats,top,pants,trim,glove,bio,i,
  height:[1,.985,.96,1.02,1.08,1.01,.955,1.03,.93,.935,1.07,1.03][i],
  girth:[1,.9,.89,.98,1.4,1.04,.91,1.07,.96,.9,1.19,1.06][i],
  female:[1,2,3,6,9].includes(i),
  accent:[0xff8a21,0x00bcff,0xff6557,0xee3ad4,0x7dd03c,0x06dce4,0xff3347,0xffd726,0x08f1d9,0xff61c3,0xffb32a,0xff3933][i]
}));
export const boards=[
  {name:'Old School',style:'Freestyle',delta:[0,0,0,0],colors:[0xff9c19,0xcc188b,0xffe9b3,0xffad28,0xf89220,0x381547]},
  {name:'Anthem',style:'Alpine',delta:[0,1,0,-1],colors:[0x78fa2f,0x1b1419,0xb3ff42,0xc72443,0xc81c3c,0x480922]},
  {name:'Afterglow',style:'BX',delta:[2,-2,3,-1],colors:[0xff8811,0x0987bc,0xfee064,0xff6350,0xa3e5ff,0x022256]},
  {name:'Daybreak',style:'Freestyle',delta:[-1,-2,0,4],colors:[0xf5419b,0xf96d40,0xffc039,0x731590,0xffc073,0x231037]}
];
export const outfits=['Signature','Electric','Night Shift'];
export function colorsFor(r,i) {
  if(i===1)return {...r,top:0x0865d4,pants:0xf2440f,trim:0xffdd25,glove:0xffb228};
  if(i===2)return {...r,top:0x29314a,pants:0x191c32,trim:0x75fff1,glove:0xf743bc};
  return r;
}
export function statsFor(rider,board) {
  return rider.stats.map((x,i)=>Math.min(20,x+boards[board].delta[i]));
}
export const modes=[
  {name:'Single Event',call:'single',description:'Pick a rider, then race the field or go for a high score.'},
  {name:'World Circuit',call:'world',description:'Take on three rounds at Garibaldi. Finish in the top three to advance.'},
  {name:'Free Ride',call:'free',description:'Explore Garibaldi on your own. Practice jumps, rails and shortcuts.'}
];
export const showGoals=[5000,12000,20000];

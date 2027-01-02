// Choose one fitting before the model is built. Both cuts share the rig,
// expressions and animation, and only one is allocated in a scene.
export const film=new URLSearchParams(location.search).get('look')==='film';
export const orbitWidth=film?1.356:1.215;
export const orbitHeight=film?1.45:1.262;
export const upperTravel=film?13.21:11.82;
export const lowerTravel=film?3.21:2.85;

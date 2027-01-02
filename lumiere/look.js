// Choose one fitting before the model is built. Both cuts share the rig,
// expressions and animation, and only one is allocated in a scene.
const look=new URLSearchParams(location.search).get('look');
export const film=look===null||look==='film';
export const orbitWidth=film?1.213:1.215;
export const orbitHeight=film?1.392:1.262;
export const upperTravel=film?10.68:9.55;
export const lowerTravel=film?2.61:2.33;

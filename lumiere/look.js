// The natural portrait is the default. Keep the two previous fittings
// reproducible when their explicit review links are opened.
const look=new URLSearchParams(location.search).get('look');
export const human=look!=='film'&&look!=='portrait';
export const film=human||look==='film';
export const orbitWidth=human?1.184:film?1.213:1.215;
export const orbitHeight=human?1.203:film?1.392:1.262;
export const upperTravel=human?10.56:film?10.68:9.55;
export const lowerTravel=human?2.08:film?2.61:2.33;
export const eyeAxis=human?30.77:film?27.97:29.2;

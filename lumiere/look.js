// Select the fitting before allocating textures, meshes or pose controls.
// The two studies are opt-in, so existing portrait links stay reproducible.
const look=new URLSearchParams(location.search).get('look');
export const human=look==='human', anime=look==='anime', study=human||anime;
export const film=look===null||look==='film'||study;
export const orbitWidth=human?1.184:anime?1.526:film?1.213:1.215;
export const orbitHeight=human?1.203:anime?2.53:film?1.392:1.262;
export const upperTravel=human?10.56:anime?18.87:film?10.68:9.55;
export const lowerTravel=human?2.08:anime?4.97:film?2.61:2.33;
export const eyeAxis=human?30.77:anime?29.96:film?27.97:29.2;

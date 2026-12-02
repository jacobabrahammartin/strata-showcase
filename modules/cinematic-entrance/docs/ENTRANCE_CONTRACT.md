# STRATA Cinematic V1.3 alpha — standalone transition contract

- 2.4-second overlapping tracks, sampled from the existing host clock.
- Three.js stencil aperture in the existing scene and renderer; camera-relative aperture expands over the factory. This is a stencil reveal, not a physically navigable world-space portal or a reproduction of the official logo.
- Source is a captured visible manufactured panel. The triangle transport uses a separate immutable representation of the same canonical geometry; production inventory remains unaffected.
- The destination consists of three temporary 3D cards and a canonical panel. No main presentation source or RC8 morph engine has been replaced.
- API: dispatch({type:'enter'}), setEntranceProgress(p) (hold at p while factory continues), driveEntrance(1|-1|0), dispatch({type:'cancel'}), dispatch({type:'return'}), getEntranceEvidence().
- Escape or Cancel entrance reverses the transition. Return to manufacturing reverses after arrival. Factory runs while the entrance/return is active, pauses when destination is fully visible, and retains its advanced state on return.
- Reduced motion skips geometric transport; native WebGL stencil must be available.
- Future integration: replace prototype destination with latest actual card director and canonical endpoint registry; use shared semantic annotations and VOX. No official product manufacturing specification is implied.

# Art direction

References: `reference-avenue.jpg`, `reference-beach.jpg`, `reference-jump.jpg`, `reference-splash.jpg`.

**Signature elements:** the red car seen from behind, cumulus over a deep blue sky, pastel hotels against a wall of palms, pale sand full of striped umbrellas, turquoise surf.
**What contradicts itself in the references:** the sun changes side between images, and the brief asks for quad exhaust where the images show two pipes. Decided: sun from the sea side, slightly behind the camera going north; four pipes in two pairs.

| Element | Technique | Cost | Verdict |
| --- | --- | --- | --- |
| Hero car (signature) | lofted cross-sections, clearcoat paint, sky reflection | 12 draws | keep |
| Clouds (signature) | volumetric clouds baked offline into one panorama, thin cirrus in GLSL | 1 draw, 1 to 2 MB | keep |
| Hotels (signature) | generated geometry with real window recesses and ledges, one material | 1 draw per 60 m | keep |
| Palms (signature) | instanced trunks and alpha-to-coverage fronds, wind in the vertex shader | 2 to 4 draws | keep |
| Sand, grass, asphalt | textures made on the GPU at load, blended by position | 3 draws per 60 m | keep |
| Sea (signature) | GLSL: Gerstner swell, depth colour, sky reflection, foam bands | 1 draw | keep |
| Planar reflection on the sea | second scene pass | +100 draws | cut: rough water at a low angle shows the sky, not the beach |
| 6,000 breakable props | one InstancedMesh per type, 120 pooled rigid bodies | 1 draw per type and pass | keep |
| People | one procedural body per sex, limbs moved in the vertex shader | 2 draws per pass | keep |
| Scanned people | Rocketbox crowd needs WebGPU compute or 16 people on WebGL 2 | - | replace: the brief asks for procedural figures and WebGL 2 |
| Cloth that folds on impact | none that fits | - | cut: rigid umbrellas, waving flags in the vertex shader |
| Speed blur | camera motion blur from depth, hero car masked | 1 full-screen pass | keep |
| Contact shade | half-resolution ambient occlusion from depth | 2 half-size passes | keep, first to be cut |
| Volumetric spray | none that fits | - | replace: pooled billboards, 600 at most |

## Look in numbers
- Sun direction (0.72, 0.80, 0.22), 47 degrees high, 5400 K. ACES, exposure fixed in `src/config.js`.
- Families: car paint 0.25 under clearcoat, glass 0.05, painted metal 0.4, stucco 0.9, sand 0.95, wet sand 0.25.
- Camera 1.6 m high, 4.6 m behind the bumper, 58 to 78 degrees.
- Never: grey fog, pure black shade, neon colours outside the signs.

## Captures for the visual gate
`avenue` against reference-avenue, `beach` against reference-beach, `jump` against reference-jump, `splash` against reference-splash.

## Self-review
- Weakest point: people. Procedural figures will not reach the reference up close; they are judged at 10 m or more.
- PCFSoftShadowMap, asked for in the brief, no longer exists in three 0.188; PCFShadowMap with a radius replaces it.

Status: self-approved

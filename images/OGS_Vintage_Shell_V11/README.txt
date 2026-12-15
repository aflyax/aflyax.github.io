OGS VINTAGE SHELL V11

180 transparent 512 x 512 PNG white stones in white/. Every stone has the
same circular silhouette, 480px visible diameter, 16px padding, dome, rim
and lighting. The first four files preserve the approved sample renders.

18 distinct ImageGen shell material patterns are each rendered ten ways,
with different material positions, orientations and grain spacing. These
are 180 rendered variations, not 180 independently generated shell sources.
The material rotates underneath fixed lighting; the stone does not rotate.
The source-family assignment is balanced against OGS's 19x19 selector.

Brown-tone correction: the darkest pigments in material families 05, 06,
08 and 14 are softened toward honey/tan before lighting is applied.
This affects 40 stones; the remaining 140 renders are unchanged. Ivory
regions, the shared shape and the lighting are preserved. Original source
maps remain intact; material-tones.json records the correction strengths.
The 180 OGS image URLs remain the same.

PASTE INTO OGS
Open index.html and use Copy all 180 URLs, or copy the entire contents of
OGS_white_URLs.txt into the custom white-stone image URL field in OGS.
Use the individual image URLs in that file, not the URL of the list itself.
Existing black stones and board textures can remain as configured.

REPRODUCE
Install Node.js and run npm install, then npm run render and npm run verify.
render.cjs uses a common orthographic oblate lens, 22mm diameter and 8mm
thickness, with a single upper-left light. variants.json records all
material choices and mappings. materials/ contains the eighteen flat
base-color maps and the exact built-in image_gen prompts. No fallback
ImageGen API/CLI was used. The flat maps are sources, not OGS stone files.

VALIDATION
verify.cjs checks dimensions, transparency, identical outlines, distinct
pixel content, source counts and URL-list integrity. QA.json records the
result. board-preview.png uses the supplied board position; all-180.png
shows every exported stone.

OGS itself deterministically reuses images at some coordinates, so an asset
pack cannot eliminate all repeated board positions. Source reference:
https://github.com/online-go/goban/blob/main/src/Goban/themes/GobanTheme.ts

This release occupies its own folder. Earlier stone sets are untouched.

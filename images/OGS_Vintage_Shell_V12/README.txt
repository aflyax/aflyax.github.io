OGS Vintage Shell V12

Copy all 180 lines from OGS_white_URLs.txt or use the button on index.html.
Replace the custom white-stone URLs in OGS. The new directory gives every
image a fresh URL. The board and black stones are separate settings.

The V12 renderer maps the underlying shell pigment to warm golden honey,
amber and caramel. Pale ivory is protected and fine striations are carried
through separately from the broader color changes. Lighting is applied last.

The 18 source maps and 180 texture placements come from the sibling
OGS_Vintage_Shell_V11 directory. It must be present to rebuild or verify.
No original material files or V11 exports need to be changed.

Run npm install, npm run render and npm run verify in this folder.
The verification compares each 512px RGBA PNG's alpha channel against V11
and checks the V12 URLs. Judge color using the rendered boards.

board-comparison.png and phone-comparison.png show matching positions in V11
and V12. board-preview.png shows the full V12 position. all-180.png and
phone-180.png show all stones in numerical order (15 per row).

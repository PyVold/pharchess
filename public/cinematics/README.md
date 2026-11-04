# Pharaoh Chess cinematics

Generated using the built-in ImageGen tool for this project. No real person is portrayed.

- `queen-surrender-v1.png`: original 4 × 2 atlas, eight successive poses of a photorealistic Egyptian queen crying and raising a plain white surrender flag in a sandstone temple.
- `vizier-fall-v1.png`: original 4 × 2 atlas, eight successive poses of a photorealistic Egyptian vizier reacting to an implied, non-graphic sword strike, dropping to his knees, and bowing his head.
- `queen-surrender-v2.mp4` and `vizier-fall-v2.mp4`: 512 × 512, 24 fps, 5.208-second H.264 clips. Rendered from the generated keyframes with motion interpolation. The PNG atlases remain as browser playback fallbacks.

## Prompt set

Queen: historical-scene game animation sprite atlas, exactly four equal columns and two equal rows, no gutters, borders, labels or text. Same real-looking adult Egyptian queen in a gold and lapis Nefertiti crown, ivory linen dress and gold collar, unchanged sandstone temple, fixed full-body camera. Eight poses: holding a lowered white flag, closing tearful eyes, looking down crying, starting to raise the flag, lifting halfway, raising above the shoulder, holding high with bowed head, flag cloth flowing while crying. Photorealistic skin and fabric, not a chess piece or figurine.

Vizier: historical-scene game animation sprite atlas, exactly four equal columns and two equal rows, no gutters, borders, labels or text. Same real-looking adult Egyptian royal male vizier with gold and lapis collar, white linen tunic and gold headband, unchanged sandstone temple, fixed full-body camera. Eight poses: standing, startled by a sword entering the edge, recoiling from an implied armored shoulder strike without blood, bending his knees, dropping to one knee, both knees, bowing head and shoulders, remaining defeated with lowered head. Restrained non-graphic action, not a chess piece or figurine.

## Runtime

The cinematic covers only the board. It closes automatically, supports manual dismissal and reduced-motion preferences. A captured-queen cinematic has a server-defined 5.2-second pause, during which neither player's clock is charged and no new move can be accepted. Checkmate clocks are stopped permanently. Finishing, reloading or skipping a local video cannot reset the server clock.

## Victory companion

`queen-victory-v1.png` was generated with the built-in ImageGen tool using the surrender atlas as a reference. Prompt: preserve the same photorealistic adult queen, face, blue and gold Nefertiti crown, ivory gown and sandstone temple in a fixed 4 by 2 full-body atlas. Eight coherent poses progress from smiling with hands at waist to lifting both arms in joyful victory. No surrender flag, crying, weapon or figurine.

`queen-victory-v2.mp4` renders those eight keyframes with optical motion interpolation, H.264 512 square at 24 fps, approximately 5.2 seconds. The victory movie plays for the winning seat only, surrender for the losing seat, and neither for spectators or draws. Both use the same video player, PNG fallback and reduced-motion treatment.

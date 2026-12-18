# @tonaljs/scale-dictionary

## 4.8.17

### Patch Changes

- Updated dependencies [1cef604]
  - @tonaljs/scale-type@4.11.0

## 4.8.16

### Patch Changes

- d2ce858: Declare every package side-effect free (`"sideEffects": false`), so bundlers can leave out the modules an app doesn't use: `import { Note } from "tonal"` bundles to about 8 KB instead of 44 KB.
- Updated dependencies [d2ce858]
  - @tonaljs/scale-type@4.10.3

## 4.8.15

### Patch Changes

- @tonaljs/scale-type@4.10.2

## 4.8.14

### Patch Changes

- @tonaljs/scale-type@4.10.1

## 4.8.13

### Patch Changes

- Updated dependencies [3456e6c]
  - @tonaljs/scale-type@4.10.0

## 4.8.12

### Patch Changes

- @tonaljs/scale-type@4.9.7

## 4.8.11

### Patch Changes

- @tonaljs/scale-type@4.9.6

## 4.8.10

### Patch Changes

- @tonaljs/scale-type@4.9.5

## 4.8.9

### Patch Changes

- 14a1f7e: Restore the named exports of the CommonJS build. Since the tsdown migration, `require("@tonaljs/chord-dictionary")` returned only the default export, without `addAlias` or `default` (and `require("@tonaljs/scale-dictionary")` also lost `NoScaleType`).

## 4.8.8

### Patch Changes

- 4694a12: - Build `dist/index.js` and `dist/index.d.ts` again, so the `main` and `types` entries of every package resolve. Since the tsdown migration the build wrote `index.cjs` and `index.d.cts` instead, and `require("tonal")` or `import "tonal"` in Node failed with "Cannot find module".
- Updated dependencies [4694a12]
  - @tonaljs/scale-type@4.9.4

## 4.8.7

### Patch Changes

- Updated dependencies [9aeb912]
  - @tonaljs/scale-type@4.9.3

## 4.8.6

### Patch Changes

- Updated dependencies
  - @tonaljs/scale-type@4.9.2

## 4.8.5

### Patch Changes

- @tonaljs/scale-type@4.9.1

## 4.8.4

### Patch Changes

- Updated dependencies [b113754]
  - @tonaljs/scale-type@4.9.0

## 4.8.3

### Patch Changes

- @tonaljs/scale-type@4.8.5

## 4.8.2

### Patch Changes

- Dependencies between packages are now fixed
- Updated dependencies
  - @tonaljs/scale-type@4.8.4

## 4.8.1

### Patch Changes

- Named type was renamed to NamedPitch. Add old export for backwards compatibility
- Updated dependencies
  - @tonaljs/scale-type@4.8.3

## 4.8.0

### Minor Changes

- - fix time signature parsing
  - add support for irrational time signatures
  - add option `assumePerfectFifth` to `Chord.detect` function

### Patch Changes

- Updated dependencies
  - @tonaljs/scale-type@4.8.0

## 4.7.2

### Patch Changes

- Unify package versions
- Updated dependencies
  - @tonaljs/scale-type@4.7.2

## 4.6.12

### Patch Changes

- fix npm publish problem
- Updated dependencies
  - @tonaljs/scale-type@4.7.1

## 4.6.11

### Patch Changes

- fix memory leak
- Updated dependencies
- Updated dependencies [b120fc42]
  - @tonaljs/scale-type@4.7.0

## 4.6.10

### Patch Changes

- Bug fixing
- Updated dependencies
  - @tonaljs/scale-type@4.6.10

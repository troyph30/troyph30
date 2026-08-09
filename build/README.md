# Build

## Single-file build

```bash
npm install esbuild        # only dependency, only needed for this build
node build/build-single-file.mjs
```

Produces `dist/bulltoshi-pixel.html` — the whole game (53 modules, the stylesheet
and the markup) inlined into one document. It runs from a plain double-click:
no server, no install, no network, and it saves progress normally.

`dist/bulltoshi-pixel.html` is committed on purpose. It is the version to hand to
someone who just wants to play, especially on a machine with no Python or Node.

The multi-file version in `src/` remains the one to develop against and to deploy.

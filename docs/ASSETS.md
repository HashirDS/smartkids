# 3D models, photos and caching

Files under `public/models/*.vN.glb`, `public/images/*.vN.jpg`, `public/lesson-audio/<lang>/*` and
`/assets/*` are served with `Cache-Control: public, max-age=31536000, immutable` (see `vercel.json`).
A browser downloads each of them once. **Never change one of these files in place**: save it under a
new version number and update `src/assets3d.js`.

## Compressing a model

Tool: [gltf-transform](https://gltf-transform.dev) (`npm install --global @gltf-transform/cli`).

```bash
# Rooms and other static scenes
gltf-transform optimize in.glb classroom_default.v3.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 --simplify false

# Teachers (skinned meshes with lip-sync morph targets): do not join, weld or prune,
# the lip-sync code relies on mesh names and on the order of the morph targets
gltf-transform optimize in.glb Teacher_female.v3.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 --simplify false \
  --join false --flatten false --instance false --palette false --weld false --prune false
```

Meshopt was chosen over Draco because its decoder is part of the JS bundle (drei's `useGLTF`
registers it by default), so nothing is fetched from another server while the classroom loads.

## Sizes (Dec 2026)

| File | Before | After |
| --- | --- | --- |
| classroom_alternative | 36.99 MB | 2.16 MB |
| classroom_default | 3.89 MB | 0.98 MB (2048 px baked texture kept) |
| Teacher_female | 6.70 MB | 2.09 MB |
| Teacher_male | 3.49 MB | 0.66 MB |
| Teacher_rpm | 1.08 MB | 0.43 MB |
| animations (x3) | 1.89 MB | 0.96 MB |
| **All classroom 3D files** | **54.0 MB** | **7.3 MB** |

The teacher photos in `public/images` are renders of the teacher models.

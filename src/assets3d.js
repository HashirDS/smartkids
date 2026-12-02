import { useGLTF } from "@react-three/drei";

// 3D models and teacher photos are served with a one-year "immutable" cache (see vercel.json),
// so every file name carries a version. When a file changes, save it under a new version
// (for example classroom_default.v3.glb) and bump the number here.
//
// The .glb files are compressed with gltf-transform (meshopt geometry + WebP textures, see
// docs/ASSETS.md). drei's useGLTF/<Gltf> already register the meshopt decoder that ships inside
// the JS bundle, so no decoder files are fetched from another server.
const MODEL_VERSION = "v2";
const PHOTO_VERSION = "v1";

export const modelUrl = (name) => `/models/${name}.${MODEL_VERSION}.glb`;
export const teacherPhoto = (teacher) => `/images/${teacher}.${PHOTO_VERSION}.jpg`;

const EXTRAS = [
  "Teacher_female", "animations_female",
  "Teacher_male", "animations_male",
  "Teacher_rpm", "animations_rpm",
  "classroom_alternative",
];

// Called by the classroom page only. Waits a few seconds so the first scene gets the whole
// connection, then fetches the other teachers/classroom in the background.
export const preloadClassroomExtras = (delayMs = 4000) => {
  const id = setTimeout(() => {
    if (navigator.connection?.saveData) return;
    EXTRAS.forEach((name) => useGLTF.preload(modelUrl(name)));
  }, delayMs);
  return () => clearTimeout(id);
};

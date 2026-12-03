import { useAITeacher } from "../hooks/useAITeacher";
import { modelUrl } from "../assets3d";
import { mouthOpenAt } from "../lessonAudio";
import { Html, useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, MeshStandardMaterial } from "three";
import { randInt } from "three/src/math/MathUtils";

const ANIMATION_FADE_TIME = 0.5;

// The "rpm" teacher's animation file was made for the other male model, whose bones are named
// "mixamorig2:Hips", "mixamorig2:LeftArm" and so on. This model's bones are "Hips", "LeftArm":
// the same skeleton without the prefix. With the names not matching, no animation was applied
// and he stood with his arms straight out. Renaming the tracks fixes that. Only rotations are
// kept, because the two models are different sizes and positions would stretch him.
const retargetForRpm = (clips) =>
  clips.map((clip) => {
    const copy = clip.clone();
    copy.tracks = copy.tracks
      .filter((track) => track.name.endsWith(".quaternion"))
      .map((track) => {
        track.name = track.name.replace(/^mixamorig\d*:?/, "");
        return track;
      });
    return copy;
  });

// Azure viseme id -> Ready Player Me mouth shape. The names must match the model's morph
// targets exactly (viseme_sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, I, O, U).
const AZURE_ID_TO_RPM_VISEME = {
  0: "viseme_sil",
  1: "viseme_aa",
  2: "viseme_aa",
  3: "viseme_O",
  4: "viseme_E",
  5: "viseme_RR",
  6: "viseme_I",
  7: "viseme_U",
  8: "viseme_O",
  9: "viseme_aa",
  10: "viseme_O",
  11: "viseme_aa",
  12: "viseme_kk",
  13: "viseme_RR",
  14: "viseme_nn",
  15: "viseme_SS",
  16: "viseme_CH",
  17: "viseme_TH",
  18: "viseme_FF",
  19: "viseme_DD",
  20: "viseme_kk",
  21: "viseme_PP",
};

export function Teacher({ teacher, ...props }) {
  const group = useRef();

  // Check if the current teacher is the new RPM model
  const isRpm = teacher === "rpm";

  // Model Loading
  const { scene } = useGLTF(modelUrl(`Teacher_${teacher}`));

  useEffect(() => {
    scene.traverse((child) => {
      if (child.material) {
        child.material = new MeshStandardMaterial({
          map: child.material.map,
        });
      }
    });

    // --- 🆕 For RPM models: store eye objects for blinking ---
    if (isRpm) {
      const leftEye = scene.getObjectByName("EyeLeft");
      const rightEye = scene.getObjectByName("EyeRight");
      scene.userData.leftEye = leftEye;
      scene.userData.rightEye = rightEye;
    }
  }, [scene]);

  const currentMessage = useAITeacher((state) => state.currentMessage);
  const loading = useAITeacher((state) => state.loading);
  const { animations } = useGLTF(modelUrl(`animations_${teacher}`));
  const clips = useMemo(() => (isRpm ? retargetForRpm(animations) : animations), [animations, isRpm]);
  const { actions, mixer } = useAnimations(clips, group);
  const [animation, setAnimation] = useState("Idle");

  const [blink, setBlink] = useState(false);

  useEffect(() => {
    let blinkTimeout;
    const nextBlink = () => {
      blinkTimeout = setTimeout(() => {
        setBlink(true);
        setTimeout(() => {
          setBlink(false);
          nextBlink();
        }, 160); // smoother blink
      }, randInt(1000, 5000));
    };
    nextBlink();
    return () => clearTimeout(blinkTimeout);
  }, []);

  useEffect(() => {
    if (loading) {
      setAnimation("Thinking");
    } else if (currentMessage) {
      setAnimation(randInt(0, 1) ? "Talking" : "Talking2");
    } else {
      setAnimation("Idle");
    }
  }, [currentMessage, loading]);

  useFrame(({ camera }) => {
    // Smile logic remains
    lerpMorphTarget("mouthSmile", 0.2, 0.5);

    // --- 🆕 Blink Fix: RPM uses eye mesh visibility ---
    if (isRpm) {
      const { leftEye, rightEye } = scene.userData;
      if (leftEye && rightEye) {
        const closed = blink;
        leftEye.visible = !closed;
        rightEye.visible = !closed;
      }
    } else {
      // Old models: use morph-based blink
      lerpMorphTarget("eye_close", blink ? 1 : 0, 0.5);
    }

    // --- Conditional lip sync reset ---
    if (isRpm) {
      Object.values(AZURE_ID_TO_RPM_VISEME).forEach((visemeName) => {
        lerpMorphTarget(visemeName, 0, 0.1);
      });
    } else {
      for (let i = 0; i <= 21; i++) {
        lerpMorphTarget(i, 0, 0.1);
      }
    }

    // Live answers without lip-sync data: open the mouth with the loudness of the voice.
    if (
      currentMessage?.audioPlayer &&
      !currentMessage.visemes?.length &&
      currentMessage.mouth &&
      !currentMessage.audioPlayer.paused
    ) {
      const open = mouthOpenAt(currentMessage.mouth, currentMessage.audioPlayer.currentTime);
      // Azure viseme 1 is the open "aa" mouth (index 1 on the older models, viseme_aa on RPM).
      lerpMorphTarget(isRpm ? AZURE_ID_TO_RPM_VISEME[1] : 1, open, 0.35);
    }

    if (
      currentMessage &&
      currentMessage.visemes &&
      currentMessage.audioPlayer
    ) {
      for (let i = currentMessage.visemes.length - 1; i >= 0; i--) {
        const viseme = currentMessage.visemes[i];
        if (currentMessage.audioPlayer.currentTime * 1000 >= viseme[0]) {
          let targetViseme = viseme[1];
          if (isRpm) {
            targetViseme = AZURE_ID_TO_RPM_VISEME[viseme[1]];
          }
          if (targetViseme !== undefined) {
            lerpMorphTarget(targetViseme, 1, 0.2);
          }
          break;
        }
      }
      if (
        actions[animation].time >
        actions[animation].getClip().duration - ANIMATION_FADE_TIME
      ) {
        setAnimation((animation) =>
          animation === "Talking" ? "Talking2" : "Talking"
        );
      }
    }
  });

  useEffect(() => {
    actions[animation]
      ?.reset()
      .fadeIn(mixer.time > 0 ? ANIMATION_FADE_TIME : 0)
      .play();
    return () => {
      actions[animation]?.fadeOut(ANIMATION_FADE_TIME);
    };
  }, [animation, actions]);

  const lerpMorphTarget = (target, value, speed = 0.1) => {
    scene.traverse((child) => {
      if (child.isSkinnedMesh && child.morphTargetDictionary) {
        let index;
        if (typeof target === "number") {
          index = target;
        } else {
          index = child.morphTargetDictionary[target];
        }

        if (
          index === undefined ||
          child.morphTargetInfluences[index] === undefined
        ) {
          return;
        }

        child.morphTargetInfluences[index] = MathUtils.lerp(
          child.morphTargetInfluences[index],
          value,
          speed
        );
      }
    });
  };

  const [thinkingText, setThinkingText] = useState(".");

  useEffect(() => {
    if (loading) {
      const interval = setInterval(() => {
        setThinkingText((thinkingText) => {
          if (thinkingText.length === 3) {
            return ".";
          }
          return thinkingText + ".";
        });
      }, 500);
      return () => clearInterval(interval);
    }
  }, [loading]);

  return (
    <group {...props} dispose={null} ref={group}>
      {loading && (
        <Html position-y={teacher === "Nanami" ? 1.6 : 1.8}>
          <div className="flex justify-center items-center -translate-x-1/2">
            <span className="relative flex h-8 w-8 items-center justify-center">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex items-center justify-center duration-75 rounded-full h-8 w-8 bg-white/80">
                {thinkingText}
              </span>
            </span>
          </div>
        </Html>
      )}
      <primitive object={scene} />
    </group>
  );
}

/** The 3D pictures in public/objects. Each has a still, <name>.webp, and a folder of frames that turn it. */
export const turnFrames = 16;

type TurningPicture = {
  width: number;
  height: number;
  /** One frame's size in pixels, and where it sits over the still, in percent of the still's box. */
  frame: { width: number; height: number; left: number; top: number; across: number };
};

const pictures = {
  coins: {
    width: 1394,
    height: 709,
    frame: { width: 967, height: 454, left: -3.31, top: -0.15, across: 108.58 },
  },
  bubbles: {
    width: 1188,
    height: 848,
    frame: { width: 683, height: 487, left: -0.14, top: 0.01, across: 100.28 },
  },
  links: {
    width: 1360,
    height: 699,
    frame: { width: 966, height: 493, left: -0.08, top: -3.82, across: 105.0 },
  },
  lock: {
    width: 381,
    height: 530,
    frame: { width: 275, height: 390, left: -3.11, top: -0.57, across: 103.11 },
  },
  coin: {
    width: 488,
    height: 528,
    frame: { width: 372, height: 371, left: -7.03, top: -0.14, across: 108.9 },
  },
} satisfies Record<string, TurningPicture>;

export type ObjectName = keyof typeof pictures;
export const objects: Record<ObjectName, TurningPicture> = pictures;

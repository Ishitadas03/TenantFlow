// Minimal geometric Lottie vector animation (jet-black core + electric-yellow pulse ring)
export const workspaceFlowAnimation = {
  v: "5.7.4",
  fr: 60,
  ip: 0,
  op: 120,
  w: 64,
  h: 64,
  nm: "WorkspacePulse",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "OuterRing",
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 0, s: [85], e: [15] },
            { t: 90, s: [15], e: [85] },
            { t: 120, s: [85] },
          ],
        },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [32, 32, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [60, 60, 100], e: [115, 115, 100] },
            { t: 90, s: [115, 115, 100], e: [60, 60, 100] },
            { t: 120, s: [60, 60, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [44, 44] },
          nm: "Ellipse",
        },
        {
          ty: "st",
          c: { a: 0, k: [0.965, 0.933, 0, 1] },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 4 },
          lc: 2,
          lj: 2,
          nm: "Stroke",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "InnerCore",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: {
          a: 1,
          k: [
            { t: 0, s: [0], e: [180] },
            { t: 120, s: [180] },
          ],
        },
        p: { a: 0, k: [32, 32, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [92, 92, 100], e: [104, 104, 100] },
            { t: 60, s: [104, 104, 100], e: [92, 92, 100] },
            { t: 120, s: [92, 92, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        {
          ty: "rc",
          d: 1,
          s: { a: 0, k: [18, 18] },
          p: { a: 0, k: [0, 0] },
          r: { a: 0, k: 6 },
          nm: "Rect",
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.024, 0.024, 0.031, 1] },
          o: { a: 0, k: 100 },
          nm: "Fill",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
    },
  ],
};

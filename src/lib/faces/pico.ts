/**
 * pico — face detection with pixel intensity comparisons organized in decision trees.
 *
 * Adapted (as an ES module, no globals) from picojs, MIT license:
 *   https://github.com/nenadmarkus/picojs  (Nenad Markus)
 * Algorithm: N. Markus, M. Frljak, I. S. Pandzic, J. Ahlberg, R. Forchheimer,
 *   "Object Detection with Pixel Intensity Comparisons Organized in Decision Trees",
 *   http://arxiv.org/abs/1305.4537
 * The `facefinder` cascade (public/models/facefinder) comes from
 *   https://github.com/nenadmarkus/pico (MIT, see public/models/facefinder.LICENSE.txt).
 */

/** Grayscale image, row-major, one byte per pixel. */
export interface GrayImage {
  pixels: Uint8Array;
  nrows: number;
  ncols: number;
  ldim: number;
}

export interface CascadeParams {
  shiftfactor: number;
  scalefactor: number;
  minsize: number;
  maxsize: number;
}

/** [row, col, size, quality] — centre and side of a square detection, in pixels. */
export type Detection = [number, number, number, number];

export type Classifier = (r: number, c: number, s: number, pixels: Uint8Array, ldim: number) => number;

export function unpackCascade(bytes: Uint8Array): Classifier {
  const dview = new DataView(new ArrayBuffer(4));
  const readInt = (p: number) => {
    for (let k = 0; k < 4; k++) dview.setUint8(k, bytes[p + k]);
    return dview.getInt32(0, true);
  };
  const readFloat = (p: number) => {
    for (let k = 0; k < 4; k++) dview.setUint8(k, bytes[p + k]);
    return dview.getFloat32(0, true);
  };

  // Skip the version number and learning data (8 bytes), then tree depth and tree count.
  let p = 8;
  const tdepth = readInt(p);
  p += 4;
  const ntrees = readInt(p);
  p += 4;

  const leaves = Math.pow(2, tdepth);
  const tcodes: number[] = [];
  const tpreds: number[] = [];
  const thresh: number[] = [];
  for (let t = 0; t < ntrees; ++t) {
    // Binary tests in the internal nodes (4 signed bytes each; node 0 unused).
    tcodes.push(0, 0, 0, 0);
    for (let k = 0; k < 4 * leaves - 4; k++) tcodes.push((bytes[p + k] << 24) >> 24);
    p += 4 * leaves - 4;
    // Predictions in the leaves.
    for (let i = 0; i < leaves; ++i) {
      tpreds.push(readFloat(p));
      p += 4;
    }
    thresh.push(readFloat(p));
    p += 4;
  }
  const codes = new Int8Array(tcodes);
  const preds = new Float32Array(tpreds);
  const ths = new Float32Array(thresh);

  return function classifyRegion(r, c, s, pixels, ldim) {
    r = 256 * r;
    c = 256 * c;
    let root = 0;
    let o = 0;
    for (let i = 0; i < ntrees; ++i) {
      let idx = 1;
      for (let j = 0; j < tdepth; ++j) {
        const a = pixels[((r + codes[root + 4 * idx] * s) >> 8) * ldim + ((c + codes[root + 4 * idx + 1] * s) >> 8)];
        const b = pixels[((r + codes[root + 4 * idx + 2] * s) >> 8) * ldim + ((c + codes[root + 4 * idx + 3] * s) >> 8)];
        idx = 2 * idx + (a <= b ? 1 : 0);
      }
      o += preds[leaves * i + idx - leaves];
      if (o <= ths[i]) return -1;
      root += 4 * leaves;
    }
    return o - ths[ntrees - 1];
  };
}

export function runCascade(image: GrayImage, classify: Classifier, params: CascadeParams): Detection[] {
  const { pixels, nrows, ncols, ldim } = image;
  const detections: Detection[] = [];
  let scale = params.minsize;
  while (scale <= params.maxsize) {
    const step = Math.max(params.shiftfactor * scale, 1) >> 0;
    const offset = (scale / 2 + 1) >> 0;
    for (let r = offset; r <= nrows - offset; r += step) {
      for (let c = offset; c <= ncols - offset; c += step) {
        const q = classify(r, c, scale, pixels, ldim);
        if (q > 0) detections.push([r, c, scale, q]);
      }
    }
    scale *= params.scalefactor;
  }
  return detections;
}

/** Non-maximum suppression: merges overlapping detections; quality is summed per cluster. */
export function clusterDetections(dets: Detection[], iouThreshold: number): Detection[] {
  const sorted = dets.slice().sort((a, b) => b[3] - a[3]);
  const iou = (d1: Detection, d2: Detection) => {
    const [r1, c1, s1] = d1;
    const [r2, c2, s2] = d2;
    const overr = Math.max(0, Math.min(r1 + s1 / 2, r2 + s2 / 2) - Math.max(r1 - s1 / 2, r2 - s2 / 2));
    const overc = Math.max(0, Math.min(c1 + s1 / 2, c2 + s2 / 2) - Math.max(c1 - s1 / 2, c2 - s2 / 2));
    return (overr * overc) / (s1 * s1 + s2 * s2 - overr * overc);
  };
  const assigned: boolean[] = [];
  const clusters: Detection[] = [];
  for (let i = 0; i < sorted.length; ++i) {
    if (assigned[i]) continue;
    let r = 0;
    let c = 0;
    let s = 0;
    let q = 0;
    let n = 0;
    for (let j = i; j < sorted.length; ++j) {
      if (iou(sorted[i], sorted[j]) > iouThreshold) {
        assigned[j] = true;
        r += sorted[j][0];
        c += sorted[j][1];
        s += sorted[j][2];
        q += sorted[j][3];
        n++;
      }
    }
    clusters.push([r / n, c / n, s / n, q]);
  }
  return clusters;
}

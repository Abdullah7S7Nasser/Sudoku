type Bounds = { x: number; y: number; width: number; height: number };
const fonts = ['Arial', 'Verdana', 'Georgia', 'Times New Roman', 'system-ui', 'monospace'];
const glyphWidth = 16;
const glyphHeight = 22;
let samples: { digit: number; bitmap: Uint8Array; holes: number }[] | undefined;

function canvas(width: number, height: number) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const context = surface.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Image reading is unavailable in this browser.');
  return { surface, context };
}

function brightness(image: ImageData) {
  const values = new Uint8Array(image.width * image.height);
  for (let pixel = 0; pixel < values.length; pixel++) {
    const index = pixel * 4;
    const opacity = image.data[index + 3] / 255;
    values[pixel] = opacity * Math.round(image.data[index] * .299 + image.data[index + 1] * .587 + image.data[index + 2] * .114) + (1 - opacity) * 255;
  }
  return values;
}

function glyph(values: Uint8Array, width: number, height: number) {
  const sorted = values.slice().sort();
  const lowest = sorted[Math.floor(sorted.length * .02)];
  const white = sorted[Math.floor(sorted.length * .8)];
  if (white - lowest < 34) return undefined;
  const threshold = Math.min(white - 28, (white + lowest) / 2);
  const visited = new Uint8Array(values.length);
  let best: number[] = [];
  for (let at = 0; at < values.length; at++) {
    if (values[at] > threshold || visited[at]) continue;
    const group = [at];
    visited[at] = 1;
    for (const index of group) {
      const x = index % width;
      const neighbors = [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, index - width, index + width];
      for (const next of neighbors) {
        if (next < 0 || next >= values.length || visited[next] || values[next] > threshold) continue;
        visited[next] = 1;
        group.push(next);
      }
    }
    if (group.length > best.length) best = group;
  }
  if (best.length < width * height * .018) return undefined;
  let left = width, right = 0, top = height, bottom = 0;
  const pixels = new Set(best);
  for (const index of best) {
    const x = index % width, y = Math.floor(index / width);
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (bottom - top < height * .27 || right - left > width * .88 || left === right || top === bottom) return undefined;
  const bitmap = new Uint8Array(glyphWidth * glyphHeight);
  for (let r = 0; r < glyphHeight; r++) for (let c = 0; c < glyphWidth; c++) {
    const sourceX = Math.round(left + c * (right - left) / (glyphWidth - 1));
    const sourceY = Math.round(top + r * (bottom - top) / (glyphHeight - 1));
    bitmap[r * glyphWidth + c] = Number(pixels.has(sourceY * width + sourceX));
  }
  return bitmap;
}

function enclosedHoles(bitmap: Uint8Array) {
  const seen = new Uint8Array(bitmap.length);
  let holes = 0;
  for (let at = 0; at < bitmap.length; at++) {
    if (seen[at] || bitmap[at]) continue;
    const area = [at];
    seen[at] = 1;
    let touchesEdge = false;
    for (const index of area) {
      const x = index % glyphWidth, y = Math.floor(index / glyphWidth);
      if (!x || x === glyphWidth - 1 || !y || y === glyphHeight - 1) touchesEdge = true;
      const neighbors = [
        x > 0 ? index - 1 : -1, x < glyphWidth - 1 ? index + 1 : -1, index - glyphWidth, index + glyphWidth,
      ];
      for (const next of neighbors) {
        if (next < 0 || next >= bitmap.length || seen[next] || bitmap[next]) continue;
        seen[next] = 1;
        area.push(next);
      }
    }
    if (!touchesEdge && area.length >= 6) holes++;
  }
  return holes;
}

function templates() {
  if (samples) return samples;
  const { surface, context } = canvas(100, 100);
  const { context: normalized } = canvas(64, 64);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  samples = [];
  for (const family of fonts) for (const weight of [400, 550, 650, 750]) for (const size of [43, 55, 62]) {
    for (let digit = 1; digit <= 9; digit++) {
      context.fillStyle = '#fff'; context.fillRect(0, 0, 100, 100);
      context.fillStyle = '#152921'; context.font = `${weight} ${size}px ${family}`; context.fillText(String(digit), 50, 50);
      normalized.drawImage(surface, 15, 15, 70, 70, 0, 0, 64, 64);
      const bitmap = glyph(brightness(normalized.getImageData(0, 0, 64, 64)), 64, 64);
      if (bitmap) samples.push({ digit, bitmap, holes: enclosedHoles(bitmap) });
    }
  }
  return samples;
}

function linePositions(counts: number[], cross: number) {
  const peaks: number[] = [];
  let start = -1;
  for (let index = 0; index <= counts.length; index++) {
    if ((counts[index] ?? 0) >= cross * .28) {
      if (start < 0) start = index;
    } else if (start >= 0) {
      if (index - start < counts.length * .055) peaks.push((start + index - 1) / 2);
      start = -1;
    }
  }
  let best: { start: number; end: number; score: number } | undefined;
  for (const first of peaks) for (const last of peaks) {
    const span = last - first;
    if (span < 90) continue;
    const step = span / 9;
    const tolerance = Math.max(2.5, step * .10);
    const hasEdge = (index: number) => peaks.some(peak => Math.abs(peak - (first + step * index)) < tolerance);
    let score = 0;
    for (let index = 0; index < 10; index++) if (hasEdge(index)) score++;
    const hasBoxEdges = hasEdge(3) && hasEdge(6);
    if ((score >= 5 || hasBoxEdges) && (!best || score > best.score || score === best.score && span > best.end - best.start)) best = { start: first, end: last, score };
  }
  return best;
}

export function findImageBoard(surface: HTMLCanvasElement): Bounds {
  const { width, height } = surface;
  const context = surface.getContext('2d', { willReadFrequently: true })!;
  const values = brightness(context.getImageData(0, 0, width, height));
  const rows = Array<number>(height).fill(0);
  const columns = Array<number>(width).fill(0);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (values[y * width + x] < 195) { rows[y]++; columns[x]++; }
  }
  const horizontal = linePositions(columns, height);
  const vertical = linePositions(rows, width);
  if (horizontal && vertical) {
    const w = horizontal.end - horizontal.start, h = vertical.end - vertical.start;
    if (w / h > .78 && w / h < 1.28) return { x: horizontal.start / width, y: vertical.start / height, width: w / width, height: h / height };
  }
  const side = Math.min(width, height);
  return { x: (width - side) / (2 * width), y: (height - side) / (2 * height), width: side / width, height: side / height };
}

export async function openImage(file: File, rotate = 0) {
  if (file.size > 12_000_000 || !/^image\/(png|jpeg|webp|bmp|gif)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP, BMP, or GIF under 12 MB.');
  const image = await createImageBitmap(file);
  try {
    const angle = rotate % 360;
    const ratio = Math.min(1, 1200 / Math.max(image.width, image.height));
    const w = Math.round(image.width * ratio), h = Math.round(image.height * ratio);
    const sideways = angle === 90 || angle === 270;
    const { surface, context } = canvas(sideways ? h : w, sideways ? w : h);
    context.fillStyle = '#fff'; context.fillRect(0, 0, surface.width, surface.height);
    context.translate(surface.width / 2, surface.height / 2);
    context.rotate(angle * Math.PI / 180);
    context.drawImage(image, -w / 2, -h / 2, w, h);
    return surface;
  } finally { image.close(); }
}

export function readImageDigits(surface: HTMLCanvasElement, bounds: Bounds) {
  const { context } = canvas(64, 64);
  const examples = templates();
  const values = [];
  let uncertain = 0;
  const cellWidth = surface.width * bounds.width / 9;
  const cellHeight = surface.height * bounds.height / 9;
  if (cellWidth < 9 || cellHeight < 9) throw new Error('Select a larger crop or use a higher-resolution image.');
  for (let cell = 0; cell < 81; cell++) {
    const x = bounds.x * surface.width + ((cell % 9) + .15) * cellWidth;
    const y = bounds.y * surface.height + (Math.floor(cell / 9) + .15) * cellHeight;
    context.fillStyle = '#fff'; context.fillRect(0, 0, 64, 64);
    context.drawImage(surface, x, y, cellWidth * .7, cellHeight * .7, 0, 0, 64, 64);
    const bitmap = glyph(brightness(context.getImageData(0, 0, 64, 64)), 64, 64);
    if (!bitmap) { values.push(0); continue; }
    const holes = enclosedHoles(bitmap);
    const scores = Array<number>(10).fill(Infinity);
    for (const sample of examples) {
      let difference = 0;
      for (let index = 0; index < bitmap.length; index++) difference += bitmap[index] ^ sample.bitmap[index];
      difference += Math.abs(holes - sample.holes) * 16;
      if (difference < scores[sample.digit]) scores[sample.digit] = difference;
    }
    const ordered = scores.map((score, digit) => ({ score, digit })).filter(item => item.digit).sort((a, b) => a.score - b.score);
    const [best, runnerUp] = ordered;
    if (best.score > bitmap.length * .29) { values.push(0); uncertain++; continue; }
    if (runnerUp.score - best.score < 9) uncertain++;
    values.push(best.digit);
  }
  return { values, uncertain };
}

export type { Bounds };

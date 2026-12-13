export interface Venn {
  left: { x: number; r: number };
  right: { x: number; r: number };
  width: number;
  height: number;
}

export function lens(a: number, b: number, d: number): number {
  if (d >= a + b) return 0;
  if (d <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
  const part = (r: number, other: number) => {
    const angle = Math.acos((d * d + r * r - other * other) / (2 * d * r));
    return r * r * (angle - Math.sin(2 * angle) / 2);
  };
  return part(a, b) + part(b, a);
}

export function venn(onlyLeft: number, onlyRight: number, shared: number, radius = 100): Venn {
  const left = onlyLeft + shared;
  const right = onlyRight + shared;
  const scale = radius / Math.sqrt(Math.max(1, left, right));
  const a = Math.sqrt(left) * scale;
  const b = Math.sqrt(right) * scale;
  let distance = a + b + radius * 0.12;
  if (shared > 0) {
    const target = Math.PI * shared * scale * scale;
    let near = Math.abs(a - b);
    let far = a + b;
    for (let i = 0; i < 60; i++) {
      const middle = (near + far) / 2;
      if (lens(a, b, middle) > target) near = middle;
      else far = middle;
    }
    distance = (near + far) / 2;
  }
  const low = Math.min(-a, distance - b);
  const high = Math.max(a, distance + b);
  const pad = 8;
  return { left: { x: pad - low, r: a }, right: { x: pad - low + distance, r: b }, width: high - low + pad * 2, height: Math.max(a, b, 1) * 2 + pad * 2 };
}

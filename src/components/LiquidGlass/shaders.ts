export const VERTEX_SHADER = /* glsl */ `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  // v_uv: (0,0) top-left → (1,1) bottom-right, matching DOM coordinates.
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Optical glass:
 *  - rounded-rect SDF → edge proximity + smooth outward normal
 *  - displacement strongest at the curved rim, calm center
 *  - red / blue samples pushed in opposite directions (chromatic dispersion)
 *  - pointer adds a localized lens + extra dispersion near the closest rim
 */
export const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2  u_size;        // element size (css px)
uniform vec2  u_origin;      // element top-left in viewport (css px)
uniform vec2  u_imgOffset;   // where the cover-fitted backdrop starts (css px)
uniform vec2  u_imgSize;     // drawn size of the cover-fitted backdrop (css px)
uniform float u_radius;
uniform float u_refraction;  // max displacement at rim (css px)
uniform float u_rgb;         // RGB separation (css px)
uniform float u_blur;        // frost radius (css px)
uniform vec2  u_pointer;     // normalized 0..1 inside element
uniform float u_intensity;   // 0..1 pointer influence (eased)

float sdRoundRect(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 toTexUv(vec2 viewportPx) {
  return clamp((viewportPx - u_imgOffset) / u_imgSize, vec2(0.0), vec2(1.0));
}

vec3 frost(vec2 viewportPx) {
  vec2 o = vec2(u_blur);
  vec3 c = texture2D(u_tex, toTexUv(viewportPx)).rgb * 0.4;
  c += texture2D(u_tex, toTexUv(viewportPx + vec2( o.x,  o.y))).rgb * 0.15;
  c += texture2D(u_tex, toTexUv(viewportPx + vec2(-o.x,  o.y))).rgb * 0.15;
  c += texture2D(u_tex, toTexUv(viewportPx + vec2( o.x, -o.y))).rgb * 0.15;
  c += texture2D(u_tex, toTexUv(viewportPx + vec2(-o.x, -o.y))).rgb * 0.15;
  return c;
}

void main() {
  vec2 frag = v_uv * u_size;
  vec2 hs = u_size * 0.5;
  vec2 p = frag - hs;
  float r = min(u_radius, min(hs.x, hs.y));

  float d = sdRoundRect(p, hs, r);       // < 0 inside
  float inside = -d;
  float alpha = clamp(inside + 0.5, 0.0, 1.0);
  if (alpha <= 0.0) discard;

  // Width of the refracting bevel.
  float bevel = min(max(r * 1.1, 14.0), min(hs.x, hs.y));
  float edge = 1.0 - clamp(inside / bevel, 0.0, 1.0);
  edge = edge * edge * (3.0 - 2.0 * edge);  // smoothstep falloff → calm center

  // Smooth outward normal (rounded by the bevel so it has no seams).
  vec2 q = abs(p) - (hs - r - bevel);
  vec2 n = normalize(max(q, vec2(1e-3))) * sign(p + 1e-6);

  // Pointer: localized lens that leans toward the nearest rim.
  vec2 pp = u_pointer * u_size;
  float sigma = max(min(u_size.x, u_size.y) * 0.45, 24.0);
  float near = exp(-dot(frag - pp, frag - pp) / (2.0 * sigma * sigma));
  float wideEdge = 1.0 - clamp(inside / (bevel * 2.2), 0.0, 1.0);
  float local = u_intensity * near * wideEdge;

  float disp = u_refraction * (edge + local * 1.25);
  float split = u_rgb * (edge * 0.8 + local * 1.8);

  vec2 base = u_origin + frag;
  vec2 dir = -n;
  vec3 col;
  col.r = frost(base + dir * (disp + split)).r;
  col.g = frost(base + dir * disp).g;
  col.b = frost(base + dir * (disp - split)).b;

  // Rim light: brighter on the top-left, thin bright line on the very edge.
  float rim = smoothstep(2.0, 0.0, inside);
  float light = max(dot(n, normalize(vec2(-0.6, -1.0))), 0.0);
  col += rim * (0.18 + 0.35 * light);
  col += edge * light * 0.06;

  // Soft specular following the pointer.
  col += local * 0.08;

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

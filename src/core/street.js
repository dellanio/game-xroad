/**
 * What polished paint, chrome and glass see on the avenue: the pastel fronts on one side, palms on the other, the road below.
 * Worked out per pixel from the place and the direction, so reflections slide over the bodywork as the street goes by.
 * Returns the colour and how much of the sky it hides. Off the avenue it returns nothing and the sky stays.
 */
export const STREET = /* glsl */`
  float stH(float n){ return fract(sin(n * 78.233 + 1.7) * 43758.5453); }
  float stN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float n = i.x + i.y * 57.; return mix(mix(stH(n), stH(n + 1.), f.x), mix(stH(n + 57.), stH(n + 58.), f.x), f.y); }
  vec4 street(vec3 P, vec3 R){
    float zone = smoothstep(46., 26., P.x) * smoothstep(-24., -17., P.x), blur = min(length(fwidth(R)), .5) * 1.5; P.z = mod(P.z, 1440.); vec4 o = vec4(0.);
    if (zone <= 0.) { // on the beach: dunes and palms on the land side, umbrellas and the sea on the other
      float az = atan(R.z, R.x), land = smoothstep(.15, -.15, R.x), h = mix(.035 + .05 * stN(vec2(az * 12., 3.)) * step(.4, stN(vec2(az * 9., 8.))), .07 + .17 * stN(vec2(az * 9., 1.)), land);
      return vec4(mix(vec3(.05, .26, .32), vec3(.10, .12, .055), land), smoothstep(h + .02 + blur * .4, h - .02 - blur * .4, R.y) * smoothstep(-.03, .0, R.y)); }
    if (R.y < 0.) { float t = min(P.y / max(-R.y, .004), 90.); float x = P.x + R.x * t, w = .1 + t * (.03 + blur); vec3 c = mix(vec3(.105, .108, .115), vec3(.44, .35, .30), smoothstep(9.3 - w, 9.3 + w, abs(x))); c = mix(c, vec3(.60, .44, .08), .8 * smoothstep(.3 + w, .3 - w * .2, abs(x))); c = mix(c, vec3(.13, .19, .06), smoothstep(16. - w, 16. + w, x)); o = vec4(c, smoothstep(.0, .05, -R.y)); }
    else if (R.x < 0.) { float t = (P.x + 15.5) / max(-R.x, 1e-3); if (t > 0. && t < 420.) { float y = P.y + R.y * t, z = P.z + R.z * t, id = floor(z / 20.), h = 9.5 + 6. * stH(id), w = .02 + t * (.010 + blur); vec3 wall = .74 * (.66 + .34 * cos(6.2832 * (stH(id + 3.) + vec3(0., .33, .67)))); vec2 f = abs(fract(vec2(z / 3.4, y / 3.25)) - .5); wall = mix(wall, vec3(.045, .06, .07), .85 * smoothstep(.27 + w * .3, .27 - w * .3, f.x) * smoothstep(.27 + w * .3, .27 - w * .3, f.y) * step(3.9, y)); wall = mix(wall, vec3(.05, .045, .04), smoothstep(3.2 + w, 3.2 - w, y)); wall = mix(wall, vec3(.62, .30, .24), smoothstep(.5 + w, .5 - w, abs(y - 3.5))); o = vec4(wall, smoothstep(h + w * 3., h - w * 3., y) * smoothstep(420., 140., t)); } }
    if (R.x > 0. && R.y >= 0.) { float t = ((P.x < 13. ? 13.5 : 40.) - P.x) / max(R.x, 1e-3); if (t < 420.) { float y = P.y + R.y * t, z = P.z + R.z * t, w = .10 + t * (.012 + blur); float n = stN(vec2(z * .42, y * .55)) * .62 + stN(vec2(z * 1.5, y * 1.9)) * .38, crown = smoothstep(3.8, 6.2, y) * smoothstep(12.5, 8.8, y); float leaf = smoothstep(.40 - w, .50 + w, n * crown + crown * .12), trunk = smoothstep(.045 + w * .2, .03, abs(fract(z / 5.) - .5)) * step(y, 7.), low = smoothstep(1.5 + w, 1.1 - w, y + n * .5); vec3 c = mix(vec3(.20, .16, .11), vec3(.045, .085, .025), leaf); c = mix(c, vec3(.16, .16, .09), low); o = vec4(c, max(max(leaf, trunk), low) * smoothstep(420., 120., t)); } }
    o.a *= zone; return o; }`;

/** World position and mirrored direction of a fragment in one of three's physical materials. */
export const STREET_AT = (n) => `street(cameraPosition - vViewPosition * mat3(viewMatrix), inverseTransformDirection(reflect(-normalize(vViewPosition), ${n}), viewMatrix))`;

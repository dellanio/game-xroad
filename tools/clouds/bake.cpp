// Bakes a panorama of volumetric cumulus clouds, lit by the sun of the game, once and offline.
// g++ -O3 -march=native -ffast-math -pthread bake.cpp -o bake && ./bake 8192 1024 out.rgba
// Azimuth 0 looks to -Z (north) and grows towards +X (east, the sea). Rows go from TOP degrees down to 0.
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <thread>
#include <atomic>
#include <algorithm>
using namespace std;
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static float len(V a) { return sqrtf(dot(a, a)); }
static V norm(V a) { return a * (1.f / len(a)); }
static float mixf(float a, float b, float t) { return a + (b - a) * t; }
static float clamp01(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
static float sstep(float a, float b, float x) { float t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

static inline uint32_t h3(int x, int y, int z) { uint32_t h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static inline float grad(uint32_t h, float x, float y, float z) { switch (h & 15) {
  case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x + z; case 5: return -x + z; case 6: return x - z; case 7: return -x - z;
  case 8: return y + z; case 9: return -y + z; case 10: return y - z; case 11: return -y - z; case 12: return y + x; case 13: return -y + z; case 14: return y - x; default: return -y - z; } }
static float perlin(V p) {
  int X = (int)floorf(p.x), Y = (int)floorf(p.y), Z = (int)floorf(p.z); float x = p.x - X, y = p.y - Y, z = p.z - Z;
  auto f = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); }; float u = f(x), v = f(y), w = f(z);
  auto g = [&](int i, int j, int k) { return grad(h3(X + i, Y + j, Z + k), x - i, y - j, z - k); };
  return mixf(mixf(mixf(g(0,0,0), g(1,0,0), u), mixf(g(0,1,0), g(1,1,0), u), v), mixf(mixf(g(0,0,1), g(1,0,1), u), mixf(g(0,1,1), g(1,1,1), u), v), w);
}
// distance to the nearest random point: round bumps, which is what gives a cumulus its cauliflower surface
static float worley(V p) {
  int X = (int)floorf(p.x), Y = (int)floorf(p.y), Z = (int)floorf(p.z); float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint32_t h = h3(X + i, Y + j, Z + k); float dx = X + i + (h & 1023) / 1023.f - p.x, dy = Y + j + ((h >> 10) & 1023) / 1023.f - p.y, dz = Z + k + ((h >> 20) & 1023) / 1023.f - p.z;
    best = min(best, dx * dx + dy * dy + dz * dz); }
  return sqrtf(best);
}
static uint32_t seed = 90210; static float rnd() { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return (seed & 0xffffff) / 16777216.f; }
struct Ball { V c; float r; };
struct Cloud { V c; float R, H; vector<Ball> b; };
static vector<Cloud> clouds;
static const float BASE = 900;
static void makeCloud(float x, float z, float size, float tall) {
  Cloud c; c.c = {x, BASE, z}; float ang = rnd() * 6.283f; int heads = 2 + (int)(rnd() * 4);
  for (int h = 0; h < heads; h++) {
    float t = heads == 1 ? 0 : (h / (heads - 1.f) - 0.5f) * 1.7f, hx = cosf(ang) * t * size + (rnd() - 0.5f) * size * 0.4f, hz = sinf(ang) * t * size + (rnd() - 0.5f) * size * 0.4f;
    float hh = size * tall * (0.45f + 0.75f * rnd()) * (1 - 0.35f * fabsf(t)); int n = 9 + (int)(rnd() * 8);
    for (int i = 0; i < n; i++) { float k = i / (float)n, r = size * mixf(0.44f, 0.17f, k) * (0.75f + 0.5f * rnd()), a = rnd() * 6.283f, d = size * mixf(0.42f, 0.12f, k) * sqrtf(rnd());
      V at = {x + hx + cosf(a) * d, BASE + r * 0.35f + hh * k, z + hz + sinf(a) * d}; c.b.push_back({at, r});
      for (int j = 0; j < 4; j++) { float u = rnd() * 6.283f, w = rnd() * 1.25f - 0.25f, s = r * (0.28f + 0.24f * rnd()), e = r * 0.86f, cw = sqrtf(max(0.f, 1 - w * w)); c.b.push_back({{at.x + cosf(u) * cw * e, max(BASE + s * 0.5f, at.y + w * e), at.z + sinf(u) * cw * e}, s}); } }
  }
  // small torn pieces around the foot
  int torn = 1 + (int)(rnd() * 4); for (int i = 0; i < torn; i++) { float a = rnd() * 6.283f, d = size * (0.95f + rnd() * 0.6f), y = BASE + rnd() * size * 0.25f;
    for (int j = 0; j < 5; j++) { float r = size * (0.035f + 0.07f * rnd()); c.b.push_back({{x + cosf(a) * d + (rnd() - 0.5f) * size * 0.26f, y + r + rnd() * size * 0.05f, z + sinf(a) * d + (rnd() - 0.5f) * size * 0.26f}, r}); } }
  float R = 0, top = 0; for (auto& b : c.b) { R = max(R, hypotf(b.c.x - x, b.c.z - z) + b.r); top = max(top, b.c.y + b.r); } c.R = R * 1.12f; c.H = top - BASE + 60; clouds.push_back(c);
}
static float sdf(const Cloud& c, V p) {
  float d = 1e9; for (auto& b : c.b) { float e = len(p - b.c) - b.r, k = b.r * 0.22f, h = clamp01(0.5f + 0.5f * (d - e) / k); d = mixf(d, e, h) - k * h * (1 - h); }
  return d;
}
// > 0 inside
static float density(const Cloud& c, V p, int detail) {
  float d = sdf(c, p); if (d > 60) return -d;
  float s = c.R; V q = p * (1.f / 150.f); float bump = (0.62f - worley(q)) * 62; 
  if (detail > 0) bump += (0.6f - worley(p * (1.f / 62.f))) * 27;
  if (detail > 1) bump += (0.55f - worley(p * (1.f / 25.f))) * 12 + perlin(p * (1.f / 11.f)) * 4;
  float inside = -d + bump * mixf(0.75f, 1.25f, clamp01(s / 900));
  float floorCut = (p.y - BASE) * 0.8f + perlin({p.x / 90, 0, p.z / 90}) * 16; return min(inside, floorCut);
}
int main(int argc, char** argv) {
  int W = atoi(argv[1]), H = atoi(argv[2]); const float TOP = 42; V sun = norm({0.72f, 0.80f, 0.22f});
  // the four quarters of the sky get about the same amount of cloud, and the sea horizon gets long rows
  for (int ring = 0; ring < 7; ring++) { float d0[] = {1950, 3000, 4500, 6200, 8600, 12000, 17500}; int n[] = {3, 8, 15, 25, 36, 48, 62}; // few overhead, rows of them towards the horizon 
    for (int i = 0; i < n[ring]; i++) { float a = (i + rnd() * 0.75f) / n[ring] * 6.283f, d = d0[ring] * (0.88f + 0.35f * rnd()); if (rnd() < 0.10f) continue;
      float size = mixf(190, 660, powf(rnd(), 1.7f)) * (0.62f + min(ring, 3) * 0.14f + ring * 0.12f); makeCloud(sinf(a) * d, -cosf(a) * d, size, 0.75f + 0.75f * rnd()); } }
  vector<uint8_t> out(W * H * 4); atomic<int> row{0};
  auto work = [&] { int y; while ((y = row++) < H) for (int x = 0; x < W; x++) {
    float el = (1 - (y + 0.5f) / H) * TOP * 0.0174533f, az = (x + 0.5f) / W * 6.2831853f; V dir = {sinf(az) * cosf(el), sinf(el), -cosf(az) * cosf(el)};
    struct Hit { float t0, t1; const Cloud* c; }; vector<Hit> hits;
    for (auto& c : clouds) { // vertical cylinder
      float A = dir.x * dir.x + dir.z * dir.z, B = -(dir.x * c.c.x + dir.z * c.c.z), C = c.c.x * c.c.x + c.c.z * c.c.z - c.R * c.R, D = B * B - A * C; if (D <= 0) continue; D = sqrtf(D);
      float t0 = max((-B - D) / A, (BASE - 30) / max(dir.y, 1e-4f)), t1 = min((-B + D) / A, (BASE + c.H) / max(dir.y, 1e-4f)); if (t1 > t0 && t0 > 0) hits.push_back({t0, t1, &c}); }
    sort(hits.begin(), hits.end(), [](const Hit& a, const Hit& b) { return a.t0 < b.t0; });
    float T = 1, r = 0, g = 0, b = 0;
    for (auto& h : hits) { if (T < 0.01f) break; float t = h.t0; float px = t * 6.283f / W; int detail = px > 14 ? 0 : px > 6 ? 1 : 2; const Cloud& c = *h.c;
      while (t < h.t1 && T > 0.01f) { V p = dir * t; float d = density(c, p, detail); if (d <= 0) { t += max(5.f, min(-d * 0.55f, 120.f)); continue; }
        float step = max(7.f, px * 1.2f), dens = sstep(0, 26, d) * 0.040f; float a = 1 - expf(-dens * step);
        float od = 0, ls = 13; V q = p; for (int i = 0; i < 7; i++) { q = q + sun * ls; float e = density(c, q, i < 2 ? min(detail, 1) : 0); if (e > 0) od += sstep(0, 26, e) * ls; ls *= 1.62f; }
        // several scattering orders, each deeper and weaker: bright edges, soft grey bodies
        float light = 0.60f * expf(-od * 0.022f) + 0.36f * expf(-od * 0.0065f) + 0.19f * expf(-od * 0.0016f);
        float hgt = clamp01((p.y - BASE) / (c.H * 0.75f)), crease = clamp01(0.55f + d / 70), amb = mixf(0.50f, 1.0f, sqrtf(hgt)) * mixf(1.06f, 0.82f, crease);
        float R = light * 1.02f + amb * 0.335f, G = light * 0.99f + amb * 0.40f, Bl = light * 0.945f + amb * 0.505f;
        float haze = 1 - expf(-t / 24000.f); R = mixf(R, 0.66f, haze); G = mixf(G, 0.80f, haze); Bl = mixf(Bl, 0.93f, haze);
        r += T * a * R; g += T * a * G; b += T * a * Bl; T *= 1 - a; t += step; } }
    float A = 1 - T; if (A > 0.002f) { r /= A; g /= A; b /= A; } else { r = 0.8f; g = 0.86f; b = 0.93f; A = 0; }
    float top = sstep(TOP, TOP - 7, el / 0.0174533f); A *= top; auto enc = [](float v) { v = clamp01(v / 1.12f); return (uint8_t)(powf(v, 1 / 2.2f) * 255 + 0.5f); };
    uint8_t* o = &out[(y * W + x) * 4]; o[0] = enc(r); o[1] = enc(g); o[2] = enc(b); o[3] = (uint8_t)(clamp01(A) * 255 + 0.5f); } };
  vector<thread> ts; for (int i = 0; i < 4; i++) ts.emplace_back(work); for (auto& t : ts) t.join();
  FILE* f = fopen(argv[3], "wb"); fwrite(out.data(), 1, out.size(), f); fclose(f); printf("%zu clouds\n", clouds.size());
}

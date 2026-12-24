import * as THREE from 'three';

const f = new THREE.Vector3();

/** What the camera can see, from above: two side planes with some room for shadows. Things outside are not even sent to the GPU. */
export class View {
  constructor() { this.x = this.z = this.angle = 0; this.a = [0, 0, 0, 0]; }
  set(camera, extra = 0.16) { camera.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1, dx = f.x / l, dz = f.z / l, h = Math.min(Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + extra + Math.abs(f.y) * 0.4, 1.55), s = Math.sin(h), c = Math.cos(h); this.x = camera.position.x; this.z = camera.position.z; this.angle = Math.atan2(dx, dz); this.a = [s * dx - c * dz, s * dz + c * dx, s * dx + c * dz, s * dz - c * dx]; return this; }
  sees(x, z, room) { const X = x - this.x, Z = z - this.z, a = this.a; return a[0] * X + a[1] * Z > -room && a[2] * X + a[3] * Z > -room; }
}

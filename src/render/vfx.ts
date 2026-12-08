import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class VfxManager {
  public readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private trailPoints: THREE.Vector3[] = [];
  private trailLine: THREE.Line;
  private trailMat: THREE.LineBasicMaterial;

  constructor() {
    const geo = new THREE.BufferGeometry();
    this.trailMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
    });
    this.trailLine = new THREE.Line(geo, this.trailMat);
    this.trailLine.frustumCulled = false;
    this.group.add(this.trailLine);
  }

  public clearTrail(): void {
    this.trailPoints = [];
    this.trailLine.geometry.dispose();
    this.trailLine.geometry = new THREE.BufferGeometry();
  }

  public setTrailColor(hexColor: number): void {
    this.trailMat.color.setHex(hexColor);
  }

  public addTrailPoint(pos: THREE.Vector3): void {
    if (
      this.trailPoints.length === 0 ||
      this.trailPoints[this.trailPoints.length - 1].distanceToSquared(pos) > 0.25
    ) {
      this.trailPoints.push(pos.clone());
      if (this.trailPoints.length > 140) {
        this.trailPoints.shift();
      }
      this.trailLine.geometry.dispose();
      this.trailLine.geometry = new THREE.BufferGeometry().setFromPoints(this.trailPoints);
    }
  }

  public spawnPangyaBurst(pos: THREE.Vector3, isTomahawk = false): void {
    const colors = isTomahawk
      ? [0xff4060, 0xffaa00, 0x33ddff, 0xffffff]
      : [0xffe042, 0x48e5ff, 0xffffff];
    this.spawnParticles(pos, 26, colors, 6.5, 0.8, 0.16);
  }

  public spawnSandSplash(pos: THREE.Vector3): void {
    this.spawnParticles(pos, 16, [0xf3dc9b, 0xe2c478], 4.2, 0.65, 0.13);
  }

  public spawnWaterSplash(pos: THREE.Vector3): void {
    this.spawnParticles(pos, 24, [0xffffff, 0x7ae8ff, 0x23c8ea], 6.0, 0.9, 0.18);
  }

  public spawnLeafBurst(pos: THREE.Vector3): void {
    this.spawnParticles(pos, 14, [0x2ea836, 0x55cc44], 4.0, 0.75, 0.15);
  }

  private spawnParticles(
    origin: THREE.Vector3,
    count: number,
    palette: number[],
    speed: number,
    maxLife: number,
    size: number
  ): void {
    const geo = new THREE.SphereGeometry(size, 6, 6);
    for (let i = 0; i < count; i++) {
      const color = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);

      const angle = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 0.9;
      const spd = speed * (0.4 + Math.random() * 0.8);
      const vel = new THREE.Vector3(Math.cos(angle) * spd, up * spd, Math.sin(angle) * spd);

      this.group.add(mesh);
      this.particles.push({ mesh, vel, life: 0, maxLife });
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 11.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const ratio = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(ratio);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }
  }
}

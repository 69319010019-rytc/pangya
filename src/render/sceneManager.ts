import * as THREE from 'three';
import { CameraMode, SurfaceType } from '../types/game';
import { GREEN_SPEC, HOLE_INFO } from '../course/holeData';
import { getGreenSlopeAt, getHeightAt, getSurfaceAt } from '../course/terrain';
import { BALL_RADIUS } from '../physics/ballPhysics';
import { TrajectoryPreviewResult } from '../game/trajectoryPreview';

interface SlopeGridDot {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  gx: number;
  gz: number;
  phase: number;
}

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly ballMesh: THREE.Mesh;

  private ballShadowMesh: THREE.Mesh;
  private aimLine: THREE.Line;
  private landingRing: THREE.Mesh;
  private windShiftLine: THREE.Line;
  private rollLine: THREE.Line;
  private windLandingGroup = new THREE.Group();
  private windOuterRing!: THREE.Mesh;
  private windInnerDisc!: THREE.Mesh;
  private windBeacon!: THREE.Mesh;
  private finalStopDot!: THREE.Mesh;
  private latestLandingTarget = new THREE.Vector3(0, 3, -180);
  private greenGridGroup = new THREE.Group();
  private slopeDots: SlopeGridDot[] = [];

  private camTargetPos = new THREE.Vector3();
  private camTargetLook = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3(0, 3, -40);

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x288ce8);
    this.scene.fog = new THREE.FogExp2(0x70c4f8, 0.0012);

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.1,
      1400
    );

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.setupLights();

    // Dimpled golf ball mesh
    const dimpleBump = this.createBallDimpleTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 1.45, 24, 20),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.05,
        bumpMap: dimpleBump,
        bumpScale: 0.015,
      })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    // Dark drop shadow under ball for height perception
    this.ballShadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
    );
    this.ballShadowMesh.rotation.x = -Math.PI / 2;
    this.scene.add(this.ballShadowMesh);

    // Trajectory preview line
    const aimMat = new THREE.LineDashedMaterial({
      color: 0xffe659,
      dashSize: 1.6,
      gapSize: 0.9,
      transparent: true,
      opacity: 0.92,
    });
    this.aimLine = new THREE.Line(new THREE.BufferGeometry(), aimMat);
    this.aimLine.frustumCulled = false;
    this.scene.add(this.aimLine);

    // Subtle yellow aim-reference ring (windless)
    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffe659,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.landingRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.landingRing);

    // Wind drift connector line
    this.windShiftLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: 0.85 })
    );
    this.windShiftLine.frustumCulled = false;
    this.scene.add(this.windShiftLine);

    // Roll trajectory line after landing
    this.rollLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
    );
    this.rollLine.frustumCulled = false;
    this.scene.add(this.rollLine);

    // Predicted Landing Bullseye + Beacon Pillar (color-coded by surface)
    this.windOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.95, 32),
      new THREE.MeshBasicMaterial({
        color: 0x2eff8a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.windOuterRing.rotation.x = -Math.PI / 2;
    this.windLandingGroup.add(this.windOuterRing);

    this.windInnerDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 24),
      new THREE.MeshBasicMaterial({
        color: 0x2eff8a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.windInnerDisc.rotation.x = -Math.PI / 2;
    this.windLandingGroup.add(this.windInnerDisc);

    this.windBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.28, 13, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x2eff8a,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.windBeacon.position.y = 6.5;
    this.windLandingGroup.add(this.windBeacon);
    this.scene.add(this.windLandingGroup);

    // Final stop point ring after roll
    this.finalStopDot = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.75, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.finalStopDot.rotation.x = -Math.PI / 2;
    this.scene.add(this.finalStopDot);

    this.buildGreenSlopeGrid();
    this.scene.add(this.greenGridGroup);

    window.addEventListener('resize', this.onResize);
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xbef2ff, 0x3b7a3d, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 1.85);
    sun.position.set(110, 150, -60);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 520;
    sun.shadow.camera.left = -190;
    sun.shadow.camera.right = 190;
    sun.shadow.camera.top = 240;
    sun.shadow.camera.bottom = -240;
    sun.target.position.set(22, 0, -180);
    this.scene.add(sun);
    this.scene.add(sun.target);
  }

  private buildGreenSlopeGrid(): void {
    // Pangya-style green grid lines + animated slope dots across the green
    const step = 2.6;
    const minX = GREEN_SPEC.x - GREEN_SPEC.rx;
    const maxX = GREEN_SPEC.x + GREEN_SPEC.rx;
    const minZ = GREEN_SPEC.z - GREEN_SPEC.rz;
    const maxZ = GREEN_SPEC.z + GREEN_SPEC.rz;

    const lineMat = new THREE.LineBasicMaterial({
      color: 0x8dffaa,
      transparent: true,
      opacity: 0.45,
    });

    // Grid lines X
    for (let x = minX; x <= maxX; x += step) {
      const pts: THREE.Vector3[] = [];
      for (let z = minZ; z <= maxZ; z += 1.2) {
        if (getSurfaceAt(x, z) === 'green') {
          pts.push(new THREE.Vector3(x, getHeightAt(x, z) + 0.04, z));
        } else if (pts.length > 1) {
          this.greenGridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
          pts.length = 0;
        } else {
          pts.length = 0;
        }
      }
      if (pts.length > 1) {
        this.greenGridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      }
    }

    // Grid lines Z
    for (let z = minZ; z <= maxZ; z += step) {
      const pts: THREE.Vector3[] = [];
      for (let x = minX; x <= maxX; x += 1.2) {
        if (getSurfaceAt(x, z) === 'green') {
          pts.push(new THREE.Vector3(x, getHeightAt(x, z) + 0.04, z));
        } else if (pts.length > 1) {
          this.greenGridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
          pts.length = 0;
        } else {
          pts.length = 0;
        }
      }
      if (pts.length > 1) {
        this.greenGridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      }
    }

    // Animated slope flow dots
    const dotGeo = new THREE.SphereGeometry(0.11, 8, 6);
    for (let x = minX + 1; x <= maxX - 1; x += step) {
      for (let z = minZ + 1; z <= maxZ - 1; z += step) {
        if (getSurfaceAt(x, z) !== 'green') continue;
        const { gx, gz } = getGreenSlopeAt(x, z);
        const slopeMag = Math.hypot(gx, gz);
        const color = slopeMag > 0.055 ? 0xff9f3b : slopeMag > 0.03 ? 0xffe84a : 0x80ff9f;
        const dotMesh = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color }));
        dotMesh.position.set(x, getHeightAt(x, z) + 0.08, z);
        this.greenGridGroup.add(dotMesh);
        this.slopeDots.push({
          mesh: dotMesh,
          baseX: x,
          baseZ: z,
          gx,
          gz,
          phase: Math.random(),
        });
      }
    }
    this.greenGridGroup.visible = false;
  }

  private createBallDimpleTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 64);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 16; col++) {
        const cx = (col + (row % 2 === 0 ? 0.5 : 0)) * 8;
        const cy = (row + 0.5) * 8;
        const grad = ctx.createRadialGradient(cx, cy, 0.4, cx, cy, 2.8);
        grad.addColorStop(0, '#a0a8b4');
        grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private getSurfaceAccentHex(surface: SurfaceType): number {
    switch (surface) {
      case 'fairway':
      case 'tee':
      case 'green':
        return 0x2eff8a;
      case 'bunker':
      case 'rough':
        return 0xffbe3b;
      case 'water':
      case 'ob':
        return 0xff3b5c;
    }
  }

  public setAimPreview(preview: TrajectoryPreviewResult | null, visible: boolean): void {
    this.aimLine.visible = visible;
    this.landingRing.visible = visible;
    this.windLandingGroup.visible = visible;
    this.windShiftLine.visible = visible;
    this.rollLine.visible = visible;
    this.finalStopDot.visible = visible;
    if (!visible || !preview || preview.points.length < 2) return;

    this.aimLine.geometry.dispose();
    this.aimLine.geometry = new THREE.BufferGeometry().setFromPoints(preview.points);
    this.aimLine.computeLineDistances();

    const aimY = Math.max(HOLE_INFO.waterLevel + 0.06, getHeightAt(preview.landingPoint.x, preview.landingPoint.z) + 0.08);
    this.landingRing.position.set(preview.landingPoint.x, aimY, preview.landingPoint.z);

    const windY = Math.max(HOLE_INFO.waterLevel + 0.08, getHeightAt(preview.windCarryPoint.x, preview.windCarryPoint.z) + 0.1);
    this.windLandingGroup.position.set(preview.windCarryPoint.x, windY, preview.windCarryPoint.z);
    this.latestLandingTarget.set(preview.windCarryPoint.x, windY, preview.windCarryPoint.z);

    const accent = this.getSurfaceAccentHex(preview.landingSurface);
    (this.windOuterRing.material as THREE.MeshBasicMaterial).color.setHex(accent);
    (this.windInnerDisc.material as THREE.MeshBasicMaterial).color.setHex(accent);
    (this.windBeacon.material as THREE.MeshBasicMaterial).color.setHex(accent);

    // Wind drift connector
    this.windShiftLine.geometry.dispose();
    this.windShiftLine.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(preview.landingPoint.x, aimY + 0.15, preview.landingPoint.z),
      new THREE.Vector3(preview.windCarryPoint.x, windY + 0.15, preview.windCarryPoint.z),
    ]);

    // Roll trajectory + final stop ring
    if (preview.rollPoints.length >= 2) {
      const liftedRoll = preview.rollPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.12, p.z));
      this.rollLine.geometry.dispose();
      this.rollLine.geometry = new THREE.BufferGeometry().setFromPoints(liftedRoll);
      this.rollLine.visible = true;
    } else {
      this.rollLine.visible = false;
    }

    const stopY = Math.max(HOLE_INFO.waterLevel + 0.08, getHeightAt(preview.finalStopPoint.x, preview.finalStopPoint.z) + 0.1);
    this.finalStopDot.position.set(preview.finalStopPoint.x, stopY, preview.finalStopPoint.z);
  }

  public updateBallVisual(pos: THREE.Vector3, time: number): void {
    this.ballMesh.position.copy(pos);
    const groundY = Math.max(HOLE_INFO.waterLevel, getHeightAt(pos.x, pos.z));
    this.ballShadowMesh.position.set(pos.x, groundY + 0.03, pos.z);
    const heightAbove = Math.max(0, pos.y - groundY);
    const shadowScale = Math.max(0.35, 1 - heightAbove * 0.03);
    this.ballShadowMesh.scale.setScalar(shadowScale);

    // Pulse landing bullseye
    const pulse = 1 + Math.sin(time * 5.2) * 0.16;
    this.landingRing.scale.setScalar(pulse);
    this.windOuterRing.scale.setScalar(1 + Math.sin(time * 4.5 + 1.0) * 0.18);
  }

  public updateGreenGrid(visible: boolean, dt: number): void {
    this.greenGridGroup.visible = visible;
    if (!visible) return;

    for (const d of this.slopeDots) {
      d.phase = (d.phase + dt * 0.85) % 1;
      // Dots slide downhill (-gx, -gz) along the grid cell
      const travel = (d.phase - 0.5) * 1.9;
      const sx = d.baseX - d.gx * travel * 14;
      const sz = d.baseZ - d.gz * travel * 14;
      d.mesh.position.set(sx, getHeightAt(sx, sz) + 0.09, sz);
    }
  }

  public updateCamera(
    mode: CameraMode,
    isFlight: boolean,
    ballPos: THREE.Vector3,
    aimAngleRad: number,
    isPutting: boolean,
    dt: number,
    snap = false
  ): void {
    const dirX = Math.sin(aimAngleRad);
    const dirZ = -Math.cos(aimAngleRad);

    if (isFlight) {
      // Dynamic Pangya follow camera behind & slightly above ball
      const backDist = 11.5;
      this.camTargetPos.set(
        ballPos.x - dirX * backDist,
        Math.max(getHeightAt(ballPos.x, ballPos.z) + 3.2, ballPos.y + 3.8),
        ballPos.z - dirZ * backDist
      );
      this.camTargetLook.set(ballPos.x + dirX * 8, ballPos.y + 0.3, ballPos.z + dirZ * 8);
    } else if (mode === 'overhead') {
      // Top-down tactical view of Hole 1
      this.camTargetPos.set(22, 235, -155);
      this.camTargetLook.set(22, 2, -172);
    } else if (mode === 'green') {
      // Zoom near the green & pin
      const pinX = HOLE_INFO.pinPos.x;
      const pinZ = HOLE_INFO.pinPos.z;
      const pinY = getHeightAt(pinX, pinZ);
      this.camTargetPos.set(pinX - 10, pinY + 14, pinZ + 22);
      this.camTargetLook.set(pinX, pinY + 0.4, pinZ);
    } else if (mode === 'target') {
      // Landing zone inspection camera
      const tx = this.latestLandingTarget.x;
      const ty = this.latestLandingTarget.y;
      const tz = this.latestLandingTarget.z;
      this.camTargetPos.set(tx - dirX * 18, ty + 15, tz - dirZ * 18);
      this.camTargetLook.set(tx + dirX * 4, ty + 0.4, tz + dirZ * 4);
    } else {
      // Shot camera: classic Pangya 3/4 behind-left framing so character, tee emblem, and fairway shine
      const rightX = -dirZ;
      const rightZ = dirX;
      if (isPutting) {
        this.camTargetPos.set(
          ballPos.x - dirX * 4.8 - rightX * 0.4,
          ballPos.y + 2.1,
          ballPos.z - dirZ * 4.8 - rightZ * 0.4
        );
        this.camTargetLook.set(
          ballPos.x + dirX * 7.5,
          ballPos.y + 0.1,
          ballPos.z + dirZ * 7.5
        );
      } else {
        this.camTargetPos.set(
          ballPos.x - dirX * 4.4 - rightX * 2.1,
          ballPos.y + 1.55,
          ballPos.z - dirZ * 4.4 - rightZ * 2.1
        );
        this.camTargetLook.set(
          ballPos.x + dirX * 26 + rightX * 1.6,
          ballPos.y + 1.6,
          ballPos.z + dirZ * 26 + rightZ * 1.6
        );
      }
    }

    const lerpRate = snap ? 1 : 1 - Math.exp(-6.5 * dt);
    this.camera.position.lerp(this.camTargetPos, lerpRate);
    this.currentLookAt.lerp(this.camTargetLook, lerpRate);
    this.camera.lookAt(this.currentLookAt);
  }

  public getWorldScreenPos(worldPt: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const projected = worldPt.clone().project(this.camera);
    const visible = projected.z > -1 && projected.z < 1;
    return {
      x: (projected.x * 0.5 + 0.5) * window.innerWidth,
      y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
      visible,
    };
  }

  public getPinBeamScreenPos(pinX: number, pinY: number, pinZ: number): { x: number; y: number; visible: boolean } {
    return this.getWorldScreenPos(new THREE.Vector3(pinX, pinY + 38, pinZ));
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };
}

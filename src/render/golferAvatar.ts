import * as THREE from 'three';

export class GolferAvatar {
  public readonly group = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private armsPivot = new THREE.Group();
  private clubGroup = new THREE.Group();
  private driverHeadGroup = new THREE.Group();
  private putterHeadGroup = new THREE.Group();

  private swingTime = 0;
  private isSwinging = false;
  private isPutting = false;

  constructor() {
    this.buildCharacter();
  }

  private buildCharacter(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfad2b4, roughness: 0.58 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafd, roughness: 0.55 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xd9e4f2, roughness: 0.6 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0xa91f28, roughness: 0.65 });
    const shortsTrimMat = new THREE.MeshStandardMaterial({ color: 0x7d141b, roughness: 0.7 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x422918, roughness: 0.7 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c842, metalness: 0.7, roughness: 0.25 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x4b2d1b, roughness: 0.72 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xb68745, roughness: 0.74, side: THREE.DoubleSide });
    const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x5c361a, roughness: 0.78 });
    const sandalMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.45 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x2e4268, roughness: 0.68 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });

    // Legs (shorts + knees + calves + detailed 2-strap sandals)
    for (const side of [-0.125, 0.125]) {
      // Upper short leg
      const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.086, 0.28, 14), shortsMat);
      shortLeg.position.set(side, 0.64, 0);
      shortLeg.castShadow = true;
      this.bodyGroup.add(shortLeg);

      // Shorts hem cuff
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 8, 16), shortsTrimMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side, 0.51, 0);
      this.bodyGroup.add(cuff);

      // Thigh & knee
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), skinMat);
      knee.position.set(side, 0.46, 0.01);
      this.bodyGroup.add(knee);

      // Tapered calf
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.39, 12), skinMat);
      calf.position.set(side, 0.26, 0);
      calf.castShadow = true;
      this.bodyGroup.add(calf);

      // Foot & contoured sandal
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.04, 0.27), soleMat);
      sole.position.set(side, 0.02, 0.055);
      sole.castShadow = true;
      this.bodyGroup.add(sole);

      const footArch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.2), skinMat);
      footArch.position.set(side, 0.052, 0.06);
      this.bodyGroup.add(footArch);

      // Two white straps
      for (const sz of [0.01, 0.105]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.052, 0.055), sandalMat);
        strap.position.set(side, 0.064, sz);
        strap.castShadow = true;
        this.bodyGroup.add(strap);
      }

      // Sculpted toes
      for (let t = -1; t <= 1; t++) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), skinMat);
        toe.position.set(side + t * 0.03, 0.048, 0.168);
        this.bodyGroup.add(toe);
      }
    }

    // Pelvis + Belt + Buckle
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.168, 0.15, 14), shortsMat);
    pelvis.position.set(0, 0.77, 0);
    pelvis.castShadow = true;
    this.bodyGroup.add(pelvis);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.045, 16), beltMat);
    belt.position.set(0, 0.83, 0);
    this.bodyGroup.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.05, 0.03), goldMat);
    buckle.position.set(0, 0.83, 0.165);
    this.bodyGroup.add(buckle);

    // Torso (sculpted T-shirt + collar + shirt hem)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.152, 0.48, 16), shirtMat);
    torso.position.set(0, 1.05, 0);
    torso.scale.set(1.08, 1, 0.82);
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    const shirtHem = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.168, 0.05, 16), shirtMat);
    shirtHem.position.set(0, 0.85, 0);
    shirtHem.scale.set(1.08, 1, 0.82);
    this.bodyGroup.add(shirtHem);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 8, 18), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.28, 0.01);
    this.bodyGroup.add(collar);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.14, 12), skinMat);
    neck.position.set(0, 1.32, 0.01);
    this.bodyGroup.add(neck);

    // Head + Ears + Nose + Expressive Anime Eyes
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.49, 0.02);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 22, 18), skinMat);
    head.scale.set(0.96, 1.04, 0.96);
    head.castShadow = true;
    headGroup.add(head);

    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
      ear.scale.set(0.55, 1, 0.75);
      ear.position.set(side * 0.205, -0.02, -0.01);
      headGroup.add(ear);
    }

    // Small anime nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 6), skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, -0.025, 0.212);
    headGroup.add(nose);

    // Expressive layered eyes + eyebrows
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x2266aa });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x101824 });
    for (const side of [-1, 1]) {
      const ex = side * 0.078;
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), scleraMat);
      sclera.scale.set(1.1, 1.25, 0.45);
      sclera.position.set(ex, 0.005, 0.19);
      headGroup.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), irisMat);
      iris.scale.set(1, 1.2, 0.5);
      iris.position.set(ex, 0.002, 0.198);
      headGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), pupilMat);
      pupil.scale.set(1, 1.15, 0.5);
      pupil.position.set(ex, 0.002, 0.205);
      headGroup.add(pupil);

      const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), scleraMat);
      catchlight.position.set(ex - 0.008, 0.014, 0.209);
      headGroup.add(catchlight);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.012, 0.015), hairMat);
      brow.position.set(ex, 0.062, 0.192);
      brow.rotation.z = side * -0.12;
      headGroup.add(brow);
    }

    // Smile mouth
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.006, 6, 10, Math.PI * 0.75),
      new THREE.MeshBasicMaterial({ color: 0x8f4338 })
    );
    smile.position.set(0, -0.075, 0.196);
    smile.rotation.z = Math.PI * 1.12;
    headGroup.add(smile);

    // Multi-layered spiky anime hair (cap + front bangs + side locks + back spikes)
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.228, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairCap.position.set(0, 0.025, -0.015);
    hairCap.rotation.x = -0.38;
    headGroup.add(hairCap);

    // Front bangs & sideburns
    for (let i = -2; i <= 2; i++) {
      const bang = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 5), hairMat);
      bang.position.set(i * 0.052, 0.11, 0.165 - Math.abs(i) * 0.02);
      bang.rotation.x = Math.PI * 0.85;
      bang.rotation.z = i * 0.18;
      headGroup.add(bang);
    }
    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.15, 5), hairMat);
      sideLock.position.set(side * 0.185, -0.01, 0.07);
      sideLock.rotation.x = Math.PI * 0.92;
      sideLock.rotation.z = side * -0.22;
      headGroup.add(sideLock);
    }

    // Sculpted Cowboy / Safari Hat with curved brim & buckle
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.145, -0.01);
    hatGroup.rotation.x = -0.15;

    const brimGeo = new THREE.RingGeometry(0.2, 0.44, 28, 2);
    brimGeo.rotateX(-Math.PI / 2);
    const bPos = brimGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const bx = bPos.getX(i);
      const bz = bPos.getZ(i);
      const r = Math.hypot(bx, bz);
      // Curl left & right sides upward like a classic safari/cowboy hat
      const sideCurl = Math.max(0, (r - 0.2) / 0.24) * (bx * bx * 0.65 - bz * 0.08);
      bPos.setY(i, sideCurl);
    }
    brimGeo.computeVertexNormals();
    const brimMesh = new THREE.Mesh(brimGeo, hatMat);
    brimMesh.scale.set(0.95, 1, 1.12);
    brimMesh.castShadow = true;
    hatGroup.add(brimMesh);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.225, 0.22, 18), hatMat);
    crown.position.y = 0.105;
    crown.castShadow = true;
    hatGroup.add(crown);

    const crownTop = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), hatMat);
    crownTop.position.y = 0.17;
    crownTop.scale.set(1, 0.35, 1);
    hatGroup.add(crownTop);

    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.226, 0.23, 0.042, 18), hatBandMat);
    hatBand.position.y = 0.025;
    hatGroup.add(hatBand);

    const hatBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.046, 0.05), goldMat);
    hatBuckle.position.set(-0.228, 0.025, 0.02);
    hatGroup.add(hatBuckle);

    headGroup.add(hatGroup);
    this.bodyGroup.add(headGroup);

    // Arms + Golf Glove + Detailed Club Pivot at Shoulders
    this.armsPivot.position.set(0, 1.22, 0.06);
    this.bodyGroup.rotation.x = 0.16;

    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.18, 12), shirtMat);
      sleeve.position.set(side * 0.175, -0.04, 0.04);
      sleeve.rotation.set(-0.32, 0, side * 0.28);
      sleeve.castShadow = true;
      this.armsPivot.add(sleeve);

      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.22, 10), skinMat);
      upperArm.position.set(side * 0.175, -0.17, 0.09);
      upperArm.rotation.set(-0.48, 0, side * 0.12);
      upperArm.castShadow = true;
      this.armsPivot.add(upperArm);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.24, 10), skinMat);
      forearm.position.set(side * 0.105, -0.32, 0.19);
      forearm.rotation.set(-0.62, 0, -side * 0.42);
      forearm.castShadow = true;
      this.armsPivot.add(forearm);

      // Left hand wears a white golf glove
      const hand = new THREE.Mesh(
        new THREE.SphereGeometry(0.046, 10, 8),
        side === -1 ? gloveMat : skinMat
      );
      hand.position.set(side * 0.025, -0.41, 0.27);
      this.armsPivot.add(hand);
    }

    // Detailed Golf Club (grip, tapered graphite shaft, hosel, Driver wood & Putter head)
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85 })
    );
    grip.position.set(0, -0.39, 0.26);
    grip.rotation.x = -0.52;
    this.clubGroup.add(grip);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.01, 0.94, 10),
      new THREE.MeshStandardMaterial({ color: 0x2c3b4f, metalness: 0.8, roughness: 0.22 })
    );
    shaft.position.set(0, -0.66, 0.41);
    shaft.rotation.x = -0.52;
    shaft.castShadow = true;
    this.clubGroup.add(shaft);

    const hosel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.018, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0xdde5ef, metalness: 0.9, roughness: 0.18 })
    );
    hosel.position.set(0, -1.03, 0.62);
    hosel.rotation.x = -0.52;
    this.clubGroup.add(hosel);

    // Sleek metallic Driver Wood Head
    const driverCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x24344d, metalness: 0.82, roughness: 0.18 })
    );
    driverCrown.scale.set(1.15, 0.48, 0.88);
    driverCrown.position.set(0.04, -1.06, 0.64);
    driverCrown.castShadow = true;
    this.driverHeadGroup.add(driverCrown);

    const driverFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.065, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xe6eef7, metalness: 0.9, roughness: 0.15 })
    );
    driverFace.position.set(0.04, -1.06, 0.71);
    this.driverHeadGroup.add(driverFace);
    this.clubGroup.add(this.driverHeadGroup);

    // Blade Putter Head
    const putterBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.045, 0.045),
      new THREE.MeshStandardMaterial({ color: 0xcfd9e6, metalness: 0.88, roughness: 0.2 })
    );
    putterBlade.position.set(0.03, -1.06, 0.63);
    putterBlade.castShadow = true;
    this.putterHeadGroup.add(putterBlade);
    this.putterHeadGroup.visible = false;
    this.clubGroup.add(this.putterHeadGroup);

    this.armsPivot.add(this.clubGroup);
    this.bodyGroup.add(this.armsPivot);
    this.group.add(this.bodyGroup);
  }

  public setPoseAtBall(ballPos: THREE.Vector3, aimAngleRad: number, isPutting: boolean): void {
    this.isPutting = isPutting;
    this.driverHeadGroup.visible = !isPutting;
    this.putterHeadGroup.visible = isPutting;

    const forwardX = Math.sin(aimAngleRad);
    const forwardZ = -Math.cos(aimAngleRad);
    const sideOffset = -0.74;
    const rx = -forwardZ * sideOffset;
    const rz = forwardX * sideOffset;

    this.group.position.set(ballPos.x + rx, ballPos.y - 0.04, ballPos.z + rz);
    this.group.rotation.y = -aimAngleRad + Math.PI / 2;
  }

  public startSwing(isPutting: boolean): void {
    this.isPutting = isPutting;
    this.isSwinging = true;
    this.swingTime = 0;
  }

  public resetPose(): void {
    this.isSwinging = false;
    this.swingTime = 0;
    this.armsPivot.rotation.set(0, 0, 0);
    this.bodyGroup.rotation.y = 0;
  }

  public update(dt: number, idleTime: number, chargeRatio = 0): void {
    if (!this.isSwinging) {
      const breath = Math.sin(idleTime * 2.4) * 0.02;
      const windup = chargeRatio * (this.isPutting ? 0.35 : 1.15);
      this.armsPivot.rotation.z = -windup;
      this.armsPivot.rotation.x = breath;
      this.bodyGroup.rotation.y = -windup * 0.25;
      return;
    }

    this.swingTime += dt;
    const duration = this.isPutting ? 0.52 : 0.72;
    const t = Math.min(1, this.swingTime / duration);

    if (t < 0.25) {
      const p = t / 0.25;
      const maxBack = this.isPutting ? 0.45 : 1.5;
      this.armsPivot.rotation.z = -p * maxBack;
      this.bodyGroup.rotation.y = -p * 0.35;
    } else if (t < 0.48) {
      const p = (t - 0.25) / 0.23;
      const maxBack = this.isPutting ? 0.45 : 1.5;
      const follow = this.isPutting ? 0.4 : 1.35;
      this.armsPivot.rotation.z = -maxBack + p * (maxBack + follow);
      this.bodyGroup.rotation.y = -0.35 + p * 0.65;
    } else {
      const follow = this.isPutting ? 0.4 : 1.35;
      this.armsPivot.rotation.z = follow;
      this.bodyGroup.rotation.y = 0.3;
    }

    if (t >= 1) {
      this.isSwinging = false;
    }
  }
}

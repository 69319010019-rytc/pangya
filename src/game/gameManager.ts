import * as THREE from 'three';
import {
  CameraMode,
  GamePhase,
  HoleScoreResult,
  ImpactGrade,
  RockObstacle,
  SpecialShotType,
  SpinInput,
  SurfaceType,
  TreeObstacle,
  WindState,
} from '../types/game';
import { HOLE_INFO, METERS_PER_YARD, YARDS_PER_METER } from '../course/holeData';
import { getHeightAt, getSurfaceAt } from '../course/terrain';
import {
  BALL_RADIUS,
  BallFlightState,
  createInitialBallFlight,
  stepBallFlight,
} from '../physics/ballPhysics';
import { createPuttingState, stepPuttingPhysics } from '../physics/puttingPhysics';
import { CLUBS, getSurfacePowerMultiplier, selectAutoClubIndex } from './clubs';
import { computeTrajectoryPreview, TrajectoryPreviewResult } from './trajectoryPreview';
import { SceneManager } from '../render/sceneManager';
import { GolferAvatar } from '../render/golferAvatar';
import { VfxManager } from '../render/vfx';
import { SoundEngine } from '../audio/soundEngine';
import {
  GOOD_TOLERANCE,
  IMPACT_CENTER,
  PANGYA_TOLERANCE,
  PangyaHud,
} from '../ui/hud';

export class GameManager {
  private sceneMgr: SceneManager;
  private golfer: GolferAvatar;
  private vfx: VfxManager;
  private sound: SoundEngine;
  private hud: PangyaHud;
  private trees: TreeObstacle[];
  private rocks: RockObstacle[];

  private phase: GamePhase = 'AIMING';
  private cameraMode: CameraMode = 'shot';

  private ballPos = new THREE.Vector3();
  private previousSafePos = new THREE.Vector3();
  private shotStartPos = new THREE.Vector3();

  private aimAngleRad = 0;
  private clubIndex = 0;
  private spin: SpinInput = { x: 0, y: 0 };
  private wind: WindState = { speedMps: 3, angleRad: 0.8 };

  private stroke = 1;
  private pangyaCharge = 1.0; // Start with 1 special slot ready
  private activeSpecial: SpecialShotType = 'none';
  private pangyaCount = 0;
  private pangyaScore = 0;
  private maxDriveYards = 0;

  // Gauge state
  private gaugePos = IMPACT_CENTER;
  private gaugeDir = 1;
  private lockedGaugePos: number | null = null;
  private pendingImpactOffset = 0;
  private pendingImpactGrade: ImpactGrade = 'good';
  private swingTimer = 0;
  private penaltyTimer = 0;
  private holeOutTimer = 0;

  private flightState: BallFlightState | null = null;
  private latestPreview: TrajectoryPreviewResult | null = null;
  private keysHeld = new Set<string>();
  private elapsedTime = 0;

  constructor(
    sceneMgr: SceneManager,
    golfer: GolferAvatar,
    vfx: VfxManager,
    sound: SoundEngine,
    hudRoot: HTMLElement,
    trees: TreeObstacle[],
    rocks: RockObstacle[]
  ) {
    this.sceneMgr = sceneMgr;
    this.golfer = golfer;
    this.vfx = vfx;
    this.sound = sound;
    this.trees = trees;
    this.rocks = rocks;

    this.hud = new PangyaHud(hudRoot, {
      onClubChange: (delta) => this.changeClub(delta),
      onCameraChange: (mode) => this.setCameraMode(mode),
      onSpecialToggle: (type) => this.toggleSpecial(type),
      onSpinChange: (spin) => this.setSpin(spin),
      onPowerBarClick: () => this.handleActionTrigger(),
      onMuteToggle: () => {
        this.sound.muted = !this.sound.muted;
        return this.sound.muted;
      },
      onPlayAgain: () => this.resetHole(),
    });

    this.bindInput();
    this.resetHole();
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          this.handleActionTrigger();
        }
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        if (!e.repeat && this.phase === 'AIMING') {
          this.setCameraMode(this.cameraMode === 'overhead' ? 'shot' : 'overhead');
        }
        return;
      }
      if (e.code === 'KeyG' && !e.repeat && this.phase === 'AIMING') {
        this.setCameraMode(this.cameraMode === 'green' ? 'shot' : 'green');
        return;
      }
      if (e.code === 'KeyZ' && !e.repeat && this.phase === 'AIMING') {
        this.setCameraMode(this.cameraMode === 'target' ? 'shot' : 'target');
        return;
      }
      if (e.code === 'KeyQ' && !e.repeat && this.phase === 'AIMING') {
        this.toggleSpecial('power');
        return;
      }
      if (e.code === 'KeyE' && !e.repeat && this.phase === 'AIMING') {
        this.toggleSpecial('tomahawk');
        return;
      }
      if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat && this.phase === 'AIMING') {
        this.changeClub(-1);
        return;
      }
      if ((e.code === 'ArrowDown' || e.code === 'KeyS') && !e.repeat && this.phase === 'AIMING') {
        this.changeClub(1);
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        this.sound.muted = !this.sound.muted;
        return;
      }
      this.keysHeld.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysHeld.delete(e.code);
    });
  }

  public resetHole(): void {
    const teeY = getHeightAt(HOLE_INFO.teePos.x, HOLE_INFO.teePos.z);
    this.ballPos.set(HOLE_INFO.teePos.x, teeY + BALL_RADIUS, HOLE_INFO.teePos.z);
    this.previousSafePos.copy(this.ballPos);

    this.stroke = 1;
    this.pangyaCharge = 1.0;
    this.activeSpecial = 'none';
    this.pangyaCount = 0;
    this.pangyaScore = 0;
    this.maxDriveYards = 0;
    this.spin = { x: 0, y: 0 };
    this.flightState = null;

    this.randomizeWind();
    this.phase = 'AIMING';
    this.cameraMode = 'shot';
    this.gaugePos = IMPACT_CENTER;
    this.lockedGaugePos = null;

    this.vfx.clearTrail();
    this.golfer.resetPose();
    this.golfer.group.visible = true;

    this.prepareNextShot(true);
  }

  private randomizeWind(): void {
    this.wind = {
      speedMps: Math.floor(1 + Math.random() * 6), // 1m to 6m
      angleRad: Math.random() * Math.PI * 2,
    };
  }

  private prepareNextShot(snapCam = false): void {
    const surface = this.getCurrentSurface();
    const distMeters = this.getDistanceToPinMeters();
    const distYards = distMeters * YARDS_PER_METER;

    this.clubIndex = selectAutoClubIndex(distYards, surface);
    this.aimAngleRad = Math.atan2(
      HOLE_INFO.pinPos.x - this.ballPos.x,
      -(HOLE_INFO.pinPos.z - this.ballPos.z)
    );
    this.activeSpecial = 'none';
    this.gaugePos = IMPACT_CENTER;
    this.lockedGaugePos = null;

    this.golfer.resetPose();
    this.golfer.group.visible = true;
    this.golfer.setPoseAtBall(this.ballPos, this.aimAngleRad, CLUBS[this.clubIndex].isPutter ?? false);

    this.hud.updateSpin(this.spin);
    this.hud.updateCameraButtons(this.cameraMode);
    this.refreshPreviewAndHud();

    if (snapCam) {
      this.sceneMgr.updateCamera(
        this.cameraMode,
        false,
        this.ballPos,
        this.aimAngleRad,
        CLUBS[this.clubIndex].isPutter ?? false,
        1,
        true
      );
    }
  }

  private getCurrentSurface(): SurfaceType {
    return getSurfaceAt(this.ballPos.x, this.ballPos.z);
  }

  private getDistanceToPinMeters(): number {
    return Math.hypot(
      HOLE_INFO.pinPos.x - this.ballPos.x,
      HOLE_INFO.pinPos.z - this.ballPos.z
    );
  }

  private changeClub(delta: number): void {
    if (this.phase !== 'AIMING') return;
    this.sound.unlock();
    this.sound.playClick(520);
    this.clubIndex = (this.clubIndex + delta + CLUBS.length) % CLUBS.length;
    if (CLUBS[this.clubIndex].isPutter) {
      this.activeSpecial = 'none';
    }
    this.golfer.setPoseAtBall(this.ballPos, this.aimAngleRad, CLUBS[this.clubIndex].isPutter ?? false);
    this.refreshPreviewAndHud();
  }

  private setCameraMode(mode: CameraMode): void {
    if (this.phase !== 'AIMING') return;
    this.sound.unlock();
    this.sound.playClick(600);
    this.cameraMode = mode;
    this.hud.updateCameraButtons(mode);
  }

  private toggleSpecial(type: SpecialShotType): void {
    if (this.phase !== 'AIMING') return;
    const club = CLUBS[this.clubIndex];
    if (club.isPutter || this.pangyaCharge < 1) return;

    this.sound.unlock();
    this.sound.playClick(740);
    this.activeSpecial = this.activeSpecial === type ? 'none' : type;
    this.refreshPreviewAndHud();
  }

  private setSpin(spin: SpinInput): void {
    if (this.phase !== 'AIMING') return;
    this.spin = { ...spin };
    this.hud.updateSpin(this.spin);
    this.refreshPreviewAndHud();
  }

  private handleActionTrigger(): void {
    this.sound.unlock();

    if (this.phase === 'AIMING') {
      this.cameraMode = 'shot';
      this.hud.updateCameraButtons('shot');
      this.phase = 'CHARGING_POWER';
      this.gaugePos = IMPACT_CENTER;
      this.gaugeDir = 1;
      this.lockedGaugePos = null;
      this.sound.playClick(620);
      return;
    }

    if (this.phase === 'CHARGING_POWER') {
      const powerRatio = (this.gaugePos - IMPACT_CENTER) / (1 - IMPACT_CENTER);
      if (powerRatio < 0.04) {
        // Cancel shot if clicked immediately at 0%
        this.phase = 'AIMING';
        this.gaugePos = IMPACT_CENTER;
        return;
      }
      this.lockedGaugePos = this.gaugePos;
      this.phase = 'SETTING_IMPACT';
      this.gaugeDir = -1;
      this.sound.playClick(820);
      return;
    }

    if (this.phase === 'SETTING_IMPACT') {
      this.resolveImpact(this.gaugePos);
    }
  }

  private resolveImpact(impactGaugePos: number): void {
    const offset = impactGaugePos - IMPACT_CENTER;
    const absOffset = Math.abs(offset);

    let grade: ImpactGrade = 'miss';
    if (absOffset <= PANGYA_TOLERANCE) {
      grade = 'pangya';
    } else if (absOffset <= GOOD_TOLERANCE) {
      grade = 'good';
    }

    this.pendingImpactOffset = offset / GOOD_TOLERANCE;
    this.pendingImpactGrade = grade;

    // Special shot only activates cleanly on Pangya (or Power shot also works on Good!)
    if (this.activeSpecial === 'tomahawk' && grade !== 'pangya') {
      this.activeSpecial = 'none';
    } else if (this.activeSpecial === 'power' && grade === 'miss') {
      this.activeSpecial = 'none';
    }

    if (this.activeSpecial !== 'none') {
      this.pangyaCharge = Math.max(0, this.pangyaCharge - 1);
    }

    if (grade === 'pangya') {
      this.pangyaCount++;
      this.pangyaScore += this.activeSpecial === 'tomahawk' ? 350 : 200;
      if (this.activeSpecial === 'none') {
        this.pangyaCharge = Math.min(2, this.pangyaCharge + 0.5);
      }
    } else if (grade === 'good') {
      this.pangyaScore += 50;
    }

    const club = CLUBS[this.clubIndex];
    this.phase = 'SWING_ANIM';
    this.swingTimer = 0;
    this.golfer.startSwing(club.isPutter ?? false);
  }

  private launchBall(): void {
    const club = CLUBS[this.clubIndex];
    const locked = this.lockedGaugePos ?? 0.7;
    const powerRatio = Math.max(0.05, Math.min(1, (locked - IMPACT_CENTER) / (1 - IMPACT_CENTER)));
    const surface = this.getCurrentSurface();

    this.shotStartPos.copy(this.ballPos);
    this.vfx.clearTrail();

    if (this.activeSpecial === 'tomahawk') {
      this.vfx.setTrailColor(0x4ef5ff);
      this.hud.showCallout('TOMAHAWK!', 'tomahawk', 1600);
      this.vfx.spawnPangyaBurst(this.ballPos, true);
      this.sound.playPangyaChime(true);
    } else if (this.pendingImpactGrade === 'pangya') {
      this.vfx.setTrailColor(0xffe84d);
      this.hud.showCallout('PANGYA!', 'pangya', 1400);
      this.vfx.spawnPangyaBurst(this.ballPos, false);
      this.sound.playPangyaChime(false);
    } else if (this.pendingImpactGrade === 'miss') {
      this.vfx.setTrailColor(0xff8090);
      this.hud.showCallout('MISS...', 'miss', 1200);
      this.sound.playMiss();
    } else {
      this.vfx.setTrailColor(0xffffff);
      this.hud.showCallout('NICE SHOT!', 'good', 1000);
    }

    if (surface === 'bunker' && !club.isPutter) {
      this.vfx.spawnSandSplash(this.ballPos);
    }

    this.sound.playSwing(club.id === '1W' || club.id === '3W', club.isPutter ?? false);

    if (club.isPutter) {
      const puttMeters = powerRatio * 30 * (this.pendingImpactGrade === 'miss' ? 0.78 : 1);
      this.flightState = createPuttingState(
        this.ballPos,
        this.aimAngleRad,
        puttMeters,
        this.pendingImpactGrade === 'pangya' ? 0 : this.pendingImpactOffset
      );
      this.phase = 'BALL_ROLLING';
    } else {
      this.flightState = createInitialBallFlight({
        startPos: this.ballPos,
        aimAngleRad: this.aimAngleRad,
        club,
        powerRatio,
        impactOffset: this.pendingImpactOffset,
        impactGrade: this.pendingImpactGrade,
        spin: this.spin,
        startSurface: surface,
        specialShot: this.activeSpecial,
      });
      this.phase = 'BALL_IN_FLIGHT';
    }

    this.sceneMgr.setAimPreview(null, false);
    this.hud.updateLandingSpotTag({ x: 0, y: 0, visible: false }, 'fairway', 0, 0, false);
  }

  private refreshPreviewAndHud(): void {
    const club = CLUBS[this.clubIndex];
    const surface = this.getCurrentSurface();
    const distMeters = this.getDistanceToPinMeters();
    const distYards = distMeters * YARDS_PER_METER;

    this.hud.updateStats(this.stroke, distYards, distMeters, surface, this.pangyaCount);
    this.hud.updateWind(this.wind, this.aimAngleRad);
    this.hud.updateClubAndSpecials(club, this.pangyaCharge, this.activeSpecial, club.isPutter ?? false);

    // Target pin marker ratio on gauge
    let targetRatio = 0.5;
    if (club.isPutter) {
      targetRatio = Math.min(1, distMeters / 30);
    } else {
      const mult = getSurfacePowerMultiplier(club, surface) * (this.activeSpecial === 'power' ? 1.12 : 1);
      targetRatio = Math.min(1, distYards / Math.max(10, club.maxYards * mult));
    }

    const effMaxYards = Math.round(
      club.maxYards *
        getSurfacePowerMultiplier(club, surface) *
        (this.activeSpecial === 'power' ? 1.12 : 1)
    );

    this.hud.updatePowerGauge(
      this.phase,
      this.gaugePos,
      this.lockedGaugePos,
      targetRatio,
      club.isPutter ?? false,
      effMaxYards
    );

    if (this.phase === 'AIMING') {
      const previewPower = club.isPutter ? Math.max(0.15, Math.min(1, distMeters / 30)) : 1.0;
      const preview = computeTrajectoryPreview(
        this.ballPos,
        this.aimAngleRad,
        club,
        this.spin,
        surface,
        this.activeSpecial,
        this.wind,
        previewPower
      );
      this.latestPreview = preview;
      this.sceneMgr.setAimPreview(preview, true);
      this.hud.updateMinimap(
        this.ballPos.x,
        this.ballPos.z,
        this.aimAngleRad,
        preview.windCarryPoint.x,
        preview.windCarryPoint.z,
        preview.finalStopPoint.x,
        preview.finalStopPoint.z,
        preview.landingSurface
      );
    } else {
      this.hud.updateMinimap(this.ballPos.x, this.ballPos.z, this.aimAngleRad);
    }
  }

  private buildHoleScoreResult(): HoleScoreResult {
    const diff = this.stroke - HOLE_INFO.par;
    let label = 'PAR';
    if (this.stroke === 1) label = 'HOLE IN ONE!';
    else if (diff <= -3) label = 'ALBATROSS!';
    else if (diff === -2) label = 'EAGLE!';
    else if (diff === -1) label = 'BIRDIE!';
    else if (diff === 0) label = 'PAR';
    else if (diff === 1) label = 'BOGEY';
    else if (diff === 2) label = 'DOUBLE BOGEY';
    else label = `+${diff} OVER PAR`;

    const bonus = Math.max(0, (HOLE_INFO.par - this.stroke + 2) * 450);
    return {
      strokes: this.stroke,
      par: HOLE_INFO.par,
      diff,
      label,
      pangyaCount: this.pangyaCount,
      pangyaScore: this.pangyaScore + bonus,
      maxDriveYards: this.maxDriveYards,
    };
  }

  public update(dt: number): void {
    const clampedDt = Math.min(0.05, dt);
    this.elapsedTime += clampedDt;

    const club = CLUBS[this.clubIndex];
    const isPutting = club.isPutter ?? false;
    const surface = this.getCurrentSurface();

    // Show Green Slope Grid when putting or inspecting green
    const showGrid =
      (surface === 'green' || this.cameraMode === 'green') &&
      this.phase !== 'BALL_IN_FLIGHT';
    this.sceneMgr.updateGreenGrid(showGrid, clampedDt);

    if (this.phase === 'AIMING') {
      const fine = this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight');
      const turnSpeed = (fine ? 0.22 : 0.85) * clampedDt;
      let aimed = false;
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
        this.aimAngleRad -= turnSpeed;
        aimed = true;
      }
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
        this.aimAngleRad += turnSpeed;
        aimed = true;
      }
      if (aimed) {
        this.golfer.setPoseAtBall(this.ballPos, this.aimAngleRad, isPutting);
        this.refreshPreviewAndHud();
      }
      this.golfer.update(clampedDt, this.elapsedTime, 0);
    } else if (this.phase === 'CHARGING_POWER') {
      const speed = isPutting ? 0.72 : 0.96;
      this.gaugePos += this.gaugeDir * speed * clampedDt;
      if (this.gaugePos >= 1.0) {
        this.gaugePos = 1.0;
        this.gaugeDir = -1;
      } else if (this.gaugePos < IMPACT_CENTER && this.gaugeDir < 0) {
        // Returned to start without second click -> cancel cleanly
        this.phase = 'AIMING';
        this.gaugePos = IMPACT_CENTER;
      }
      const chargeRatio = Math.max(0, (this.gaugePos - IMPACT_CENTER) / (1 - IMPACT_CENTER));
      this.golfer.update(clampedDt, this.elapsedTime, chargeRatio);
      this.refreshPreviewAndHud();
    } else if (this.phase === 'SETTING_IMPACT') {
      const speed = isPutting ? 0.76 : 1.08;
      this.gaugePos += this.gaugeDir * speed * clampedDt;
      if (this.gaugePos <= 0.0) {
        this.gaugePos = 0.0;
        this.resolveImpact(0.0);
      } else {
        this.refreshPreviewAndHud();
      }
    } else if (this.phase === 'SWING_ANIM') {
      this.swingTimer += clampedDt;
      this.golfer.update(clampedDt, this.elapsedTime);
      if (this.swingTimer >= 0.21) {
        this.launchBall();
      }
    } else if (this.phase === 'BALL_IN_FLIGHT' || this.phase === 'BALL_ROLLING') {
      this.golfer.update(clampedDt, this.elapsedTime);
      if (this.flightState) {
        if (club.isPutter) {
          stepPuttingPhysics(this.flightState, clampedDt);
        } else {
          stepBallFlight(this.flightState, clampedDt, this.wind, this.trees, this.rocks, true);
        }

        if (this.flightState.hitObstacle === 'tree') {
          this.vfx.spawnLeafBurst(this.flightState.pos);
        }

        this.ballPos.copy(this.flightState.pos);
        this.vfx.addTrailPoint(this.ballPos);

        if (!this.flightState.isAirborne && this.phase === 'BALL_IN_FLIGHT') {
          this.phase = 'BALL_ROLLING';
        }

        if (this.flightState.inCup) {
          this.sound.playCupIn();
          this.vfx.spawnPangyaBurst(this.ballPos, true);
          const result = this.buildHoleScoreResult();
          this.hud.showCallout(result.label, 'pangya', 2200);
          this.phase = 'HOLE_OUT';
          this.holeOutTimer = 0;
        } else if (this.flightState.inWater || this.flightState.inOb) {
          if (this.flightState.inWater) {
            this.sound.playSplash();
            this.vfx.spawnWaterSplash(this.ballPos);
            this.hud.showCallout('WATER HAZARD +1', 'miss', 1600);
          } else {
            this.sound.playMiss();
            this.hud.showCallout('OUT OF BOUNDS +1', 'miss', 1600);
          }
          this.stroke += 2; // 1 stroke played + 1 penalty stroke
          this.phase = 'PENALTY';
          this.penaltyTimer = 0;
        } else if (this.flightState.stopped) {
          const shotDistYards =
            Math.hypot(
              this.ballPos.x - this.shotStartPos.x,
              this.ballPos.z - this.shotStartPos.z
            ) * YARDS_PER_METER;
          if (!club.isPutter && shotDistYards > this.maxDriveYards) {
            this.maxDriveYards = shotDistYards;
          }
          this.previousSafePos.copy(this.ballPos);
          this.stroke += 1;
          this.phase = 'AIMING';
          this.prepareNextShot(false);
        }
      }
    } else if (this.phase === 'PENALTY') {
      this.penaltyTimer += clampedDt;
      if (this.penaltyTimer >= 1.5) {
        this.ballPos.copy(this.previousSafePos);
        this.phase = 'AIMING';
        this.vfx.clearTrail();
        this.prepareNextShot(true);
      }
    } else if (this.phase === 'HOLE_OUT') {
      this.holeOutTimer += clampedDt;
      if (this.holeOutTimer >= 1.65 && this.holeOutTimer < 1.65 + clampedDt * 1.5) {
        this.hud.showScoreboard(this.buildHoleScoreResult());
      }
    }

    this.sceneMgr.updateBallVisual(this.ballPos, this.elapsedTime);
    this.vfx.update(clampedDt);

    const isFlyingOrRolling =
      this.phase === 'BALL_IN_FLIGHT' || this.phase === 'BALL_ROLLING';
    this.sceneMgr.updateCamera(
      this.cameraMode,
      isFlyingOrRolling && !isPutting,
      this.ballPos,
      this.aimAngleRad,
      isPutting,
      clampedDt,
      false
    );

    const pinY = getHeightAt(HOLE_INFO.pinPos.x, HOLE_INFO.pinPos.z);
    const beamScreen = this.sceneMgr.getPinBeamScreenPos(HOLE_INFO.pinPos.x, pinY, HOLE_INFO.pinPos.z);
    const distYards = this.getDistanceToPinMeters() * YARDS_PER_METER;
    this.hud.updatePinBeamTag(beamScreen, distYards, pinY - this.ballPos.y);

    if (this.phase === 'AIMING' && this.latestPreview) {
      const beaconWorld = this.latestPreview.windCarryPoint.clone();
      beaconWorld.y += 4.5;
      const landScreen = this.sceneMgr.getWorldScreenPos(beaconWorld);
      this.hud.updateLandingSpotTag(
        landScreen,
        this.latestPreview.landingSurface,
        this.latestPreview.carryYards,
        this.latestPreview.totalYards,
        isPutting
      );
    } else {
      this.hud.updateLandingSpotTag({ x: 0, y: 0, visible: false }, 'fairway', 0, 0, false);
    }

    this.sceneMgr.render();
  }
}

export { METERS_PER_YARD };

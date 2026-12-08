import {
  CameraMode,
  ClubSpec,
  GamePhase,
  HoleScoreResult,
  SpecialShotType,
  SpinInput,
  SurfaceType,
  WindState,
} from '../types/game';
import { HOLE_INFO } from '../course/holeData';
import { getSurfaceAt } from '../course/terrain';
import rytcLogoUrl from '../rytc.png';

export interface HudCallbacks {
  onClubChange: (delta: number) => void;
  onCameraChange: (mode: CameraMode) => void;
  onSpecialToggle: (type: SpecialShotType) => void;
  onSpinChange: (spin: SpinInput) => void;
  onPowerBarClick: () => void;
  onMuteToggle: () => boolean;
  onPlayAgain: () => void;
}

export const IMPACT_CENTER = 0.12;
export const PANGYA_TOLERANCE = 0.019;
export const GOOD_TOLERANCE = 0.056;

export class PangyaHud {
  private root: HTMLElement;
  private cb: HudCallbacks;

  private strokeEl!: HTMLElement;
  private distEl!: HTMLElement;
  private lieEl!: HTMLElement;
  private windArrowEl!: HTMLElement;
  private windSpeedEl!: HTMLElement;
  private minimapCtx!: CanvasRenderingContext2D;
  private minimapBaseCanvas: HTMLCanvasElement;

  private pinBeamTagEl!: HTMLElement;
  private pinBeamElevEl!: HTMLElement;
  private pinBeamDistEl!: HTMLElement;

  private landingTagEl!: HTMLElement;
  private landingSurfaceEl!: HTMLElement;
  private landingDistEl!: HTMLElement;

  private clubShortEl!: HTMLElement;
  private pgTagEl!: HTMLElement;
  private powerShotBtn!: HTMLButtonElement;
  private tomahawkBtn!: HTMLButtonElement;

  private phaseHintEl!: HTMLElement;
  private pangyaCountEl!: HTMLElement;
  private powerFillEl!: HTMLElement;
  private powerNeedleEl!: HTMLElement;
  private lockedMarkerEl!: HTMLElement;
  private targetYardMarkerEl!: HTMLElement;
  private targetYardTextEl!: HTMLElement;
  private gaugeMidLabelEl!: HTMLElement;
  private gaugeMaxLabelEl!: HTMLElement;
  private powerTrackEl!: HTMLElement;

  private spinPadEl!: HTMLElement;
  private spinDotEl!: HTMLElement;

  private calloutEl!: HTMLElement;
  private calloutTimer: number | null = null;

  private camButtons: Record<CameraMode, HTMLButtonElement> = {} as Record<CameraMode, HTMLButtonElement>;
  private muteBtn!: HTMLButtonElement;

  private scoreboardEl!: HTMLElement;
  private scoreTitleEl!: HTMLElement;
  private scoreSubEl!: HTMLElement;
  private scoreStrokesEl!: HTMLElement;
  private scorePangyaEl!: HTMLElement;
  private scoreDriveEl!: HTMLElement;
  private scorePointsEl!: HTMLElement;

  private draggingSpin = false;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.cb = callbacks;
    this.minimapBaseCanvas = document.createElement('canvas');
    this.minimapBaseCanvas.width = 112;
    this.minimapBaseCanvas.height = 168;

    this.renderMarkup();
    this.prerenderMinimapCourse();
    this.bindEvents();
  }

  private renderMarkup(): void {
    this.root.innerHTML = `
      <div class="pin-beam-tag" id="hud-pin-beam-tag" style="display:none">
        <div class="pin-beam-elev" id="hud-beam-elev">-0.70m</div>
        <div class="pin-beam-dist"><span id="hud-beam-dist">${HOLE_INFO.yards}y</span></div>
        <div class="pin-beam-tri"></div>
      </div>

      <div class="landing-spot-tag" id="hud-landing-tag">
        <div class="landing-spot-card">
          <div class="landing-surface-pill" id="hud-landing-surface">FAIRWAY</div>
          <div class="landing-dist-line" id="hud-landing-dist">205y → 235y</div>
        </div>
        <div class="landing-spot-arrow"></div>
      </div>

      <div class="hud-top">
        <div class="top-left-stack">
          <div class="rytc-logo-pill">
            <img src="${rytcLogoUrl}" alt="RYTC Rayong Technical College" class="rytc-logo-img" />
          </div>
          <div class="hole-banner">
            <span class="course-name">${HOLE_INFO.courseName}</span>
            <span>Hole ${HOLE_INFO.holeNumber} / Par ${HOLE_INFO.par}</span>
          </div>
          <div class="glass-panel hole-sub-strip">
            <span class="stat-chip">Stroke <span id="hud-stroke">1</span></span>
            <span>•</span>
            <span class="stat-chip">Pin <span id="hud-dist">${HOLE_INFO.yards}y</span></span>
            <span class="lie-badge lie-tee" id="hud-lie">TEE</span>
          </div>
        </div>

        <div class="top-right-col">
          <div class="cam-btn-row hud-interactive">
            <button class="pill-btn active" data-cam="shot">Shot</button>
            <button class="pill-btn" data-cam="target">Target [Z]</button>
            <button class="pill-btn" data-cam="overhead">Map [Tab]</button>
            <button class="pill-btn" data-cam="green">Green [G]</button>
            <button class="pill-btn" id="hud-mute-btn">SFX: ON</button>
          </div>
          <div class="wind-minimap-row">
            <div class="glass-panel wind-card">
              <div class="wind-label">Wind</div>
              <div class="wind-compass">
                <div class="wind-arrow" id="hud-wind-arrow"></div>
              </div>
              <div class="wind-speed" id="hud-wind-speed">3m</div>
            </div>
            <div class="glass-panel minimap-card">
              <canvas id="minimap-canvas" width="112" height="168"></canvas>
            </div>
          </div>
        </div>
      </div>

      <div class="center-callout" id="hud-callout">PANGYA!</div>

      <div class="hud-bottom">
        <div class="pangya-dock hud-interactive">
          <div class="pangya-orb-wrap">
            <div class="orb-teal-arc"></div>

            <div class="club-badge-wrap">
              <button class="club-arrow-mini" id="club-prev" title="Shorter Club (Down)">◀</button>
              <div class="club-pill" id="hud-club-short" title="Click or Up/Down to switch club">1W</div>
              <button class="club-arrow-mini" id="club-next" title="Longer Club (Up)">▶</button>
            </div>

            <div class="arc-actions">
              <button class="arc-btn" id="btn-power-shot" title="[Q] Power Shot (+12%)">PW</button>
              <button class="arc-btn" id="btn-tomahawk" title="[E] Tomahawk (Drop & Stop)">TM</button>
              <button class="arc-btn" id="hud-spin-reset" title="Reset Ball Spin">↺</button>
            </div>

            <div class="spin-bezel">
              <div class="spin-ball-pad" id="hud-spin-pad" title="Click/Drag for Spin & Curve">
                <div class="spin-crosshair-h"></div>
                <div class="spin-crosshair-v"></div>
                <div class="spin-dot" id="hud-spin-dot"></div>
              </div>
            </div>

            <div class="pg-mini-tag" id="hud-pg-tag">PG 1.0 / 2</div>
          </div>

          <div class="gauge-extension">
            <div class="target-yard-marker" id="hud-target-marker" style="left: 90%">
              <div class="target-yard-text" id="hud-target-text">240y</div>
              <div class="target-yard-arrow"></div>
            </div>

            <div class="power-bar-frame">
              <div class="power-bar-track" id="hud-power-track">
                <div class="impact-good-zone"></div>
                <div class="pangya-sweet-spot"></div>
                <div class="power-fill" id="hud-power-fill"></div>
                <div class="power-bar-segments"></div>
                <div class="locked-power-marker" id="hud-locked-marker"></div>
                <div class="power-needle" id="hud-power-needle"></div>
              </div>
            </div>

            <div class="gauge-footer">
              <span class="impact-badge">Impact</span>
              <span class="gauge-mid-label" id="hud-mid-label">120y</span>
              <span class="gauge-max-label" id="hud-max-label">240y</span>
            </div>
          </div>
        </div>

        <div class="bottom-right-status">
          <div class="pangya-counter-pill" id="hud-pangya-count">Pangya: 0</div>
          <div class="phase-hint-pill" id="hud-phase-hint">←/→ Aim • ↑/↓ Club • Space/Click Bar: Shot</div>
        </div>
      </div>

      <div class="scoreboard-overlay" id="hud-scoreboard">
        <div class="glass-panel scoreboard-card">
          <div class="score-title" id="score-title">BIRDIE!</div>
          <div class="score-sub" id="score-sub">Blue Lagoon • Hole 1 (Par 4)</div>
          <div class="score-rows">
            <span>Total Strokes</span><span class="val" id="score-strokes">3 (-1)</span>
            <span>Pangya! Shots</span><span class="val" id="score-pangya">2</span>
            <span>Longest Drive</span><span class="val" id="score-drive">241 yds</span>
            <span>Pangya Points</span><span class="val" id="score-points">1,250 pts</span>
          </div>
          <button class="play-again-btn" id="btn-play-again">PLAY HOLE AGAIN</button>
        </div>
      </div>
    `;

    this.strokeEl = this.root.querySelector('#hud-stroke')!;
    this.distEl = this.root.querySelector('#hud-dist')!;
    this.lieEl = this.root.querySelector('#hud-lie')!;
    this.windArrowEl = this.root.querySelector('#hud-wind-arrow')!;
    this.windSpeedEl = this.root.querySelector('#hud-wind-speed')!;

    this.pinBeamTagEl = this.root.querySelector('#hud-pin-beam-tag')!;
    this.pinBeamElevEl = this.root.querySelector('#hud-beam-elev')!;
    this.pinBeamDistEl = this.root.querySelector('#hud-beam-dist')!;

    this.landingTagEl = this.root.querySelector('#hud-landing-tag')!;
    this.landingSurfaceEl = this.root.querySelector('#hud-landing-surface')!;
    this.landingDistEl = this.root.querySelector('#hud-landing-dist')!;

    const mmCanvas = this.root.querySelector('#minimap-canvas') as HTMLCanvasElement;
    this.minimapCtx = mmCanvas.getContext('2d')!;

    this.clubShortEl = this.root.querySelector('#hud-club-short')!;
    this.pgTagEl = this.root.querySelector('#hud-pg-tag')!;
    this.powerShotBtn = this.root.querySelector('#btn-power-shot') as HTMLButtonElement;
    this.tomahawkBtn = this.root.querySelector('#btn-tomahawk') as HTMLButtonElement;

    this.phaseHintEl = this.root.querySelector('#hud-phase-hint')!;
    this.pangyaCountEl = this.root.querySelector('#hud-pangya-count')!;
    this.powerFillEl = this.root.querySelector('#hud-power-fill')!;
    this.powerNeedleEl = this.root.querySelector('#hud-power-needle')!;
    this.lockedMarkerEl = this.root.querySelector('#hud-locked-marker')!;
    this.targetYardMarkerEl = this.root.querySelector('#hud-target-marker')!;
    this.targetYardTextEl = this.root.querySelector('#hud-target-text')!;
    this.gaugeMidLabelEl = this.root.querySelector('#hud-mid-label')!;
    this.gaugeMaxLabelEl = this.root.querySelector('#hud-max-label')!;
    this.powerTrackEl = this.root.querySelector('#hud-power-track')!;

    this.spinPadEl = this.root.querySelector('#hud-spin-pad')!;
    this.spinDotEl = this.root.querySelector('#hud-spin-dot')!;
    this.calloutEl = this.root.querySelector('#hud-callout')!;

    this.camButtons = {
      shot: this.root.querySelector('[data-cam="shot"]') as HTMLButtonElement,
      target: this.root.querySelector('[data-cam="target"]') as HTMLButtonElement,
      overhead: this.root.querySelector('[data-cam="overhead"]') as HTMLButtonElement,
      green: this.root.querySelector('[data-cam="green"]') as HTMLButtonElement,
    };
    this.muteBtn = this.root.querySelector('#hud-mute-btn') as HTMLButtonElement;

    this.scoreboardEl = this.root.querySelector('#hud-scoreboard')!;
    this.scoreTitleEl = this.root.querySelector('#score-title')!;
    this.scoreSubEl = this.root.querySelector('#score-sub')!;
    this.scoreStrokesEl = this.root.querySelector('#score-strokes')!;
    this.scorePangyaEl = this.root.querySelector('#score-pangya')!;
    this.scoreDriveEl = this.root.querySelector('#score-drive')!;
    this.scorePointsEl = this.root.querySelector('#score-points')!;
  }

  private prerenderMinimapCourse(): void {
    const ctx = this.minimapBaseCanvas.getContext('2d')!;
    const w = this.minimapBaseCanvas.width;
    const h = this.minimapBaseCanvas.height;
    const { minX, maxX, minZ, maxZ } = HOLE_INFO.worldBounds;

    const img = ctx.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      const z = minZ + (py / (h - 1)) * (maxZ - minZ);
      for (let px = 0; px < w; px++) {
        const x = minX + (px / (w - 1)) * (maxX - minX);
        const s = getSurfaceAt(x, z);
        const idx = (py * w + px) * 4;
        let r = 20, g = 152, b = 204;
        if (s === 'fairway' || s === 'tee') {
          r = 56; g = 205; b = 108;
        } else if (s === 'green') {
          r = 65; g = 235; b = 128;
        } else if (s === 'bunker') {
          r = 240; g = 216; b = 148;
        } else if (s === 'rough') {
          r = 28; g = 152; b = 102;
        }
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  private bindEvents(): void {
    this.root.querySelector('#club-prev')!.addEventListener('click', () => this.cb.onClubChange(1));
    this.root.querySelector('#club-next')!.addEventListener('click', () => this.cb.onClubChange(-1));
    this.clubShortEl.addEventListener('click', () => this.cb.onClubChange(-1));

    (Object.keys(this.camButtons) as CameraMode[]).forEach((mode) => {
      this.camButtons[mode].addEventListener('click', () => this.cb.onCameraChange(mode));
    });

    this.muteBtn.addEventListener('click', () => {
      const muted = this.cb.onMuteToggle();
      this.muteBtn.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    });

    this.powerShotBtn.addEventListener('click', () => this.cb.onSpecialToggle('power'));
    this.tomahawkBtn.addEventListener('click', () => this.cb.onSpecialToggle('tomahawk'));

    this.powerTrackEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.cb.onPowerBarClick();
    });

    const handleSpinPointer = (e: MouseEvent) => {
      const rect = this.spinPadEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const r = rect.width / 2 - 5;
      let dx = (e.clientX - cx) / r;
      let dy = (cy - e.clientY) / r;
      const mag = Math.hypot(dx, dy);
      if (mag > 1) {
        dx /= mag;
        dy /= mag;
      }
      this.cb.onSpinChange({ x: dx, y: dy });
    };

    this.spinPadEl.addEventListener('mousedown', (e) => {
      this.draggingSpin = true;
      handleSpinPointer(e);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.draggingSpin) handleSpinPointer(e);
    });
    window.addEventListener('mouseup', () => {
      this.draggingSpin = false;
    });

    this.root.querySelector('#hud-spin-reset')!.addEventListener('click', () => {
      this.cb.onSpinChange({ x: 0, y: 0 });
    });

    this.root.querySelector('#btn-play-again')!.addEventListener('click', () => {
      this.hideScoreboard();
      this.cb.onPlayAgain();
    });
  }

  public updateStats(
    stroke: number,
    distanceYards: number,
    distanceMeters: number,
    surface: SurfaceType,
    pangyaCount = 0
  ): void {
    this.strokeEl.textContent = `${stroke}`;
    this.distEl.textContent =
      surface === 'green' || distanceMeters < 22
        ? `${distanceMeters.toFixed(1)}m`
        : `${Math.round(distanceYards)}y`;

    const lieNames: Record<SurfaceType, string> = {
      tee: 'TEE',
      fairway: 'FAIRWAY',
      rough: 'ROUGH',
      bunker: 'BUNKER',
      green: 'GREEN',
      water: 'WATER',
      ob: 'OB',
    };
    this.lieEl.textContent = lieNames[surface] || surface.toUpperCase();
    this.lieEl.className = `lie-badge lie-${surface === 'water' || surface === 'ob' ? 'bunker' : surface}`;
    this.pangyaCountEl.textContent = `Pangya: ${pangyaCount}`;
  }

  public updatePinBeamTag(
    screenPos: { x: number; y: number; visible: boolean },
    distanceYards: number,
    elevationDiffMeters: number
  ): void {
    if (!screenPos.visible || screenPos.y < 18 || screenPos.y > window.innerHeight * 0.7) {
      this.pinBeamTagEl.style.display = 'none';
      return;
    }
    this.pinBeamTagEl.style.display = 'flex';
    this.pinBeamTagEl.style.left = `${screenPos.x}px`;
    this.pinBeamTagEl.style.top = `${Math.max(46, screenPos.y)}px`;
    const sign = elevationDiffMeters >= 0 ? '+' : '';
    this.pinBeamElevEl.textContent = `${sign}${elevationDiffMeters.toFixed(2)}m`;
    this.pinBeamDistEl.textContent = `${Math.round(distanceYards)}y`;
  }

  public updateLandingSpotTag(
    screenPos: { x: number; y: number; visible: boolean },
    surface: SurfaceType,
    carryYards: number,
    totalYards: number,
    isPutting: boolean
  ): void {
    if (!screenPos.visible || screenPos.x < 30 || screenPos.x > window.innerWidth - 30 || screenPos.y < 40 || screenPos.y > window.innerHeight - 130) {
      this.landingTagEl.style.display = 'none';
      return;
    }
    this.landingTagEl.style.display = 'flex';
    this.landingTagEl.style.left = `${screenPos.x}px`;
    this.landingTagEl.style.top = `${screenPos.y - 10}px`;

    let severityClass = '';
    if (surface === 'water' || surface === 'ob') severityClass = 'danger';
    else if (surface === 'bunker' || surface === 'rough') severityClass = 'warn';
    this.landingTagEl.className = `landing-spot-tag ${severityClass}`;

    const labelMap: Record<SurfaceType, string> = {
      tee: 'TEE',
      fairway: 'FAIRWAY',
      rough: 'ROUGH',
      bunker: 'BUNKER!',
      green: 'GREEN!',
      water: 'WATER!',
      ob: 'OUT OF BOUNDS!',
    };
    this.landingSurfaceEl.textContent = isPutting ? 'PUTT STOP' : `LAND: ${labelMap[surface]}`;
    this.landingDistEl.textContent = isPutting
      ? `${(totalYards * 0.9144).toFixed(1)}m`
      : `${Math.round(carryYards)}y → ${Math.round(totalYards)}y`;
  }

  public updateWind(wind: WindState, aimAngleRad: number): void {
    const relDeg = ((wind.angleRad - aimAngleRad) * 180) / Math.PI;
    this.windArrowEl.style.transform = `rotate(${relDeg}deg)`;
    this.windSpeedEl.textContent = `${Math.round(wind.speedMps)}m`;
  }

  public updateMinimap(
    ballX: number,
    ballZ: number,
    aimAngleRad: number,
    landingX?: number,
    landingZ?: number,
    stopX?: number,
    stopZ?: number,
    landingSurface?: SurfaceType
  ): void {
    const ctx = this.minimapCtx;
    const w = this.minimapBaseCanvas.width;
    const h = this.minimapBaseCanvas.height;
    const { minX, maxX, minZ, maxZ } = HOLE_INFO.worldBounds;

    const toPx = (x: number, z: number) => ({
      px: ((x - minX) / (maxX - minX)) * w,
      py: ((z - minZ) / (maxZ - minZ)) * h,
    });

    ctx.drawImage(this.minimapBaseCanvas, 0, 0);

    const b = toPx(ballX, ballZ);
    const p = toPx(HOLE_INFO.pinPos.x, HOLE_INFO.pinPos.z);

    if (landingX !== undefined && landingZ !== undefined) {
      const l = toPx(landingX, landingZ);
      ctx.strokeStyle = 'rgba(255, 232, 85, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(b.px, b.py);
      ctx.lineTo(l.px, l.py);
      ctx.stroke();
      ctx.setLineDash([]);

      if (stopX !== undefined && stopZ !== undefined) {
        const s = toPx(stopX, stopZ);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(l.px, l.py);
        ctx.lineTo(s.px, s.py);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.px, s.py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      const ringColor =
        landingSurface === 'water' || landingSurface === 'ob'
          ? '#ff3b5c'
          : landingSurface === 'bunker' || landingSurface === 'rough'
            ? '#ffbe3b'
            : '#2eff8a';
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(l.px, l.py, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ringColor;
      ctx.beginPath();
      ctx.arc(l.px, l.py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255, 240, 100, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(b.px, b.py);
      ctx.lineTo(b.px + Math.sin(aimAngleRad) * 48, b.py - Math.cos(aimAngleRad) * 48);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#ff3b5c';
    ctx.beginPath();
    ctx.arc(p.px, p.py, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.px, b.py, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c264d';
    ctx.stroke();
  }

  public updateClubAndSpecials(
    club: ClubSpec,
    pangyaCharge: number,
    activeSpecial: SpecialShotType,
    isPutting: boolean
  ): void {
    this.clubShortEl.textContent = club.shortName;
    this.pgTagEl.textContent = `PG ${pangyaCharge.toFixed(1)} / 2`;

    const canSpecial = pangyaCharge >= 1 && !isPutting;
    this.powerShotBtn.disabled = !canSpecial;
    this.tomahawkBtn.disabled = !canSpecial;
    this.powerShotBtn.classList.toggle('active', activeSpecial === 'power');
    this.tomahawkBtn.classList.toggle('active', activeSpecial === 'tomahawk');
  }

  public updateCameraButtons(active: CameraMode): void {
    (Object.keys(this.camButtons) as CameraMode[]).forEach((m) => {
      this.camButtons[m].classList.toggle('active', m === active);
    });
  }

  public updateSpin(spin: SpinInput): void {
    const leftPct = 50 + spin.x * 38;
    const topPct = 50 - spin.y * 38;
    this.spinDotEl.style.left = `${leftPct}%`;
    this.spinDotEl.style.top = `${topPct}%`;
  }

  public updatePowerGauge(
    phase: GamePhase,
    gaugePos: number,
    lockedGaugePos: number | null,
    targetRatio: number,
    isPutting: boolean,
    clubMaxYards: number
  ): void {
    const clampedTarget = Math.max(0, Math.min(1, targetRatio));
    const pinPct = (IMPACT_CENTER + clampedTarget * (1 - IMPACT_CENTER)) * 100;
    this.targetYardMarkerEl.style.left = `${pinPct}%`;

    if (isPutting) {
      this.targetYardTextEl.textContent = `${(clampedTarget * 30).toFixed(1)}m`;
      this.gaugeMidLabelEl.textContent = '15m';
      this.gaugeMaxLabelEl.textContent = '30m';
    } else {
      this.targetYardTextEl.textContent = `${(clampedTarget * clubMaxYards).toFixed(1)}y`;
      this.gaugeMidLabelEl.textContent = `${Math.round(clubMaxYards / 2)}y`;
      this.gaugeMaxLabelEl.textContent = `${clubMaxYards}y`;
    }

    const needlePct = Math.max(0, Math.min(100, gaugePos * 100));
    this.powerNeedleEl.style.left = `${needlePct}%`;

    if (phase === 'CHARGING_POWER' || phase === 'SETTING_IMPACT') {
      const refPos = phase === 'CHARGING_POWER' ? gaugePos : lockedGaugePos ?? gaugePos;
      const ratio = Math.max(0, Math.min(1, (refPos - IMPACT_CENTER) / (1 - IMPACT_CENTER)));
      this.powerFillEl.style.width = `${ratio * (1 - IMPACT_CENTER) * 100}%`;
    } else {
      this.powerFillEl.style.width = '0%';
    }

    if (lockedGaugePos !== null && phase === 'SETTING_IMPACT') {
      this.lockedMarkerEl.style.display = 'block';
      this.lockedMarkerEl.style.left = `${lockedGaugePos * 100}%`;
    } else {
      this.lockedMarkerEl.style.display = 'none';
    }

    const hintMap: Record<GamePhase, string> = {
      AIMING: isPutting
        ? 'Read Green Slope • Space / Click Bar to Putt'
        : '←/→ Aim • ↑/↓ Club • Q/E Special • Space / Click Bar: Shot',
      CHARGING_POWER: 'Click / Space at desired Power!',
      SETTING_IMPACT: 'Click / Space on the Impact Zone!',
      SWING_ANIM: 'Swinging...',
      BALL_IN_FLIGHT: 'Nice Shot!',
      BALL_ROLLING: 'Rolling...',
      PENALTY: 'Hazard Penalty (+1 Stroke)',
      HOLE_OUT: 'Hole Complete!',
    };
    this.phaseHintEl.textContent = hintMap[phase];
  }

  public showCallout(text: string, style: 'pangya' | 'good' | 'miss' | 'tomahawk' = 'good', durationMs = 1500): void {
    if (this.calloutTimer !== null) {
      window.clearTimeout(this.calloutTimer);
    }
    this.calloutEl.textContent = text;
    this.calloutEl.className = `center-callout visible ${style}`;
    this.calloutTimer = window.setTimeout(() => {
      this.calloutEl.classList.remove('visible');
    }, durationMs);
  }

  public showScoreboard(result: HoleScoreResult): void {
    this.scoreTitleEl.textContent = result.label;
    this.scoreSubEl.textContent = `${HOLE_INFO.courseName} • Hole ${HOLE_INFO.holeNumber} (Par ${result.par})`;
    const diffStr = result.diff === 0 ? 'E' : result.diff > 0 ? `+${result.diff}` : `${result.diff}`;
    this.scoreStrokesEl.textContent = `${result.strokes} (${diffStr})`;
    this.scorePangyaEl.textContent = `${result.pangyaCount}`;
    this.scoreDriveEl.textContent = `${Math.round(result.maxDriveYards)} yds`;
    this.scorePointsEl.textContent = `${result.pangyaScore.toLocaleString()} pts`;
    this.scoreboardEl.classList.add('visible');
  }

  public hideScoreboard(): void {
    this.scoreboardEl.classList.remove('visible');
  }
}

import './style.css';
import { createTerrainMesh } from './course/terrain';
import { createCourseEnvironment } from './course/environment';
import { SceneManager } from './render/sceneManager';
import { GolferAvatar } from './render/golferAvatar';
import { VfxManager } from './render/vfx';
import { SoundEngine } from './audio/soundEngine';
import { GameManager } from './game/gameManager';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud-root') as HTMLElement;

  const sceneMgr = new SceneManager(canvas);

  const terrainMesh = createTerrainMesh();
  sceneMgr.scene.add(terrainMesh);

  const env = createCourseEnvironment();
  sceneMgr.scene.add(env.group);

  const golfer = new GolferAvatar();
  sceneMgr.scene.add(golfer.group);

  const vfx = new VfxManager();
  sceneMgr.scene.add(vfx.group);

  const sound = new SoundEngine();

  const game = new GameManager(
    sceneMgr,
    golfer,
    vfx,
    sound,
    hudRoot,
    env.trees,
    env.rocks
  );

  let lastTime = performance.now();
  const loop = (now: number) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    env.update(now / 1000, sceneMgr.ballMesh.position);
    game.update(dt);

    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

bootstrap();

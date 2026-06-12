import Phaser from 'phaser';

/** Phaser 4 场景淡入淡出过渡 */
export function fadeToScene(
  scene: Phaser.Scene,
  key: string,
  data?: object,
  duration = 450,
): void {
  const cam = scene.cameras.main;
  cam.fadeOut(duration, 0, 0, 0);
  cam.once('camerafadeoutcomplete', () => {
    scene.scene.start(key, data);
  });
}

export function fadeInOnCreate(scene: Phaser.Scene, duration = 500): void {
  const cam = scene.cameras.main;
  cam.fade(1, 0, 0, 0, true);
  cam.fadeIn(duration, 0, 0, 0);
}

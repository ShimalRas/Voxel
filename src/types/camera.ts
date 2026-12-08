export type CameraMode = 'isometric' | 'free-orbit' | 'top-down';

export interface CameraStateSnapshot {
  targetX: number;
  targetY: number;
  targetZ: number;
  azimuthRad: number;
  elevationRad: number;
  zoom: number;
  mode: CameraMode;
}

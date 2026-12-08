import * as THREE from 'three';
import type { CameraMode, CameraStateSnapshot } from '../../types/camera';

// True isometric elevation: atan(1 / sqrt(2)) ~= 35.26439 deg
const ISOMETRIC_ELEVATION_RAD = Math.atan(1 / Math.SQRT2);
const TOP_DOWN_ELEVATION_RAD = THREE.MathUtils.degToRad(89.5);
const DEFAULT_AZIMUTH_RAD = THREE.MathUtils.degToRad(45);

/**
 * Orthographic Isometric Camera Controller supporting:
 * - WASD / Arrow keys relative to viewing direction
 * - Mouse wheel smooth zoom
 * - Middle-mouse drag (or Shift+Left drag) pan
 * - Right-mouse drag orbit (in free-orbit mode; snaps azimuth in isometric)
 * - Q / E 90-degree rotation increments
 * - Home reset & F focus on target voxel
 * - Three modes: 'isometric', 'free-orbit', 'top-down'
 */
export class IsometricCameraController {
  readonly camera: THREE.OrthographicCamera;

  private mode: CameraMode = 'isometric';
  private aspect = 1;
  private readonly baseViewHeight = 90;
  private readonly orbitDistance = 420;

  private target = new THREE.Vector3(0, 38, 0);
  private desiredTarget = new THREE.Vector3(0, 38, 0);

  private azimuthRad = DEFAULT_AZIMUTH_RAD;
  private desiredAzimuthRad = DEFAULT_AZIMUTH_RAD;

  private elevationRad = ISOMETRIC_ELEVATION_RAD;
  private desiredElevationRad = ISOMETRIC_ELEVATION_RAD;

  private zoom = 1.05;
  private desiredZoom = 1.05;
  private readonly minZoom = 0.22;
  private readonly maxZoom = 6.5;

  private defaultCenterY = 38;
  private readonly keysPressed = new Set<string>();

  private isPanning = false;
  private isOrbiting = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(width: number, height: number, initialTargetY = 38) {
    this.aspect = Math.max(0.1, width / Math.max(1, height));
    this.defaultCenterY = initialTargetY;
    this.target.set(0, initialTargetY, 0);
    this.desiredTarget.copy(this.target);

    const halfH = this.baseViewHeight * 0.5;
    const halfW = halfH * this.aspect;
    this.camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, -800, 1800);
    this.camera.zoom = this.zoom;
    this.syncCameraTransform();
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode === 'isometric') {
      this.desiredElevationRad = ISOMETRIC_ELEVATION_RAD;
    } else if (mode === 'top-down') {
      this.desiredElevationRad = TOP_DOWN_ELEVATION_RAD;
    }
  }

  getMode(): CameraMode {
    return this.mode;
  }

  setDefaultTargetY(y: number): void {
    this.defaultCenterY = y;
  }

  focusOn(x: number, y: number, z: number, zoomBoost?: number): void {
    this.desiredTarget.set(x, y, z);
    if (zoomBoost !== undefined) {
      this.desiredZoom = THREE.MathUtils.clamp(zoomBoost, this.minZoom, this.maxZoom);
    }
  }

  reset(): void {
    this.desiredTarget.set(0, this.defaultCenterY, 0);
    this.desiredAzimuthRad = DEFAULT_AZIMUTH_RAD;
    this.desiredZoom = 1.05;
    if (this.mode === 'top-down') {
      this.desiredElevationRad = TOP_DOWN_ELEVATION_RAD;
    } else {
      this.desiredElevationRad = ISOMETRIC_ELEVATION_RAD;
    }
  }

  rotate90(direction: 1 | -1): void {
    this.desiredAzimuthRad += direction * (Math.PI * 0.5);
  }

  resize(width: number, height: number): void {
    this.aspect = Math.max(0.1, width / Math.max(1, height));
    const halfH = this.baseViewHeight * 0.5;
    const halfW = halfH * this.aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  handleKeyDown(code: string): boolean {
    if (code === 'KeyQ') {
      this.rotate90(-1);
      return true;
    }
    if (code === 'KeyE') {
      this.rotate90(1);
      return true;
    }
    if (code === 'Home') {
      this.reset();
      return true;
    }
    this.keysPressed.add(code);
    return false;
  }

  handleKeyUp(code: string): void {
    this.keysPressed.delete(code);
  }

  clearKeys(): void {
    this.keysPressed.clear();
  }

  handleWheel(deltaY: number): void {
    const factor = Math.exp(-deltaY * 0.0011);
    this.desiredZoom = THREE.MathUtils.clamp(this.desiredZoom * factor, this.minZoom, this.maxZoom);
  }

  handlePointerDown(button: number, shiftKey: boolean, clientX: number, clientY: number): void {
    this.lastPointerX = clientX;
    this.lastPointerY = clientY;
    if (button === 1 || (button === 0 && shiftKey)) {
      this.isPanning = true;
    } else if (button === 2) {
      this.isOrbiting = true;
    }
  }

  handlePointerMove(clientX: number, clientY: number, viewportHeight: number): void {
    const dx = clientX - this.lastPointerX;
    const dy = clientY - this.lastPointerY;
    this.lastPointerX = clientX;
    this.lastPointerY = clientY;

    if (this.isPanning) {
      const worldPerPixel = this.baseViewHeight / (this.zoom * Math.max(1, viewportHeight));
      const panSpeed = worldPerPixel * 1.15;

      const forwardX = -Math.sin(this.azimuthRad);
      const forwardZ = -Math.cos(this.azimuthRad);
      const rightX = Math.cos(this.azimuthRad);
      const rightZ = -Math.sin(this.azimuthRad);

      this.desiredTarget.x += (-rightX * dx + forwardX * dy) * panSpeed;
      this.desiredTarget.z += (-rightZ * dx + forwardZ * dy) * panSpeed;
    } else if (this.isOrbiting) {
      this.desiredAzimuthRad -= dx * 0.0065;
      if (this.mode === 'free-orbit') {
        this.desiredElevationRad = THREE.MathUtils.clamp(
          this.desiredElevationRad + dy * 0.0055,
          THREE.MathUtils.degToRad(12),
          THREE.MathUtils.degToRad(86),
        );
      }
    }
  }

  handlePointerUp(): void {
    this.isPanning = false;
    this.isOrbiting = false;
  }

  update(dtSeconds: number): void {
    const dt = Math.min(0.1, Math.max(0.001, dtSeconds));

    // Keyboard terrain panning relative to camera azimuth
    let moveForward = 0;
    let moveRight = 0;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) moveForward += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) moveForward -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) moveRight += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      const len = Math.hypot(moveForward, moveRight);
      moveForward /= len;
      moveRight /= len;

      const speed = (68 / Math.sqrt(this.zoom)) * dt;
      const forwardX = -Math.sin(this.azimuthRad);
      const forwardZ = -Math.cos(this.azimuthRad);
      const rightX = Math.cos(this.azimuthRad);
      const rightZ = -Math.sin(this.azimuthRad);

      this.desiredTarget.x += (forwardX * moveForward + rightX * moveRight) * speed;
      this.desiredTarget.z += (forwardZ * moveForward + rightZ * moveRight) * speed;
    }

    // Smooth exponential damping
    const damp = 1 - Math.exp(-12 * dt);
    this.target.lerp(this.desiredTarget, damp);
    this.azimuthRad += (this.desiredAzimuthRad - this.azimuthRad) * damp;
    this.elevationRad += (this.desiredElevationRad - this.elevationRad) * damp;
    this.zoom += (this.desiredZoom - this.zoom) * damp;

    this.syncCameraTransform();
  }

  private syncCameraTransform(): void {
    const cosElev = Math.cos(this.elevationRad);
    const sinElev = Math.sin(this.elevationRad);

    const offsetX = Math.sin(this.azimuthRad) * cosElev * this.orbitDistance;
    const offsetY = sinElev * this.orbitDistance;
    const offsetZ = Math.cos(this.azimuthRad) * cosElev * this.orbitDistance;

    this.camera.position.set(
      this.target.x + offsetX,
      this.target.y + offsetY,
      this.target.z + offsetZ,
    );
    this.camera.lookAt(this.target);
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  getSnapshot(): CameraStateSnapshot {
    return {
      targetX: this.target.x,
      targetY: this.target.y,
      targetZ: this.target.z,
      azimuthRad: this.azimuthRad,
      elevationRad: this.elevationRad,
      zoom: this.zoom,
      mode: this.mode,
    };
  }
}

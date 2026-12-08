import type { WorldConfig } from '../../types/world';
import type { WorkerJobRequest, WorkerJobRequestPayload, WorkerJobResponse } from '../../types/worker';
import { WorldGenerator } from '../generation/WorldGenerator';
import { buildChunkMesh } from '../meshing/GreedyMesher';

type JobCallback = (response: WorkerJobResponse) => void;

interface WorkerSlot {
  worker: Worker;
  busy: boolean;
  activeJobId: number | null;
  activeJobEpoch: number | null;
}

/**
 * Manages a pool of Web Workers for asynchronous chunk generation and greedy meshing.
 * Automatically falls back to synchronous execution when workerCount === 0 or in non-Worker environments (Vitest/SSR).
 */
export class WorkerPool {
  private slots: WorkerSlot[] = [];
  private readonly callbacks = new Map<number, JobCallback>();
  private readonly queue: Array<{ request: WorkerJobRequest; callback: JobCallback }> = [];
  private nextJobId = 1;
  private currentEpoch = 1;
  private workerCount: number;
  private fallbackGenerator: WorldGenerator | null = null;
  private fallbackConfigKey = '';

  constructor(workerCount: number) {
    this.workerCount = Math.max(0, workerCount);
    this.initWorkers();
  }

  private supportsWorkers(): boolean {
    return typeof Worker !== 'undefined' && typeof window !== 'undefined';
  }

  private initWorkers(): void {
    this.terminateWorkers();
    if (!this.supportsWorkers() || this.workerCount === 0) {
      if (this.queue.length > 0 && this.workerCount === 0) {
        const queued = this.queue.splice(0, this.queue.length);
        for (const item of queued) {
          this.callbacks.delete(item.request.jobId);
          if (item.request.epoch === this.currentEpoch) {
            item.callback(this.executeSync(item.request));
          }
        }
      }
      return;
    }

    for (let i = 0; i < this.workerCount; i++) {
      try {
        const worker = new Worker(new URL('./chunkWorker.ts', import.meta.url), {
          type: 'module',
        });
        const slot: WorkerSlot = {
          worker,
          busy: false,
          activeJobId: null,
          activeJobEpoch: null,
        };
        worker.onmessage = (event: MessageEvent<WorkerJobResponse>) => {
          this.handleWorkerMessage(slot, event.data);
        };
        worker.onerror = (err) => {
          const jobId = slot.activeJobId;
          const jobEpoch = slot.activeJobEpoch ?? -1;
          slot.busy = false;
          slot.activeJobId = null;
          slot.activeJobEpoch = null;
          if (jobId !== null) {
            const cb = this.callbacks.get(jobId);
            this.callbacks.delete(jobId);
            if (cb && jobEpoch === this.currentEpoch) {
              cb({
                type: 'error',
                jobId,
                epoch: jobEpoch,
                message: err.message || 'Worker execution error',
              });
            }
          }
          this.pumpQueue();
        };
        this.slots.push(slot);
      } catch {
        // Fallback to sync execution if worker instantiation fails
      }
    }

    this.pumpQueue();
  }

  setWorkerCount(count: number): void {
    const normalized = Math.max(0, Math.floor(count));
    if (normalized === this.workerCount && this.slots.length === (this.supportsWorkers() ? normalized : 0)) {
      return;
    }
    this.workerCount = normalized;
    this.initWorkers();
  }

  cancelEpoch(newEpoch: number): void {
    this.currentEpoch = newEpoch;
    // Purge queued jobs and stale callbacks from older epochs
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.queue[i].request.epoch !== newEpoch) {
        this.callbacks.delete(this.queue[i].request.jobId);
        this.queue.splice(i, 1);
      }
    }
    // Also release callback references for any in-flight jobs belonging to superseded epochs
    for (const slot of this.slots) {
      if (slot.activeJobId !== null && slot.activeJobEpoch !== newEpoch) {
        this.callbacks.delete(slot.activeJobId);
      }
    }
  }

  submit(
    requestWithoutId: WorkerJobRequestPayload,
    callback: JobCallback,
  ): number {
    const jobId = this.nextJobId++;
    const request = { ...requestWithoutId, jobId } as WorkerJobRequest;

    if (request.epoch !== this.currentEpoch) {
      return jobId;
    }

    if (this.slots.length === 0) {
      // Synchronous fallback (unit tests or workerCount === 0)
      const response = this.executeSync(request);
      callback(response);
      return jobId;
    }

    this.callbacks.set(jobId, callback);
    this.queue.push({ request, callback });
    this.pumpQueue();
    return jobId;
  }

  getPendingCount(): number {
    const busyCount = this.slots.filter((s) => s.busy).length;
    return this.queue.length + busyCount;
  }

  getActiveCallbackCount(): number {
    return this.callbacks.size;
  }

  private pumpQueue(): void {
    if (this.queue.length === 0) return;

    for (const slot of this.slots) {
      if (slot.busy) continue;
      let next = this.queue.shift();
      while (next && next.request.epoch !== this.currentEpoch) {
        this.callbacks.delete(next.request.jobId);
        next = this.queue.shift();
      }
      if (!next) break;

      slot.busy = true;
      slot.activeJobId = next.request.jobId;
      slot.activeJobEpoch = next.request.epoch;
      slot.worker.postMessage(next.request);
    }
  }

  private handleWorkerMessage(slot: WorkerSlot, response: WorkerJobResponse): void {
    slot.busy = false;
    slot.activeJobId = null;
    slot.activeJobEpoch = null;
    const cb = this.callbacks.get(response.jobId);
    this.callbacks.delete(response.jobId);

    if (cb && response.epoch === this.currentEpoch) {
      cb(response);
    }

    this.pumpQueue();
  }

  private getOrCreateFallbackGenerator(config: WorldConfig): WorldGenerator {
    const key = JSON.stringify(config);
    if (!this.fallbackGenerator || this.fallbackConfigKey !== key) {
      this.fallbackGenerator = new WorldGenerator(config);
      this.fallbackConfigKey = key;
    }
    return this.fallbackGenerator;
  }

  private executeSync(request: WorkerJobRequest): WorkerJobResponse {
    try {
      if (request.type === 'generate') {
        const gen = this.getOrCreateFallbackGenerator(request.config);
        const data = gen.generateChunkData(request.cx, request.cy, request.cz);
        return {
          type: 'generate',
          jobId: request.jobId,
          epoch: request.epoch,
          cx: request.cx,
          cy: request.cy,
          cz: request.cz,
          data,
        };
      }

      const gen = this.getOrCreateFallbackGenerator(request.config);
      const meshData = buildChunkMesh({
        cx: request.cx,
        cy: request.cy,
        cz: request.cz,
        chunkSize: request.chunkSize,
        voxelSize: request.voxelSize,
        worldHeight: request.worldHeight,
        aoQuality: request.aoQuality,
        visualizationMode: request.visualizationMode,
        config: request.config,
        generator: gen,
        centerData: request.centerData,
        posXData: request.posXData,
        negXData: request.negXData,
        posYData: request.posYData,
        negYData: request.negYData,
        posZData: request.posZData,
        negZData: request.negZData,
      });

      return {
        type: 'mesh',
        jobId: request.jobId,
        epoch: request.epoch,
        cx: request.cx,
        cy: request.cy,
        cz: request.cz,
        meshData,
      };
    } catch (err) {
      return {
        type: 'error',
        jobId: request.jobId,
        epoch: request.epoch,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private terminateWorkers(): void {
    for (const slot of this.slots) {
      if (slot.activeJobId !== null) {
        this.callbacks.delete(slot.activeJobId);
      }
      slot.worker.terminate();
    }
    this.slots = [];
  }

  dispose(): void {
    this.terminateWorkers();
    this.queue.length = 0;
    this.callbacks.clear();
    this.fallbackGenerator = null;
    this.fallbackConfigKey = '';
  }
}

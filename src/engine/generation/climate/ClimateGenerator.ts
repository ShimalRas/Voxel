import type { WorldConfig } from '../../../types/world';
import { clamp01 } from '../../utilities/ColorUtils';
import { SeededNoise } from '../noise/Noise';

export interface ClimateSample {
  temperature: number; // 0..1 (0 = polar/freezing, 1 = scorching)
  humidity: number;    // 0..1 (0 = arid, 1 = saturated rainforest)
}

/**
 * Stage C: Independent Temperature and Humidity field generator.
 * Structured so future atmospheric circulation / rain-shadow modules can plug in cleanly.
 */
export class ClimateGenerator {
  private readonly tempNoise: SeededNoise;
  private readonly humidityNoise: SeededNoise;
  private readonly transitionJitter: SeededNoise;

  constructor(seed: string) {
    this.tempNoise = new SeededNoise(`${seed}:temperature`);
    this.humidityNoise = new SeededNoise(`${seed}:humidity`);
    this.transitionJitter = new SeededNoise(`${seed}:climate_jitter`);
  }

  sample(wx: number, wz: number, surfaceY: number, config: WorldConfig): ClimateSample {
    const climateFreq = 1 / Math.max(120, config.continentalScale * 1.15);

    // Latitude effect: warmer near Z=0 equator, cooler toward world poles
    const halfL = Math.max(64, config.worldLength * 0.5);
    const latitudeNorm = Math.min(1, Math.abs(wz) / halfL);
    const latitudeCooling = latitudeNorm * 0.28 * (0.4 + config.biomeDiversity * 0.6);

    // Elevation lapse rate: higher altitude is colder
    const aboveSea = Math.max(0, surfaceY - config.seaLevel);
    const maxHeadroom = Math.max(16, config.worldHeight - config.seaLevel);
    const elevationCooling = Math.min(0.55, (aboveSea / maxHeadroom) * 0.62);

    const regionalTemp = this.tempNoise.fbm2D(wx, wz, 3, 0.5, 2.0, climateFreq);
    const jitterT = this.transitionJitter.noise2D(wx * 0.025, wz * 0.025) * 0.045;

    const temperature = clamp01(
      config.globalTemperature +
        regionalTemp * 0.34 * (0.35 + config.biomeDiversity * 0.75) -
        latitudeCooling -
        elevationCooling +
        jitterT,
    );

    const regionalHumidity = this.humidityNoise.fbm2D(wx + 713, wz - 419, 3, 0.5, 2.0, climateFreq * 1.1);
    const jitterH = this.transitionJitter.noise2D(wx * 0.025 + 50, wz * 0.025 - 50) * 0.05;

    // Low-lying coastal zones retain slightly more moisture
    const coastalMoisture = aboveSea <= 4 ? 0.08 : 0;

    const humidity = clamp01(
      config.globalHumidity +
        regionalHumidity * 0.38 * (0.35 + config.biomeDiversity * 0.75) +
        coastalMoisture +
        jitterH,
    );

    return { temperature, humidity };
  }
}

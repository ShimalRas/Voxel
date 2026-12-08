import { describe, expect, it } from 'vitest';
import { SimulationClock } from '../src/engine/simulation/SimulationClock';

describe('SimulationClock Reliability & Calendar', () => {
  it('supports pause, resume, and exact single-tick stepOnce while paused', () => {
    const clock = new SimulationClock(20, 120);
    let ticksSeen = 0;
    clock.subscribe(() => {
      ticksSeen++;
    });

    // Starts paused
    clock.advance(0.5);
    expect(ticksSeen).toBe(0);
    expect(clock.getTickCount()).toBe(0);

    // Step single tick while paused
    clock.stepOnce();
    expect(ticksSeen).toBe(1);
    expect(clock.getTickCount()).toBe(1);
    expect(clock.getTotalSimTimeSeconds()).toBeCloseTo(0.05, 6);

    // Resume and advance cleanly
    clock.setPaused(false);
    clock.advance(0.1);
    expect(ticksSeen).toBe(3);
    expect(clock.getTickCount()).toBe(3);
  });

  it('bounds work per frame and clamps simulation time debt during lag spikes & high speed', () => {
    const clock = new SimulationClock(20, 120);
    clock.setPaused(false);
    clock.setSpeedMultiplier(100);

    let stepsInOneCall = 0;
    clock.subscribe(() => {
      stepsInOneCall++;
    });

    // Huge 15-second frame dt (e.g. background tab wakeup) must clamp and never spiral
    clock.advance(15.0);
    expect(stepsInOneCall).toBeLessThanOrEqual(8);
    expect(clock.getDroppedTimeSeconds()).toBeGreaterThan(0);
    expect(clock.getAccumulatorSeconds()).toBeLessThanOrEqual(clock.fixedStepSeconds * 8 + 1e-6);
  });

  it('advances calendar across days/seasons and serializes/restores exact state', () => {
    const clock = new SimulationClock(20, 10); // 10s per game day, 10 days/month, 30 days/season
    clock.setPaused(false);
    expect(clock.getCalendar()).toMatchObject({
      year: 1,
      month: 1,
      day: 1,
      season: 'Spring',
    });

    // Advance 35 game days (350 sim seconds) -> Year 1, Month 4, Day 6, Summer
    clock.restore({
      ticks: 7000,
      totalSimTimeSeconds: 350,
      speedMultiplier: 5,
      paused: false,
      secondsPerGameDay: 10,
    });
    const summerCal = clock.getCalendar();
    expect(summerCal.year).toBe(1);
    expect(summerCal.season).toBe('Summer');
    expect(summerCal.month).toBe(4);
    expect(summerCal.day).toBe(6);

    const snapshot = clock.serialize();
    const clone = new SimulationClock(20, 10);
    clone.restore(snapshot);
    expect(clone.serialize()).toEqual(snapshot);
    expect(clone.formatCalendarLabel()).toBe(clock.formatCalendarLabel());
  });
});

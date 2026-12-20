import assert from 'node:assert/strict';
import { demoLicencePlateRead, demoVideoAnalysisSummary } from './playback-analysis';
import type { RecordingSegment } from './types';

const readA = demoLicencePlateRead('cam-1', 1_700_000_000_000);
const readB = demoLicencePlateRead('cam-1', 1_700_000_000_000);
assert.equal(readA.plate, readB.plate, 'LPR demo should be deterministic per camera and time bucket');
assert.equal(readA.simulated, true);
assert.match(readA.plate, /^[A-Z]{2} \d{3} (GP|WC|KZN|EC|FS)$/);

const segments: RecordingSegment[] = [
  {
    kind: 'MOTION',
    start: new Date(1_700_000_000_000).toISOString(),
    end: new Date(1_700_000_060_000).toISOString(),
    label: 'Perimeter',
  },
];
const summary = demoVideoAnalysisSummary(segments, 1_700_000_030_000, 120_000);
assert.equal(summary.counts.MOTION, 1);
assert.equal(summary.metadataOnly, true);
assert.ok(summary.motionSeconds >= 30);

console.log('playback-analysis logic ok');
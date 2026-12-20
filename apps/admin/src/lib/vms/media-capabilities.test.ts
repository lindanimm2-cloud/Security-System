import assert from 'node:assert/strict';
import {
  EXPORT_FORMATS,
  estimateExportSizeMb,
  isExportFormat,
  movementOnlyHiddenKinds,
} from './media-capabilities';

assert.deepEqual(EXPORT_FORMATS, ['PDF', 'MP3', 'MP4', 'MKV', 'HEIC', 'PNG', 'AVI']);
assert.equal(isExportFormat('MKV'), true);
assert.equal(isExportFormat('AVI'), true, 'legacy AVI support must be preserved');
assert.equal(isExportFormat('mp4'), false);

assert.deepEqual(movementOnlyHiddenKinds(false), []);
assert.deepEqual(
  movementOnlyHiddenKinds(true),
  ['CONTINUOUS', 'ALARM', 'ANALYTICS', 'MANUAL'],
  'movement-only playback must preserve MOTION segments',
);

assert.equal(estimateExportSizeMb('PNG', 60_000), 3);
assert.equal(estimateExportSizeMb('HEIC', 60_000), 2);
assert.ok(estimateExportSizeMb('MP3', 60_000) < estimateExportSizeMb('MP4', 60_000));

console.log('VMS media capabilities logic ok');

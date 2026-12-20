import assert from 'node:assert/strict';
import {
  estimateVmsExportSizeMb,
  parseVmsExportFormat,
  VMS_EXPORT_FORMATS,
} from './vms-media';

assert.deepEqual(VMS_EXPORT_FORMATS, ['PDF', 'MP3', 'MP4', 'MKV', 'HEIC', 'PNG', 'AVI']);
assert.equal(parseVmsExportFormat('MP4'), 'MP4');
assert.equal(parseVmsExportFormat('AVI'), 'AVI', 'legacy AVI support must be preserved');
assert.throws(() => parseVmsExportFormat('mp4'), /Unsupported export format/);
assert.equal(estimateVmsExportSizeMb('HEIC', 60_000), 2);
assert.ok(estimateVmsExportSizeMb('MP3', 60_000) < estimateVmsExportSizeMb('MP4', 60_000));

console.log('VMS media export logic ok');

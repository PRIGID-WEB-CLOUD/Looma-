import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatGeolocationPermissionError,
  formatMediaPermissionError,
} from './mediaPermissions';

test('formatMediaPermissionError produces actionable messages without any silent fallback stream', () => {
  const deniedMic = formatMediaPermissionError(
    Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
    { requestedVideo: false }
  );
  assert.ok(deniedMic.includes('Microphone permission was blocked'));
  assert.equal(deniedMic.includes('silent fallback'), false);

  const deniedBoth = formatMediaPermissionError(
    Object.assign(new Error('Permission dismissed'), { name: 'PermissionDeniedError' }),
    { requestedVideo: true }
  );
  assert.ok(deniedBoth.includes('Camera and microphone permission was blocked'));
  assert.equal(deniedBoth.includes('silent fallback'), false);

  const missingHardware = formatMediaPermissionError(
    Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' }),
    { requestedVideo: false }
  );
  assert.equal(
    missingHardware,
    'No active microphone was detected on this device.'
  );

  const busyHardware = formatMediaPermissionError(
    Object.assign(new Error('Could not start audio source'), { name: 'NotReadableError' }),
    { requestedVideo: true }
  );
  assert.ok(busyHardware.includes('currently in use by another application'));
});

test('formatGeolocationPermissionError classifies permission denial and timeouts', () => {
  assert.ok(
    formatGeolocationPermissionError({ code: 1 }).includes(
      'Location permission was denied'
    )
  );
  assert.equal(
    formatGeolocationPermissionError({ code: 3 }),
    'Location request timed out. Please try again.'
  );
  assert.equal(
    formatGeolocationPermissionError({ code: 2 }),
    'Location is currently unavailable on this device.'
  );
});

'use strict';

/** Arguments electron-builder's NSIS installer understands for a silent update. */
const NSIS_UPDATE_ARGS = ['--updated', '/S', '--force-run'];

/**
 * The launcher exe the user double-clicked for a portable build, if any.
 * @param {NodeJS.ProcessEnv} env
 * @returns {string | null}
 */
function portableTarget(env = process.env) {
  const file = env && env.PORTABLE_EXECUTABLE_FILE;
  return typeof file === 'string' && file.length > 0 ? file : null;
}

/**
 * Batch launcher that waits for the old process to exit, copies the downloaded
 * portable exe over the user's exe, then starts it. Paths/pid arrive through
 * environment variables so non-ASCII paths survive without embedding them in
 * the ASCII batch file.
 * @returns {string}
 */
function portableUpdateScript() {
  return [
    '@echo off',
    'setlocal',
    'set "waits=0"',
    ':waitproc',
    'tasklist /FI "PID eq %DSH_UPDATE_PID%" /NH 2>nul | find "%DSH_UPDATE_PID%" >nul',
    'if errorlevel 1 goto copy',
    'set /a waits+=1',
    'if %waits% GEQ 60 goto copy',
    'timeout /t 1 /nobreak >nul',
    'goto waitproc',
    ':copy',
    'set "tries=0"',
    ':copyretry',
    'copy /y "%DSH_UPDATE_SRC%" "%DSH_UPDATE_DST%" >nul 2>&1',
    'if not errorlevel 1 goto done',
    'set /a tries+=1',
    'if %tries% GEQ 120 goto fail',
    'timeout /t 1 /nobreak >nul',
    'goto copyretry',
    ':done',
    'del /f /q "%DSH_UPDATE_SRC%" >nul 2>&1',
    'start "" "%DSH_UPDATE_DST%"',
    'del /f /q "%~f0" >nul 2>&1',
    'exit /b 0',
    ':fail',
    'exit /b 1',
  ].join('\r\n');
}

module.exports = { NSIS_UPDATE_ARGS, portableTarget, portableUpdateScript };

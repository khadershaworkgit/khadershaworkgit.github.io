/**
 * C-BOT WEB WORKER (Client-Side JSCPP Execution + Virtual robot.h Runtime)
 * Executes user C code cleanly inside an isolated Worker thread with:
 * - #include <stdio.h> printf capture
 * - Virtual #include "robot.h" actions & sensors updating simulated world state
 * - 1,000 action step limit & immediate termination on wall crash
 */

importScripts('../lib/JSCPP.es5.min.js');

const MAX_STEPS = 1000;
const MAX_SENSOR_CHECKS = 20000;
const DIR_DELTAS = [
  { dx: 1, dy: 0 },   // 0: East
  { dx: 0, dy: 1 },   // 1: North
  { dx: -1, dy: 0 },  // 2: West
  { dx: 0, dy: -1 }   // 3: South
];

function CrashError(message) {
  this.name = 'CrashError';
  this.message = message;
}

self.onmessage = function (evt) {
  const { code, level } = evt.data || {};
  if (!code || !level) {
    self.postMessage({ ok: false, error: 'Missing code or level configuration.', events: [] });
    return;
  }

  // Build simulated level state
  const cols = level.cols;
  const rows = level.rows;
  const vWallSet = new Set(level.vWalls || []);
  const hWallSet = new Set(level.hWalls || []);
  const beepers = Object.assign({}, level.beepers || {});

  const sim = {
    x: level.start.x,
    y: level.start.y,
    dir: level.start.dir,
    beepersCarried: level.start.beepers || 0,
    steps: 0,
    sensors: 0
  };

  const events = [];
  let stdoutBuffer = '';

  function key(x, y) {
    return `${x},${y}`;
  }

  function isDirClear(x, y, dir) {
    const d = ((dir % 4) + 4) % 4;
    if (d === 0) return (x + 1 < cols) && !vWallSet.has(key(x, y));
    if (d === 2) return (x - 1 >= 0) && !vWallSet.has(key(x - 1, y));
    if (d === 1) return (y + 1 < rows) && !hWallSet.has(key(x, y));
    if (d === 3) return (y - 1 >= 0) && !hWallSet.has(key(x, y - 1));
    return false;
  }

  function guardStepLimit() {
    sim.steps++;
    if (sim.steps > MAX_STEPS) {
      events.push({
        type: 'CRASH',
        x: sim.x,
        y: sim.y,
        dir: sim.dir,
        message: `Execution aborted: exceeded ${MAX_STEPS}-step limit (possible infinite loop).`
      });
      throw new CrashError(`Execution aborted: exceeded ${MAX_STEPS}-step limit.`);
    }
  }

  function guardSensorLimit() {
    sim.sensors++;
    if (sim.sensors > MAX_SENSOR_CHECKS) {
      events.push({
        type: 'CRASH',
        x: sim.x,
        y: sim.y,
        dir: sim.dir,
        message: 'Execution aborted: infinite loop detected while polling sensors.'
      });
      throw new CrashError('Infinite loop detected while polling sensors.');
    }
  }

  const config = {
    stdio: {
      write: function (chunk) {
        stdoutBuffer += chunk;
        events.push({ type: 'PRINT', text: chunk });
      }
    },
    includes: {
      'robot.h': {
        load: function (rt) {
          const voidT = rt.voidTypeLiteral;
          const intT = rt.intTypeLiteral;

          // void move();
          rt.regFunc(function () {
            guardStepLimit();
            if (!isDirClear(sim.x, sim.y, sim.dir)) {
              const delta = DIR_DELTAS[sim.dir];
              const nx = sim.x + delta.dx;
              const ny = sim.y + delta.dy;
              const reason = (nx < 0 || nx >= cols || ny < 0 || ny >= rows)
                ? `Crashed out of bounds at (${sim.x}, ${sim.y})!`
                : `Hit a wall while trying to move from (${sim.x}, ${sim.y})!`;
              events.push({
                type: 'CRASH',
                x: sim.x,
                y: sim.y,
                dir: sim.dir,
                message: reason
              });
              throw new CrashError(reason);
            }
            const delta = DIR_DELTAS[sim.dir];
            sim.x += delta.dx;
            sim.y += delta.dy;
            events.push({
              type: 'MOVE',
              x: sim.x,
              y: sim.y,
              dir: sim.dir,
              beepersCarried: sim.beepersCarried
            });
          }, 'global', 'move', [], voidT);

          // void turn_left();
          rt.regFunc(function () {
            guardStepLimit();
            sim.dir = (sim.dir + 1) % 4;
            events.push({
              type: 'TURN_LEFT',
              x: sim.x,
              y: sim.y,
              dir: sim.dir,
              beepersCarried: sim.beepersCarried
            });
          }, 'global', 'turn_left', [], voidT);

          // void pick_beeper();
          rt.regFunc(function () {
            guardStepLimit();
            const k = key(sim.x, sim.y);
            const count = beepers[k] || 0;
            if (count <= 0) {
              const reason = `Cannot pick_beeper() at (${sim.x}, ${sim.y}): no beeper on tile!`;
              events.push({ type: 'CRASH', x: sim.x, y: sim.y, dir: sim.dir, message: reason });
              throw new CrashError(reason);
            }
            if (count === 1) delete beepers[k];
            else beepers[k] = count - 1;
            sim.beepersCarried++;
            events.push({
              type: 'PICK_BEEPER',
              x: sim.x,
              y: sim.y,
              dir: sim.dir,
              remainingOnTile: beepers[k] || 0,
              beepersCarried: sim.beepersCarried
            });
          }, 'global', 'pick_beeper', [], voidT);

          // void put_beeper();
          rt.regFunc(function () {
            guardStepLimit();
            if (sim.beepersCarried <= 0) {
              const reason = 'Cannot put_beeper(): robot is carrying 0 beepers!';
              events.push({ type: 'CRASH', x: sim.x, y: sim.y, dir: sim.dir, message: reason });
              throw new CrashError(reason);
            }
            const k = key(sim.x, sim.y);
            beepers[k] = (beepers[k] || 0) + 1;
            sim.beepersCarried--;
            events.push({
              type: 'PUT_BEEPER',
              x: sim.x,
              y: sim.y,
              dir: sim.dir,
              remainingOnTile: beepers[k],
              beepersCarried: sim.beepersCarried
            });
          }, 'global', 'put_beeper', [], voidT);

          // Sensors (return 1 for true, 0 for false)
          rt.regFunc(function (rt) {
            guardSensorLimit();
            return rt.val(intT, isDirClear(sim.x, sim.y, sim.dir) ? 1 : 0);
          }, 'global', 'front_is_clear', [], intT);

          rt.regFunc(function (rt) {
            guardSensorLimit();
            return rt.val(intT, isDirClear(sim.x, sim.y, (sim.dir + 1) % 4) ? 1 : 0);
          }, 'global', 'left_is_clear', [], intT);

          rt.regFunc(function (rt) {
            guardSensorLimit();
            return rt.val(intT, isDirClear(sim.x, sim.y, (sim.dir + 3) % 4) ? 1 : 0);
          }, 'global', 'right_is_clear', [], intT);

          rt.regFunc(function (rt) {
            guardSensorLimit();
            const atG = (sim.x === level.goal.x && sim.y === level.goal.y);
            return rt.val(intT, atG ? 1 : 0);
          }, 'global', 'at_goal', [], intT);

          rt.regFunc(function (rt) {
            guardSensorLimit();
            return rt.val(intT, (beepers[key(sim.x, sim.y)] || 0) > 0 ? 1 : 0);
          }, 'global', 'on_beeper', [], intT);

          rt.regFunc(function (rt) {
            guardSensorLimit();
            return rt.val(intT, sim.beepersCarried > 0 ? 1 : 0);
          }, 'global', 'has_beepers', [], intT);
        }
      }
    }
  };

  try {
    const exitCode = self.JSCPP.run(code, '', config);
    const remainingBeepers = Object.values(beepers).reduce((a, b) => a + b, 0);
    const reachedGoal = (sim.x === level.goal.x && sim.y === level.goal.y);
    const goalMet = reachedGoal && (!level.requireAllBeepersPicked || remainingBeepers === 0);

    self.postMessage({
      ok: true,
      exitCode: exitCode,
      events: events,
      stdout: stdoutBuffer,
      crashed: false,
      goalMet: goalMet,
      reachedGoal: reachedGoal,
      remainingBeepers: remainingBeepers,
      finalState: sim
    });
  } catch (err) {
    if (err instanceof CrashError || err.name === 'CrashError') {
      self.postMessage({
        ok: true,
        events: events,
        stdout: stdoutBuffer,
        crashed: true,
        crashMessage: err.message,
        goalMet: false,
        finalState: sim
      });
    } else {
      const msg = (err && err.message) ? err.message : String(err);
      self.postMessage({
        ok: false,
        error: msg,
        events: events,
        stdout: stdoutBuffer
      });
    }
  }
};

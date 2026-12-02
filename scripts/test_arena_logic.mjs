// Tests for the 3D Robot Arena rules. Run with:  node --test scripts/test_arena_logic.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  LEVELS, MAX_PROGRAM, atGoal, isBlocked, runProgram, sensorDistance, shortestProgram, step,
} from '../src/components/labs/arenaLogic.js';

test('every level can be solved within the program limit', () => {
  for (const level of LEVELS) {
    const best = shortestProgram(level);
    assert.ok(best, `${level.name} has a solution`);
    assert.ok(best.length <= MAX_PROGRAM, `${level.name} needs ${best.length} blocks, limit is ${MAX_PROGRAM}`);
    const result = runProgram(level, [...best]);
    assert.equal(result.reachedGoal, true, `${level.name}: the shortest program reaches the goal`);
  }
});

test('levels get harder', () => {
  const lengths = LEVELS.map((level) => shortestProgram(level).length);
  for (let i = 1; i < lengths.length; i += 1) assert.ok(lengths[i] > lengths[i - 1], `level ${i + 1} is longer than level ${i}`);
});

test('start and goal are on free floor', () => {
  for (const level of LEVELS) {
    assert.equal(isBlocked(level, level.start.x, level.start.z), false);
    assert.equal(isBlocked(level, level.goal.x, level.goal.z), false);
    assert.equal(atGoal(level, level.start), false);
  }
});

test('turning changes direction only', () => {
  const level = LEVELS[0];
  const left = step(level, level.start, 'L');
  assert.deepEqual(left, { robot: { ...level.start, dir: 3 }, event: 'turned' });
  const right = step(level, level.start, 'R');
  assert.equal(right.robot.dir, 1);
  let robot = level.start;
  for (let i = 0; i < 4; i += 1) robot = step(level, robot, 'R').robot;
  assert.deepEqual(robot, level.start);
});

test('the robot cannot drive through a wall or off the floor', () => {
  const level = LEVELS[1];                       // wall straight ahead, two cells away
  const one = step(level, level.start, 'F');
  assert.equal(one.event, 'moved');
  const two = step(level, one.robot, 'F');
  assert.equal(two.event, 'bumped');
  assert.deepEqual(two.robot, one.robot);
  const edge = step(level, { x: 0, z: 0, dir: 3 }, 'F');
  assert.equal(edge.event, 'bumped');
});

test('the sensor counts free cells ahead', () => {
  assert.equal(sensorDistance(LEVELS[0], LEVELS[0].start), 4);
  assert.equal(sensorDistance(LEVELS[1], LEVELS[1].start), 1);
  assert.equal(sensorDistance(LEVELS[0], { x: 0, z: 0, dir: 0 }), 0);
});

test('a program stops at the first bump and at the goal', () => {
  const bump = runProgram(LEVELS[1], ['F', 'F', 'F', 'F']);
  assert.equal(bump.bumped, true);
  assert.equal(bump.trace.length, 2);
  const win = runProgram(LEVELS[0], ['F', 'F', 'F', 'F', 'F', 'F']);
  assert.equal(win.reachedGoal, true);
  assert.equal(win.trace.length, 4);
  const short = runProgram(LEVELS[0], ['F']);
  assert.equal(short.reachedGoal, false);
  assert.equal(short.bumped, false);
  assert.deepEqual(runProgram(LEVELS[0], []).trace, []);
});

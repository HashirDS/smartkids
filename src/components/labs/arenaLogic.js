// Rules of the 3D Robot Arena. No drawing here, so the rules can be tested on their own
// (see scripts/test_arena_logic.mjs).
//
// The floor is a square grid. x grows to the right (east), z grows towards the viewer (south).
// The robot faces one of four directions and understands three commands.

export const DIRECTIONS = [
  { name: 'North', dx: 0, dz: -1 },
  { name: 'East', dx: 1, dz: 0 },
  { name: 'South', dx: 0, dz: 1 },
  { name: 'West', dx: -1, dz: 0 },
];

export const COMMANDS = {
  F: { label: 'Forward', icon: '⬆️' },
  L: { label: 'Turn left', icon: '↩️' },
  R: { label: 'Turn right', icon: '↪️' },
};

export const MAX_PROGRAM = 24;

// '#' wall, 'S' start (the robot faces `facing`), 'G' goal, '.' free floor.
const LEVEL_MAPS = [
  {
    name: 'Straight to the star',
    hint: 'Go forward until you reach the star.',
    facing: 0,
    rows: [
      '..G..',
      '.....',
      '.....',
      '.....',
      '..S..',
    ],
  },
  {
    name: 'Around the wall',
    hint: 'A wall is in the way. Turn, go around it, and turn back.',
    facing: 0,
    rows: [
      '..G..',
      '.....',
      '.###.',
      '.....',
      '..S..',
    ],
  },
  {
    name: 'The U-turn',
    hint: 'Go along the wall, around its end, and come back to the star.',
    facing: 1,
    rows: [
      'S....',
      '####.',
      'G....',
      '.....',
      '.....',
    ],
  },
  {
    name: 'The maze',
    hint: 'Plan your turns first, then run the whole program.',
    facing: 2,
    rows: [
      'S#....',
      '.#.##.',
      '.#.#G.',
      '.#.###',
      '......',
      '.####.',
    ],
  },
];

const parseLevel = (map, index) => {
  const size = map.rows.length;
  const walls = new Set();
  let start = null;
  let goal = null;
  map.rows.forEach((row, z) => {
    if (row.length !== size) throw new Error(`Level ${index + 1}: row ${z + 1} must be ${size} cells wide`);
    [...row].forEach((cell, x) => {
      if (cell === '#') walls.add(`${x},${z}`);
      if (cell === 'S') start = { x, z, dir: map.facing };
      if (cell === 'G') goal = { x, z };
    });
  });
  if (!start || !goal) throw new Error(`Level ${index + 1} needs a start and a goal`);
  return { id: index, name: map.name, hint: map.hint, size, walls, start, goal };
};

export const LEVELS = LEVEL_MAPS.map(parseLevel);

export const isBlocked = (level, x, z) =>
  x < 0 || z < 0 || x >= level.size || z >= level.size || level.walls.has(`${x},${z}`);

export const atGoal = (level, robot) => robot.x === level.goal.x && robot.z === level.goal.z;

// How many free cells are in front of the robot before a wall or the edge (what its sensor reads).
export const sensorDistance = (level, robot) => {
  const { dx, dz } = DIRECTIONS[robot.dir];
  let free = 0;
  let x = robot.x + dx;
  let z = robot.z + dz;
  while (!isBlocked(level, x, z)) {
    free += 1;
    x += dx;
    z += dz;
  }
  return free;
};

// One command. Returns the new robot and what happened: 'moved' | 'turned' | 'bumped' | 'goal'.
export const step = (level, robot, command) => {
  if (command === 'L') return { robot: { ...robot, dir: (robot.dir + 3) % 4 }, event: 'turned' };
  if (command === 'R') return { robot: { ...robot, dir: (robot.dir + 1) % 4 }, event: 'turned' };
  if (command !== 'F') return { robot, event: 'turned' };
  const { dx, dz } = DIRECTIONS[robot.dir];
  const x = robot.x + dx;
  const z = robot.z + dz;
  if (isBlocked(level, x, z)) return { robot, event: 'bumped' };
  const moved = { ...robot, x, z };
  return { robot: moved, event: atGoal(level, moved) ? 'goal' : 'moved' };
};

// Runs a whole program. Stops at the goal or at the first bump.
// Returns every position on the way, so the page can animate it and tests can check it.
export const runProgram = (level, program) => {
  let robot = level.start;
  const trace = [];
  for (let i = 0; i < program.length; i += 1) {
    const result = step(level, robot, program[i]);
    robot = result.robot;
    trace.push({ index: i, command: program[i], robot, event: result.event });
    if (result.event === 'goal' || result.event === 'bumped') break;
  }
  const last = trace[trace.length - 1];
  return { trace, robot, reachedGoal: last?.event === 'goal', bumped: last?.event === 'bumped' };
};

// The shortest program that solves a level (breadth-first search over position and direction).
// Used to show "best possible" and to make sure every level can be solved.
export const shortestProgram = (level) => {
  const key = (r) => `${r.x},${r.z},${r.dir}`;
  const seen = new Set([key(level.start)]);
  let frontier = [{ robot: level.start, program: '' }];
  while (frontier.length) {
    const next = [];
    for (const { robot, program } of frontier) {
      for (const command of ['F', 'L', 'R']) {
        const result = step(level, robot, command);
        if (result.event === 'bumped') continue;
        if (result.event === 'goal') return program + command;
        const k = key(result.robot);
        if (!seen.has(k)) {
          seen.add(k);
          next.push({ robot: result.robot, program: program + command });
        }
      }
    }
    frontier = next;
  }
  return null;
};

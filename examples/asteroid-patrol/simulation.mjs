export const neutralInput = Object.freeze({
  turn: 0,
  thrust: 0,
  fire: false,
});

export function createSimulation({ random }) {
  return {
    tick: -1,
    ship: {
      x: 0,
      y: 0,
      heading: 0,
      speed: 0,
      cooldown: 0,
      shotsFired: 0,
    },
    asteroid: {
      x: 21 + Math.round(random() * 4),
      y: -3 + Math.round(random() * 6),
      radius: 1.4,
      integrity: 3,
    },
    shots: [],
    score: 0,
  };
}

function fireShot(state, events) {
  state.shots.push({
    id: `shot-${state.ship.shotsFired}`,
    x: state.ship.x,
    y: state.ship.y,
    heading: state.ship.heading,
    life: 8,
  });
  state.ship.shotsFired += 1;
  state.ship.cooldown = 3;
  events.push({
    type: "shot-fired",
    shotId: state.shots.at(-1).id,
  });
}

function updateWeaponReference(state, input, events) {
  state.ship.cooldown = Math.max(0, state.ship.cooldown - 1);
  if (input.fire && state.ship.cooldown === 0) {
    fireShot(state, events);
  }
}

function updateWeaponBuggy(state, input, events) {
  if (state.ship.cooldown > 0) {
    state.ship.cooldown -= 1;
  } else if (input.fire) {
    fireShot(state, events);
  }
}

function updateMotion(state, input) {
  state.ship.heading += input.turn * 0.12;
  state.ship.speed = Math.max(
    0,
    Math.min(2.4, state.ship.speed + input.thrust * 0.18 - 0.025),
  );
  state.ship.x += Math.cos(state.ship.heading) * state.ship.speed;
  state.ship.y += Math.sin(state.ship.heading) * state.ship.speed;
}

function updateShots(state, events) {
  for (const shot of state.shots) {
    shot.x += Math.cos(shot.heading) * 3;
    shot.y += Math.sin(shot.heading) * 3;
    shot.life -= 1;

    const deltaX = shot.x - state.asteroid.x;
    const deltaY = shot.y - state.asteroid.y;
    if (
      shot.life > 0 &&
      state.asteroid.integrity > 0 &&
      deltaX * deltaX + deltaY * deltaY <= state.asteroid.radius ** 2
    ) {
      state.asteroid.integrity -= 1;
      shot.life = 0;
      state.score += 100;
      events.push({
        type: "asteroid-hit",
        shotId: shot.id,
        remainingIntegrity: state.asteroid.integrity,
      });
    }
  }
  state.shots = state.shots.filter((shot) => shot.life > 0);
}

export function stepSimulation({ state, input, tick }, weaponMode) {
  const normalizedInput = {
    ...neutralInput,
    ...input,
  };
  const events = [];
  state.tick = tick;

  if (weaponMode === "reference") {
    updateWeaponReference(state, normalizedInput, events);
  } else {
    updateWeaponBuggy(state, normalizedInput, events);
  }
  updateMotion(state, normalizedInput);
  updateShots(state, events);

  return { state, events };
}

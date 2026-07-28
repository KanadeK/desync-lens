import {
  createSimulation,
  neutralInput,
  stepSimulation,
} from "./simulation.mjs";

export default {
  name: "asteroid-patrol/cooldown-off-by-one",
  version: "1.0.0-bug",
  neutralInput,
  create: createSimulation,
  step(context) {
    return stepSimulation(context, "buggy");
  },
};

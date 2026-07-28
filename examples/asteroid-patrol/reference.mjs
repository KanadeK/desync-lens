import {
  createSimulation,
  neutralInput,
  stepSimulation,
} from "./simulation.mjs";

export default {
  name: "asteroid-patrol/reference",
  version: "1.0.0",
  neutralInput,
  create: createSimulation,
  step(context) {
    return stepSimulation(context, "reference");
  },
};

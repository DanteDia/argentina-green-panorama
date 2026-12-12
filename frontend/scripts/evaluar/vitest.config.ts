import base from "../../vitest.config";

// The evaluation is run by hand (see run.eval.ts): its own config keeps it out of the test suite.
const config = { ...base, test: { ...base.test, include: ["scripts/evaluar/*.eval.ts"] } };
export default config;

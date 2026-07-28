#!/usr/bin/env node

import { executeCli } from "../src/cli.js";

process.exitCode = await executeCli(process.argv.slice(2));

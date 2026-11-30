import { registerHooks } from "node:module";

import { resolve } from "./ts-alias-loader.mjs";

registerHooks({ resolve });

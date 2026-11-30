import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

function withTypeScriptExtension(specifier, context) {
  if (!specifier.startsWith(".") || !context.parentURL?.startsWith("file:")) {
    return undefined;
  }

  const candidate = new URL(`${specifier}.ts`, context.parentURL);
  return existsSync(fileURLToPath(candidate)) ? candidate.href : undefined;
}

export function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return {
      url: "data:text/javascript,export{}",
      shortCircuit: true,
    };
  }

  for (const [prefix, directory] of [
    ["@frontend/", "frontend"],
    ["@backend/", "backend"],
  ]) {
    if (!specifier.startsWith(prefix)) {
      continue;
    }

    const relativePath = specifier.slice(prefix.length);
    const extensions = /\.[cm]?[jt]sx?$/.test(relativePath) ? [""] : [".ts", ".tsx"];
    for (const extension of extensions) {
      const candidate = new URL(`../${directory}/${relativePath}${extension}`, import.meta.url);
      if (existsSync(fileURLToPath(candidate))) {
        return { url: candidate.href, shortCircuit: true };
      }
    }
  }

  if (specifier.startsWith("@/")) {
    return {
      url: new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href,
      shortCircuit: true,
    };
  }

  try {
    return nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") {
      throw error;
    }

    const resolved = withTypeScriptExtension(specifier, context);
    if (!resolved) {
      throw error;
    }

    return { url: resolved, shortCircuit: true };
  }
}

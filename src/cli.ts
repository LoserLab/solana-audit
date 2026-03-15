import { Command } from "commander";
import { resolve } from "path";
import { scan } from "./scanner";
import { formatHuman, formatJson } from "./reporter";
import { applyFixes } from "./fixer";
import type { Severity } from "./registry/types";

const SEVERITY_ORDER: Severity[] = ["critical", "high", "moderate", "info"];

export function cli(argv: string[]): void {
  const program = new Command();

  program
    .name("solana-audit")
    .description(
      "Solana-specific dependency auditor. Catches abandoned packages, archived repos, and deprecated APIs that npm audit misses.",
    )
    .version("0.1.0")
    .argument("[path]", "Path to project directory", ".")
    .option("--json", "Output as JSON")
    .option("--fix", "Auto-fix by adding overrides to package.json")
    .option(
      "--severity <level>",
      "Minimum severity to report (critical, high, moderate, info)",
      "info",
    )
    .action((targetPath, opts) => {
      const resolvedPath = resolve(targetPath);

      try {
        const result = scan(resolvedPath);

        // Filter by severity
        const minSeverity = opts.severity as string;
        const minIndex = SEVERITY_ORDER.indexOf(minSeverity as Severity);
        if (minIndex < 0) {
          console.error(`Invalid severity level: ${minSeverity}`);
          process.exit(1);
        }
        if (minIndex > 0) {
          result.issues = result.issues.filter(
            (i) => SEVERITY_ORDER.indexOf(i.severity) <= minIndex,
          );
          // Recount
          result.summary = { critical: 0, high: 0, moderate: 0, info: 0 };
          for (const issue of result.issues) {
            result.summary[issue.severity]++;
          }
        }

        // Output
        if (opts.json) {
          console.log(formatJson(result));
        } else {
          console.log(formatHuman(result));
        }

        // Fix mode
        if (opts.fix && result.issues.length > 0) {
          const actions = applyFixes(resolvedPath, result.issues);
          for (const action of actions) {
            console.log(`  ${action}`);
          }
          console.log("");
        }

        if (result.exitCode > 0) {
          process.exit(result.exitCode);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`Error: ${msg}`);
        process.exit(1);
      }
    });

  program.parse(argv);
}

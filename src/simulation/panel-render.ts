import type { EvidencePanel, PanelTable, ScenarioVariant } from "./scenario-pack.js";
import type { SimulationState } from "./scenario-session.js";

const charWidth = (char: string): number => {
  const code = char.codePointAt(0) ?? 0;
  const wide = (code >= 0x1100 && code <= 0x115f)
    || (code >= 0x2e80 && code <= 0xa4cf)
    || (code >= 0xac00 && code <= 0xd7a3)
    || (code >= 0xf900 && code <= 0xfaff)
    || (code >= 0xfe30 && code <= 0xfe4f)
    || (code >= 0xff00 && code <= 0xff60)
    || (code >= 0xffe0 && code <= 0xffe6)
    || (code >= 0x20000 && code <= 0x3fffd);
  return wide ? 2 : 1;
};

const displayWidth = (value: string): number =>
  Array.from(value).reduce((total, char) => total + charWidth(char), 0);

const pad = (value: string, width: number): string => value + " ".repeat(Math.max(0, width - displayWidth(value)));

const renderTable = (panel: PanelTable): string => {
  const widths = panel.columns.map((column, index) => Math.max(
    displayWidth(column),
    ...panel.rows.map((row) => displayWidth(row[index] ?? "")),
  ));
  const line = (cells: readonly string[]): string =>
    `| ${cells.map((cell, index) => pad(cell, widths[index] ?? 0)).join(" | ")} |`;
  const separator = `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`;
  return [`[${panel.title}]`, line(panel.columns), separator, ...panel.rows.map(line)].join("\n");
};

/** Renders one synthetic panel. It contains no live data and exposes no control actions. */
export const renderEvidencePanel = (panel: EvidencePanel): string =>
  panel.kind === "table" ? renderTable(panel) : [`[${panel.title}]`, ...panel.lines].join("\n");

/** Renders panels for every revealed evidence entry, in reveal order. */
export const renderRevealedPanels = (state: SimulationState, variant: ScenarioVariant): string => {
  const panels = state.revealedEvidence.flatMap((evidence) => {
    const panel = variant.panels[evidence.id];
    return panel === undefined ? [] : [panel];
  });
  if (panels.length === 0) {
    return "[面板] 还没有可渲染的面板证据。请先请求 HDFS 块/节点或 Spark Stage/Executor 证据。";
  }
  return panels.map(renderEvidencePanel).join("\n\n");
};

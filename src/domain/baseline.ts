import type { ProjectArtifactId, SourceRecordId } from "./identifiers.js";

export interface OperationalBaseline {
  readonly metricName: string;
  readonly scope: string;
  readonly timeWindow: Readonly<{ start: string; end: string }>;
  readonly value: number;
  readonly unit: string;
  readonly captureMethod: string;
  readonly evidence: Readonly<
    | { kind: "source"; sourceId: SourceRecordId }
    | { kind: "artifact"; artifactId: ProjectArtifactId }
  >;
}

export interface BaselineComparison {
  readonly before: OperationalBaseline;
  readonly after: OperationalBaseline;
}

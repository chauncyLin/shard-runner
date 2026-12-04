import type { ContentVersionId, PracticeProjectId, SourceRecordId, Url } from "./identifiers.js";
import type { LearningUnitId } from "./identifiers.js";

export interface SourceRecord {
  readonly id: SourceRecordId;
  readonly title: string;
  readonly url: Url;
  readonly versionOrPublicationDate: string;
  readonly retrievedAt: string;
  readonly publisher?: string;
  readonly supportedUnitIds: readonly LearningUnitId[];
  readonly supportedProjectIds: readonly PracticeProjectId[];
  readonly contentVersion: ContentVersionId;
}

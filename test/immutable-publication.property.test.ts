import * as fc from "fast-check";
import { knowledgeDomainNames, type KnowledgeBaseDraft, KnowledgeBasePublisher } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const text = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/);
const revisionSequence = fc.array(text, { minLength: 1, maxLength: 8 });

const createDraft = (revision: string, ordinal: number): KnowledgeBaseDraft => {
  const draftVersion = ids.contentVersion(`draft-${ordinal}-${revision}`);
  const unitId = ids.learningUnit(`unit-${ordinal}-${revision}`);
  const sourceId = ids.sourceRecord(`source-${ordinal}-${revision}`);
  const linuxDomainId = ids.knowledgeDomain(`linux-${ordinal}-${revision}`);

  return {
    id: ids.knowledgeBase("operations-catalog"),
    contentVersion: draftVersion,
    domains: knowledgeDomainNames.map((name) => ({
      id: name === "linux-operations" ? linuxDomainId : ids.knowledgeDomain(`${name}-${ordinal}-${revision}`),
      name,
      description: `${name} learning revision ${ordinal}`,
      unitIds: name === "linux-operations" ? [unitId] : [],
    })),
    units: [{
      id: unitId,
      topic: `topic-${revision}`,
      objective: `objective-${revision}`,
      learningContent: `content-${revision}`,
      sourceIds: [sourceId],
      contentVersion: draftVersion,
      prerequisiteUnitIds: [],
      questionIds: [],
      scenarioIds: [],
      capabilityTags: [],
      safetyNotes: ["Use a non-production environment."],
      specialization: "general",
      domainIds: [linuxDomainId],
    }],
    prerequisiteEdges: [],
    sources: [{
      id: sourceId,
      title: `Authoritative source ${revision}`,
      url: ids.url(`https://example.test/${ordinal}/${revision}`),
      versionOrPublicationDate: "2025-01-01",
      retrievedAt: "2025-01-02T00:00:00.000Z",
      supportedUnitIds: [unitId],
      supportedProjectIds: [],
      contentVersion: draftVersion,
    }],
    questions: [],
    scenarioIds: [],
    projects: [],
  };
};

/**
 * Property 1: Publishing creates a traceable immutable revision.
 * Validates: Requirements 1.2, 8.1, 8.2, 8.3
 */
export const immutablePublicationProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(revisionSequence, async (revisions) => {
      const repository = new InMemoryKnowledgeBaseRepository();
      let versionOrdinal = 0;
      const publisher = new KnowledgeBasePublisher({
        repository,
        clock: { now: () => ids.timestamp("2025-01-03T00:00:00.000Z") },
        idGenerator: { next: () => `published-${versionOrdinal++}` },
      });
      const publishedVersions = new Set<string>();
      const expectedTopics = new Map<string, string>();

      for (const [ordinal, revision] of revisions.entries()) {
        const draft = createDraft(revision, ordinal);
        const source = draft.sources[0]!;
        const unit = draft.units[0]!;
        const published = await publisher.publish(draft);

        assert(published.ok, "a valid revision publishes successfully");
        if (!published.ok) return;
        assert(!publishedVersions.has(published.value.contentVersion), "every publication receives a distinct content version");
        publishedVersions.add(published.value.contentVersion);
        assert(published.value.units[0]?.contentVersion === published.value.contentVersion, "published units are pinned to their publication version");
        assert(published.value.sourceIds.includes(source.id), "the published snapshot retains each cited source association");
        assert(unit.sourceIds.length > 0 && unit.sourceIds.every((sourceId) => sourceId === source.id), "each revised unit retains at least one source record");
        assert(source.title.trim().length > 0, "each source has a non-empty title");
        assert(source.url.startsWith("https://"), "each source has a URL");
        assert(source.versionOrPublicationDate.trim().length > 0, "each source has a version or publication date");
        assert(source.retrievedAt.trim().length > 0, "each source has a retrieval date");

        expectedTopics.set(published.value.contentVersion, unit.topic);
        (draft.units[0] as { topic: string }).topic = "mutated-after-publication";

        for (const [version, expectedTopic] of expectedTopics) {
          const stored = await repository.getPublished(ids.contentVersion(version));
          assert(stored.ok, "every published snapshot remains retrievable");
          if (stored.ok) assert(stored.value.units[0]?.topic === expectedTopic, "later draft mutation never changes an earlier published snapshot");
        }
      }
    }),
    { numRuns: 100 },
  );
};

void immutablePublicationProperty();

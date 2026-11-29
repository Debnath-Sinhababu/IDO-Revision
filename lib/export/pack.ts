import { SCHEMA_VERSION } from "@/lib/domain/constants";
import type { Workspace } from "@/lib/data/workspace";

export function workspaceToPack(workspace: Workspace) {
  const topicName = new Map(workspace.topics.map((topic) => [topic.id, topic.name]));
  return {
    schemaVersion: SCHEMA_VERSION,
    subject: { name: workspace.subject.name },
    class: { title: workspace.classItem.title, number: workspace.classItem.classNumber },
    topics: workspace.linkedTopicIds.map((id) => topicName.get(id)).filter((name): name is string => Boolean(name)),
    notes: {
      quickConceptNotes: workspace.notes.quick,
      oneMinuteRevision: workspace.notes.sheet,
    },
    facts: workspace.facts.map((fact) => ({
      title: fact.title,
      value: fact.value,
      category: fact.category,
      year: fact.year,
      topic: fact.topicId ? topicName.get(fact.topicId) ?? "" : "",
      importance: fact.importance,
      confidence: fact.confidence,
      memoryTrick: fact.memoryTrick,
      source: { fileName: fact.sourceFileName, page: fact.pageStart, pageEnd: fact.pageEnd },
    })),
    memoryTricks: workspace.tricks.map((trick) => ({
      title: trick.title,
      trickType: trick.trickType,
      mnemonic: trick.mnemonic,
      explanation: trick.explanation,
      factTitles: trick.facts.map((fact) => fact.title),
      importance: trick.importance,
      topic: trick.topicId ? topicName.get(trick.topicId) ?? "" : "",
      source: { fileName: trick.sourceFileName, page: trick.pageStart, pageEnd: trick.pageEnd },
    })),
    mcqs: workspace.mcqs.map((mcq) => ({
      question: mcq.question,
      options: mcq.options,
      correctOption: mcq.correctOption,
      explanation: mcq.explanation,
      difficulty: mcq.difficulty,
      topic: mcq.topicId ? topicName.get(mcq.topicId) ?? "" : "",
      tags: mcq.tags,
      source: { fileName: mcq.sourceFileName, page: mcq.pageStart, pageEnd: mcq.pageEnd },
    })),
  };
}

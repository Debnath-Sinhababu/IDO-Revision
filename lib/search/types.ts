export type SearchHit = {
  type: "Subject" | "Class" | "Topic" | "Notes" | "Fact" | "Memory trick" | "MCQ" | "Source";
  id: string;
  title: string;
  snippet: string;
  href: string;
  context: string;
};

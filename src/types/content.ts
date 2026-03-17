export type ContentItem = {
  type: "text" | "image" | "video" | "interactive";
  title: string;
  description: string;
  inContext?: string;
  src?: string;
};

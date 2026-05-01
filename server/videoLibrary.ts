import type { VideoCard } from "@shared/schema";

// 12 launch videos from the Notion content calendar (May 4-29, 2026)
// youtubeId is null until each video is published; once live, fill it in.
export const VIDEO_LIBRARY: VideoCard[] = [
  {
    id: "v01",
    title: "For the night the pain woke you up at 3am",
    duration: "30 min",
    description: "a quiet meditation for chronic pain in the middle of the night. no instructions. no fixing. just company.",
    tags: ["chronic pain", "3am", "sleep", "insomnia", "back pain", "fibromyalgia", "pain at night", "can't sleep"],
    status: "upcoming",
    publishDate: "2026-05-04",
  },
  {
    id: "v02",
    title: "For the morning you can't get out of bed",
    duration: "10 min",
    description: "for depressive mornings. permission to do less. tiny wins only. no toxic positivity.",
    tags: ["depression", "depressive morning", "can't get out of bed", "morning anxiety", "low motivation", "tired", "exhausted"],
    status: "upcoming",
    publishDate: "2026-05-06",
  },
  {
    id: "v03",
    title: "For the 3am anxiety spiral",
    duration: "20 min",
    description: "when your brain won't stop and the loop won't let go. companion energy for the wakeful hours.",
    tags: ["anxiety", "3am", "racing thoughts", "spiraling", "panic", "overthinking", "can't sleep", "rumination"],
    status: "upcoming",
    publishDate: "2026-05-08",
  },
  {
    id: "v04",
    title: "8 hour sleep meditation for chronic pain",
    duration: "8 hours",
    description: "long-form sleep companion for nights when pain is loud. front-loaded narration, then mostly silence.",
    tags: ["chronic pain", "8 hour sleep", "all night", "insomnia", "sleep meditation", "deep sleep", "fibromyalgia"],
    status: "upcoming",
    publishDate: "2026-05-11",
  },
  {
    id: "v05",
    title: "Vagus nerve reset for an exhausted nervous system",
    duration: "15 min",
    description: "a gentle somatic practice for when your nervous system has been on alert for too long.",
    tags: ["vagus nerve", "nervous system", "polyvagal", "somatic", "regulation", "burnout", "exhausted"],
    status: "upcoming",
    publishDate: "2026-05-13",
  },
  {
    id: "v06",
    title: "For the body that won't let you rest",
    duration: "30 min",
    description: "when your body is tense and tired and you can't seem to put it down. pain-aware throughout.",
    tags: ["chronic pain", "tension", "body holding", "tight muscles", "can't relax", "stress", "tired body"],
    status: "upcoming",
    publishDate: "2026-05-15",
  },
  {
    id: "v07",
    title: "For panic attacks in the dark",
    duration: "10 min",
    description: "short, grounding companion for when fear is loud in the night. no deep breathing assumptions.",
    tags: ["panic attack", "anxiety", "fear", "panic", "night anxiety", "grounding", "5-4-3-2-1"],
    status: "upcoming",
    publishDate: "2026-05-18",
  },
  {
    id: "v08",
    title: "3 hour sleep meditation for the depressive evening",
    duration: "3 hours",
    description: "for evenings that feel heavy. a quiet companion that walks you toward sleep without demands.",
    tags: ["depression", "depressive evening", "3 hour sleep", "heavy", "sad", "tired", "night"],
    status: "upcoming",
    publishDate: "2026-05-20",
  },
  {
    id: "v09",
    title: "For waking up at 3am every night",
    duration: "20 min",
    description: "if 3am keeps finding you, this is for you. permission to be awake. permission to rest without sleeping.",
    tags: ["3am wake up", "middle of the night", "insomnia", "wakeful", "can't fall back asleep", "nighttime"],
    status: "upcoming",
    publishDate: "2026-05-22",
  },
  {
    id: "v10",
    title: "For chronic pain flare-ups",
    duration: "15 min",
    description: "when pain spikes and the fear of pain follows. we're not making it go away. we're keeping you company.",
    tags: ["chronic pain", "flare up", "pain spike", "fibromyalgia", "ehlers-danlos", "endometriosis", "migraine"],
    status: "upcoming",
    publishDate: "2026-05-25",
  },
  {
    id: "v11",
    title: "For the loop you can't get out of",
    duration: "20 min",
    description: "pain → anxiety → no sleep → more pain. we name the loop. we don't pretend it's optional.",
    tags: ["the loop", "anxiety", "chronic pain", "depression", "spiral", "stuck", "exhausted"],
    status: "upcoming",
    publishDate: "2026-05-27",
  },
  {
    id: "v12",
    title: "60 minute sleep meditation for anxious bodies",
    duration: "60 min",
    description: "a long, slow descent for nights when the body won't let go. long pauses after minute 15.",
    tags: ["anxiety", "sleep meditation", "60 minute", "anxious body", "tense", "can't sleep", "racing thoughts"],
    status: "upcoming",
    publishDate: "2026-05-29",
  },
];

// Simple keyword scoring for tool-use video search
export function searchVideos(query: string, limit: number = 3): VideoCard[] {
  const q = query.toLowerCase();
  const tokens = q.split(/\W+/).filter(t => t.length > 2);
  if (tokens.length === 0) return [];

  const scored = VIDEO_LIBRARY.map(v => {
    const haystack = (
      v.title + " " + v.description + " " + v.tags.join(" ")
    ).toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (haystack.includes(t)) score += 1;
      // Tag exact match weighted higher
      if (v.tags.some(tag => tag.toLowerCase() === t)) score += 2;
    }
    return { v, score };
  });

  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(s => s.v);
}

import raw from './experiences.json';

/** One ranked Snapback experience. Generated from experiences.csv by scripts/build-experiences.mjs. */
export interface Experience {
  rank: number;
  name: string;
  location: string;
  sport: string;
  fans: number;
  food: number;
  unique: number;
  stadium: number;
  final: number;
  image?: string | null;
}

export interface ExperiencesPayload {
  count: number;
  sports: string[];
  experiences: Experience[];
}

export const EXPERIENCES = raw as unknown as ExperiencesPayload;

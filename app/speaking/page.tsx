import { publicPageMetadata } from "@/lib/site";
import SpeakingPractice from "./speaking-practice";
import "./speaking.css";

export const metadata = publicPageMetadata("AI 四六级口语练习", "按四六级口试时限练习短文朗读和个人陈述，支持免费录音、回听和 AI 批改。", "/speaking");

export default async function SpeakingPage({ searchParams }: { searchParams: Promise<{ exam?: string | string[] }> }) {
  const { exam } = await searchParams;
  return <SpeakingPractice initialExam={exam === "CET-6" ? "CET-6" : "CET-4"} />;
}

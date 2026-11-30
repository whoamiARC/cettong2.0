import { publicPageMetadata } from "@/lib/site";
import { GuideShell } from "../guide-shell";

export const metadata = publicPageMetadata("四六级听力：用转折与因果做笔记", "通过原创听力口播稿学习记录问题、变化和结果，分辨数字、转折和地点信息在答案中的作用。", "/learn/listening");

export default function ListeningGuidePage() {
  return <GuideShell eyebrow="LISTENING / NOTE-TAKING" title="听力：用转折和因果记笔记" summary="听力笔记不是逐字听写。先抓住谁遇到了什么问题、采取了什么措施、结果怎样，再补能区分选项的细节。">
    <section><h2>一段原创口播稿</h2><p>先让同伴读出下面的英文稿，或自己先读一遍并遮住文字复述要点。这里提供的是方法示例，不含音频，也不是历年真题录音。</p><blockquote lang="en">A college library opened a quiet study room on Friday evenings. At first, students had to reserve a seat at the front desk. Many arrived after the desk had closed, so the room was often half empty. Last month, the library moved reservations to its website. Students can now choose a seat until ten minutes before the room opens. Attendance has since increased, although the library has not extended the room&apos;s opening hours.</blockquote></section>
    <section><h2>只记四类信息</h2><div className="learn-note-grid"><div><b>场景</b><p>Friday evening / college library。它告诉你事件发生在哪里、什么时候，但通常不是这段话的核心变化。</p></div><div><b>原问题</b><p>front desk closed → late arrivals could not reserve → room half empty。把因果链连起来，不必记每个虚词。</p></div><div><b>新措施</b><p>reservations moved to website。听到 <i>moved</i>、<i>now</i> 这类变化词时，要准备记录前后差别。</p></div><div><b>结果与限制</b><p>attendance increased；opening hours did not change。尾句的 <i>although</i> 提醒你，不要误选“延长开放时间”。</p></div></div></section>
    <section><h2>两道自测题</h2><div className="learn-question"><h3>1. Why was the study room often half empty at first?</h3><p>因为前台关门后，较晚到达的学生无法预约座位；不是因为学生不喜欢安静的自习室。</p><h3>2. What changed last month?</h3><p>预约改为在网站上进行。开放时长没有延长，这是 <i>although</i> 后面特别说明的排除信息。</p></div><p>完整的练习顺序是：先听并记简写，作答后再读原文；对错题标记“没听到关键词”“听到了但因果记反”或“被未发生的选项误导”。第二遍听时只补自己缺的线索，不重复抄整段。</p><p>若当下没有音频，也可以请同伴以自然语速读稿，自己不看文字作答。这样练的是信息筛选；正式备考仍应结合真实音频练习语速、连读和注意力。</p><p><a className="learn-action" href="/practice?section=listening">进入原创听力练习 <span aria-hidden="true">→</span></a></p></section>
  </GuideShell>;
}

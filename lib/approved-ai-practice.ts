import type { PracticeQuestion, PracticeSection } from "./practice-content.ts";
import { expandedAiQuestions } from "./approved-ai-practice-expanded.ts";
import { volume3AiQuestions } from "./approved-ai-practice-volume3.ts";
import { examPracticeQuestions, examPracticeSetSizes, EXAM_PRACTICE_BATCH } from "./exam-practice.ts";

export type ApprovedAiPracticeQuestion = PracticeQuestion & {
  contentOrigin: "ai-original";
  reviewStatus: "approved";
  reviewBatch: string;
  difficulty: 1 | 2 | 3;
};

type Exam = "CET-4" | "CET-6";
type ChoiceRow = {
  stem: string;
  answer: string;
  explanation: string;
  options?: Array<[string, string]>;
};

type ChoiceSet = {
  id: string;
  exam: Exam;
  title: string;
  section: string;
  sectionKey: Extract<PracticeSection, "listening" | "cloze" | "matching" | "reading">;
  directions: string;
  context?: string;
  transcript?: string;
  wordBank?: Array<[string, string]>;
  difficulty: 1 | 2 | 3;
  rows: ChoiceRow[];
};

const REVIEW_BATCH = "ai-original-2026-08-v1";

function makeChoiceSet(set: ChoiceSet): ApprovedAiPracticeQuestion[] {
  const sharedOptions = set.wordBank?.map(([label, content]) => ({ label, content }));
  return set.rows.map((row, index) => ({
    id: `${set.id}-${String(index + 1).padStart(2, "0")}`,
    exam: set.exam,
    setTitle: set.title,
    section: set.section,
    sectionKey: set.sectionKey,
    stem: row.stem,
    answer: row.answer,
    explanation: row.explanation,
    options: row.options?.map(([label, content]) => ({ label, content })) ?? sharedOptions ?? [],
    wordBank: sharedOptions,
    context: set.context,
    directions: set.directions,
    transcript: set.transcript,
    contentOrigin: "ai-original",
    reviewStatus: "approved",
    reviewBatch: REVIEW_BATCH,
    difficulty: set.difficulty,
  }));
}

function makeWritingSet(input: {
  id: string;
  exam: Exam;
  title: string;
  sectionKey: "translation" | "writing";
  stem: string;
  explanation: string;
  directions: string;
  difficulty: 1 | 2 | 3;
}): ApprovedAiPracticeQuestion {
  return {
    id: input.id,
    exam: input.exam,
    setTitle: input.title,
    section: input.sectionKey === "translation" ? "段落翻译" : "写作训练",
    sectionKey: input.sectionKey,
    stem: input.stem,
    answer: "完成自评",
    explanation: input.explanation,
    directions: input.directions,
    options: [],
    answerMode: "self-check",
    contentOrigin: "ai-original",
    reviewStatus: "approved",
    reviewBatch: REVIEW_BATCH,
    difficulty: input.difficulty,
  };
}

const listeningSets: ChoiceSet[] = [
  {
    id: "ai-c4-listening-reuse-cups", exam: "CET-4", title: "AI 原创 · 四级听力 · 循环杯计划", section: "短篇新闻", sectionKey: "listening", difficulty: 1,
    directions: "播放 AI 原创听力，根据短篇报道作答；作答前不要展开原文。",
    transcript: `A university has introduced a reusable cup borrowing program at three campus cafés. Students pay a ten-yuan deposit when they borrow a cup, and the money is returned after the cup is brought back within seven days. During the first month, more than 1,200 cups were borrowed, and 82 percent were returned within forty-eight hours. The cafés estimate that the program prevented the use of about 4,000 disposable cups. Organizers did notice one problem: many students kept borrowed cups in their dorm rooms. To make returns easier, the university has now added a collection box beside the main library. If the second month goes well, the program will expand to the sports center.`,
    rows: [
      { stem: "What is the main purpose of the cup borrowing program?", answer: "B", explanation: "报道说明该计划通过循环使用杯子减少一次性杯子的消耗。", options: [["A", "To advertise three campus cafés."], ["B", "To reduce the use of disposable cups."], ["C", "To collect money for the library."], ["D", "To test a new drink on students."]] },
      { stem: "When is the deposit returned to a student?", answer: "C", explanation: "杯子在七天内归还后，十元押金会退回。", options: [["A", "When the cup is washed at home."], ["B", "After the student buys another drink."], ["C", "After the cup is returned within seven days."], ["D", "At the end of the academic year."]] },
      { stem: "What happened to most cups during the first month?", answer: "A", explanation: "82% 的杯子在四十八小时内被归还。", options: [["A", "They were returned within forty-eight hours."], ["B", "They were taken to the sports center."], ["C", "They were damaged by customers."], ["D", "They were kept by café workers."]] },
      { stem: "What problem did the organizers notice?", answer: "D", explanation: "不少学生把借来的杯子留在宿舍，影响周转。", options: [["A", "The deposit was too low."], ["B", "The cafés ran out of drinks."], ["C", "The library refused a collection box."], ["D", "Students kept cups in their dorm rooms."]] },
      { stem: "Where may the program expand next?", answer: "B", explanation: "第二个月进展顺利的话，项目将扩展到体育中心。", options: [["A", "The science building."], ["B", "The sports center."], ["C", "The railway station."], ["D", "The city museum."]] },
    ],
  },
  {
    id: "ai-c4-listening-night-bus", exam: "CET-4", title: "AI 原创 · 四级听力 · 夜间公交试点", section: "短篇新闻", sectionKey: "listening", difficulty: 2,
    directions: "播放 AI 原创听力，根据短篇报道作答；作答前不要展开原文。",
    transcript: `A coastal city is testing a late-night bus service on Fridays and Saturdays. Buses run every twenty minutes from 11 p.m. until 2 a.m. and connect the railway station, the university, and the central hospital. The six-month trial was introduced after students and shift workers complained that taxis were too expensive. A survey of 900 passengers found that 63 percent were either students or hospital employees. Passenger numbers, however, dropped sharply after 1:30 a.m. Transport officials say they will adjust the final departures rather than cancel the service. Beginning next month, the buses will accept contactless payment only, which is expected to shorten stops.`,
    rows: [
      { stem: "On which nights does the late-night bus operate?", answer: "A", explanation: "服务安排在每周五和周六夜间。", options: [["A", "Friday and Saturday nights."], ["B", "Saturday and Sunday nights."], ["C", "Every night of the week."], ["D", "Only on public holidays."]] },
      { stem: "Why was the service introduced?", answer: "C", explanation: "学生和轮班员工认为出租车费用过高。", options: [["A", "The railway station closed early."], ["B", "The university bought new buses."], ["C", "Taxis were too costly for some travelers."], ["D", "Hospital employees requested free travel."]] },
      { stem: "Who made up most of the surveyed passengers?", answer: "D", explanation: "63% 是学生或医院员工。", options: [["A", "Tourists and shop owners."], ["B", "Railway workers and drivers."], ["C", "Teachers and police officers."], ["D", "Students and hospital employees."]] },
      { stem: "What will officials probably change?", answer: "B", explanation: "凌晨一点半后客流下降，因此会调整末班车安排。", options: [["A", "The price of daytime tickets."], ["B", "The timing of the final departures."], ["C", "The location of the university."], ["D", "The length of the whole trial."]] },
      { stem: "What is expected to shorten bus stops?", answer: "A", explanation: "下月开始只接受非接触式支付，以缩短停站时间。", options: [["A", "Contactless payment."], ["B", "Fewer hospital workers."], ["C", "A new railway line."], ["D", "Free tickets for students."]] },
    ],
  },
  {
    id: "ai-c6-listening-oral-history", exam: "CET-6", title: "AI 原创 · 六级听力 · 城市口述档案", section: "长对话", sectionKey: "listening", difficulty: 2,
    directions: "播放 AI 原创听力，根据访谈内容作答；作答前不要展开原文。",
    transcript: `W: How is the digital oral-history project progressing?\nM: The interviews are going well. We originally planned to speak only with retired factory workers, but local residents have also offered photographs and diaries.\nW: That sounds useful. Have you settled the question of public access?\nM: Not completely. Some participants are happy for anyone to hear their recordings, while others want parts kept private for several years.\nW: Then a single consent form will not be enough.\nM: Exactly. We are introducing three permission levels. Participants can choose public access, research-only access, or a temporary restriction.\nW: And what about the transcripts?\nM: Software produces the first draft, but volunteers must check names and local expressions. Automatic transcription is fast, not final.\nW: What will researchers do with the collection?\nM: They can compare how different neighborhoods experienced industrial change. Our next task is to recruit bilingual volunteers because several interviews include regional languages.`,
    rows: [
      { stem: "Who did the project originally plan to interview?", answer: "B", explanation: "项目最初只计划采访退休工厂工人。", options: [["A", "Local photographers."], ["B", "Retired factory workers."], ["C", "University volunteers."], ["D", "Regional language teachers."]] },
      { stem: "Why is one consent form considered insufficient?", answer: "D", explanation: "不同参与者对录音公开范围和时间有不同要求。", options: [["A", "The project has too few interviews."], ["B", "The forms cannot include photographs."], ["C", "Researchers disagree about the project topic."], ["D", "Participants want different levels of access."]] },
      { stem: "What does the man say about automatic transcription?", answer: "A", explanation: "自动转写速度快，但名字和地方表达仍需人工核对。", options: [["A", "It is fast but requires human checking."], ["B", "It is slower than volunteer transcription."], ["C", "It accurately recognizes every local expression."], ["D", "It should be used only for public recordings."]] },
      { stem: "What may researchers learn from the collection?", answer: "C", explanation: "研究者可比较不同社区如何经历工业变迁。", options: [["A", "How factories selected their managers."], ["B", "Why residents stopped taking photographs."], ["C", "How neighborhoods experienced industrial change."], ["D", "Which software is best for keeping diaries."]] },
      { stem: "What is the project's next task?", answer: "B", explanation: "下一步是招募能处理地区语言的双语志愿者。", options: [["A", "Buying a faster recording system."], ["B", "Recruiting bilingual volunteers."], ["C", "Closing research-only access."], ["D", "Returning all donated diaries."]] },
    ],
  },
  {
    id: "ai-c6-listening-silent-meetings", exam: "CET-6", title: "AI 原创 · 六级听力 · 静默会议实验", section: "长对话", sectionKey: "listening", difficulty: 3,
    directions: "播放 AI 原创听力，根据访谈内容作答；作答前不要展开原文。",
    transcript: `M: Your team tried a new meeting format last quarter. What changed?\nW: We began each project meeting with ten silent minutes. Everyone read the same short memo and added written comments before anyone spoke.\nM: That sounds less efficient than starting the discussion immediately.\nW: We expected that, but meetings became eighteen percent shorter. People interrupted one another less, and remote colleagues contributed more because they had time to organize their thoughts.\nM: Were there any drawbacks?\nW: Some employees felt the meetings became too formal. They missed the casual conversation that often reveals concerns people are reluctant to place in writing.\nM: How did you respond?\nW: We kept the silent reading but added a five-minute personal check-in. The point is not to replace conversation. It is to ensure that conversation begins from shared information.\nM: Will every department adopt the format?\nW: No. Teams can use it when decisions depend on a common document. Creative brainstorming may need a looser structure.`,
    rows: [
      { stem: "What did employees do during the first ten minutes?", answer: "C", explanation: "所有人静默阅读同一份短备忘录并写下评论。", options: [["A", "They discussed personal concerns."], ["B", "They prepared separate presentations."], ["C", "They read a shared memo and wrote comments."], ["D", "They interviewed remote colleagues."]] },
      { stem: "What unexpected result did the experiment produce?", answer: "A", explanation: "会议没有变长，反而平均缩短了18%。", options: [["A", "Meetings became shorter."], ["B", "Written comments disappeared."], ["C", "Remote staff attended fewer meetings."], ["D", "Employees interrupted one another more."]] },
      { stem: "What drawback did some employees report?", answer: "D", explanation: "有人觉得会议过于正式，缺少能暴露隐性顾虑的轻松交流。", options: [["A", "The memos contained inaccurate data."], ["B", "The reading time was too short."], ["C", "Project decisions were made too quickly."], ["D", "Casual conversation was reduced."]] },
      { stem: "Why was a personal check-in added?", answer: "B", explanation: "团队希望保留非正式交流，而不是用文字完全替代谈话。", options: [["A", "To test employees' memory of the memo."], ["B", "To preserve space for informal concerns."], ["C", "To make meetings longer and more detailed."], ["D", "To prevent remote colleagues from writing."]] },
      { stem: "When does the woman consider the format most suitable?", answer: "C", explanation: "当决策依赖一份共同文件时，这种结构最适合。", options: [["A", "When no preparation is possible."], ["B", "When a team is doing free brainstorming."], ["C", "When decisions rely on shared information."], ["D", "When only one person attends remotely."]] },
    ],
  },
];

const clozeSets: ChoiceSet[] = [
  {
    id: "ai-c4-cloze-repair-cafe", exam: "CET-4", title: "AI 原创 · 四级选词 · 校园维修咖啡馆", section: "选词填空", sectionKey: "cloze", difficulty: 1,
    directions: "从词库中为 1—5 空选择最合适的单词；每个选项只能使用一次。",
    context: `A student-run fix-it café was created to help people [1] small household items instead of throwing them away. Volunteers first [2] the damage and explain whether the item can be fixed safely. During its first term, the project [3] the amount of electronic waste produced by three residence halls. Organizers say the main goal is not speed but [4] confidence: owners watch the work and learn simple skills. The monthly event now [5] more requests than the volunteer team can handle.`,
    wordBank: [["A", "assess"], ["B", "building"], ["C", "ignored"], ["D", "receives"], ["E", "reduced"], ["F", "repair"], ["G", "temporary"], ["H", "wasteful"]],
    rows: [
      { stem: "Which word best fits blank [1]?", answer: "F", explanation: "help people 后接动词原形，repair 与 small household items 搭配自然。" },
      { stem: "Which word best fits blank [2]?", answer: "A", explanation: "志愿者首先评估损坏情况，assess 符合语义和句法。" },
      { stem: "Which word best fits blank [3]?", answer: "E", explanation: "项目减少了电子垃圾数量，过去时 reduced 正确。" },
      { stem: "Which word best fits blank [4]?", answer: "B", explanation: "目标是培养信心，building 作动名词修饰 confidence。" },
      { stem: "Which word best fits blank [5]?", answer: "D", explanation: "主语 event 为单数，receives 表示收到请求。" },
    ],
  },
  {
    id: "ai-c4-cloze-sleep", exam: "CET-4", title: "AI 原创 · 四级选词 · 睡眠与通知", section: "选词填空", sectionKey: "cloze", difficulty: 2,
    directions: "从词库中为 1—5 空选择最合适的单词；每个选项只能使用一次。",
    context: `Many students keep their phones beside the bed, where late-night alerts can [1] their rest. A campus sleep campaign asked volunteers to silence notifications for two weeks. Most participants [2] more regular sleeping hours and fewer awakenings. Rather than [3] people for weak self-control, the campaign focused on redesigning the environment. Small [4], such as charging a phone outside the bedroom, made it easier to [5] a healthier routine.`,
    wordBank: [["A", "blaming"], ["B", "changes"], ["C", "interrupt"], ["D", "maintain"], ["E", "rare"], ["F", "reported"], ["G", "measure"], ["H", "anxious"]],
    rows: [
      { stem: "Which word best fits blank [1]?", answer: "C", explanation: "通知会打断休息，情态动词 can 后接 interrupt。" },
      { stem: "Which word best fits blank [2]?", answer: "F", explanation: "参与者报告了更规律的睡眠，reported 与后面的宾语搭配。" },
      { stem: "Which word best fits blank [3]?", answer: "A", explanation: "rather than 后接动名词，blaming people 符合语义。" },
      { stem: "Which word best fits blank [4]?", answer: "B", explanation: "后文举的是环境上的小改变，changes 正确。" },
      { stem: "Which word best fits blank [5]?", answer: "D", explanation: "maintain a routine 表示维持习惯。" },
    ],
  },
  {
    id: "ai-c6-cloze-heat", exam: "CET-6", title: "AI 原创 · 六级选词 · 城市热岛监测", section: "选词填空", sectionKey: "cloze", difficulty: 2,
    directions: "从词库中为 1—5 空选择最合适的单词；每个选项只能使用一次。",
    context: `To understand urban heat, researchers [1] hundreds of low-cost sensors across a city. A single weather station cannot capture the sharp [2] between shaded streets and large paved areas. The sensor readings were [3] with information about trees, buildings, and traffic. This allowed planners to identify neighborhoods where heat exposure was both intense and [4]. Instead of applying the same solution everywhere, the city can now make more [5] investments in shade and cooling centers.`,
    wordBank: [["A", "combined"], ["B", "deployed"], ["C", "equal"], ["D", "persistent"], ["E", "random"], ["F", "targeted"], ["G", "variation"], ["H", "withdrew"]],
    rows: [
      { stem: "Which word best fits blank [1]?", answer: "B", explanation: "研究人员在城市中部署传感器，deployed 最准确。" },
      { stem: "Which word best fits blank [2]?", answer: "G", explanation: "不同城市表面之间存在明显差异，variation 符合。" },
      { stem: "Which word best fits blank [3]?", answer: "A", explanation: "读数与树木、建筑等信息相结合，were combined with 为固定搭配。" },
      { stem: "Which word best fits blank [4]?", answer: "D", explanation: "热暴露既强烈又持续，persistent 与 intense 并列。" },
      { stem: "Which word best fits blank [5]?", answer: "F", explanation: "根据具体社区采取有针对性的投入，targeted 正确。" },
    ],
  },
  {
    id: "ai-c6-cloze-collaboration", exam: "CET-6", title: "AI 原创 · 六级选词 · 异步科研协作", section: "选词填空", sectionKey: "cloze", difficulty: 3,
    directions: "从词库中为 1—5 空选择最合适的单词；每个选项只能使用一次。",
    context: `International research teams often work across several time zones, making constant meetings neither practical nor [1]. Successful groups therefore document decisions in an [2] way, including the evidence considered and the questions left open. This record prevents colleagues from having to [3] the reasoning behind an earlier choice. It also supports [4] participation: researchers can contribute after examining the material carefully rather than responding immediately. Clear documentation does not eliminate disagreement, but it makes disagreement more [5].`,
    wordBank: [["A", "asynchronous"], ["B", "constructive"], ["C", "explicit"], ["D", "guess"], ["E", "hidden"], ["F", "sustainable"], ["G", "temporary"], ["H", "uniform"]],
    rows: [
      { stem: "Which word best fits blank [1]?", answer: "F", explanation: "持续开会既不实际也不可持续，sustainable 合适。" },
      { stem: "Which word best fits blank [2]?", answer: "C", explanation: "记录需明确呈现证据和未决问题，explicit 正确。" },
      { stem: "Which word best fits blank [3]?", answer: "D", explanation: "有记录后无需猜测过去决策的推理，guess 符合。" },
      { stem: "Which word best fits blank [4]?", answer: "A", explanation: "跨时区成员可异步参与，asynchronous 正确。" },
      { stem: "Which word best fits blank [5]?", answer: "B", explanation: "清晰记录让分歧更有建设性，constructive 正确。" },
    ],
  },
];

const matchingSets: ChoiceSet[] = [
  {
    id: "ai-c4-matching-food-waste", exam: "CET-4", title: "AI 原创 · 四级匹配 · 减少校园食物浪费", section: "长篇阅读匹配", sectionKey: "matching", difficulty: 1,
    directions: "阅读 A—F 六个段落，为每个题干选择信息所在段落。",
    context: `Reducing food waste on campus\n\nA) A university dining hall began weighing all uneaten food after lunch. The first week of measurement surprised both cooks and students because more vegetables were discarded than any other item.\n\nB) The kitchen used the data to prepare smaller first servings. Students could return for more food at no extra cost, so nobody had to choose between hunger and waste reduction.\n\nC) Tray size also mattered. When the hall replaced very large trays with smaller ones, students selected fewer dishes at once and threw away less.\n\nD) Posters describing environmental harm had little effect. In contrast, a simple sign showing yesterday's waste in kilograms made the issue immediate and visible.\n\nE) Some untouched meals could not be donated because they had already been served. The university therefore created a shelf for packaged food before it entered the dining area.\n\nF) Organizers warn that one successful week proves little. They will publish monthly figures so students can see whether the improvement continues.`,
    wordBank: "ABCDEF".split("").map((label) => [label, `Paragraph ${label}`] as [string, string]),
    rows: [
      { stem: "The dining hall discovered that vegetables made up the largest share of discarded food.", answer: "A", explanation: "A 段说明称重后发现蔬菜被丢弃得最多。" },
      { stem: "Students were allowed to obtain additional food without paying more.", answer: "B", explanation: "B 段说明首份变小，但可以免费续取。" },
      { stem: "Information about the previous day's waste worked better than general environmental messages.", answer: "D", explanation: "D 段对比了普通环保海报和昨日浪费数据。" },
      { stem: "Packaged food was collected before it was served.", answer: "E", explanation: "E 段介绍了餐食进入用餐区前的包装食品共享架。" },
      { stem: "The organizers plan to report results over a longer period.", answer: "F", explanation: "F 段表示将每月公布数据以观察效果能否持续。" },
    ],
  },
  {
    id: "ai-c4-matching-study-spaces", exam: "CET-4", title: "AI 原创 · 四级匹配 · 更好的自习空间", section: "长篇阅读匹配", sectionKey: "matching", difficulty: 2,
    directions: "阅读 A—F 六个段落，为每个题干选择信息所在段落。",
    context: `Designing better study spaces\n\nA) Students do not all need the same kind of silence. Some tasks require complete concentration, while group projects depend on quiet conversation. A useful library separates these activities instead of forcing one rule on everyone.\n\nB) Furniture affects how long people can work comfortably. Tables should support laptops and books at the same time, and some seats should allow users to change position.\n\nC) Power sockets are now part of basic study infrastructure. When sockets are scarce, students choose seats according to battery life rather than the kind of environment they need.\n\nD) Bright lighting is not always better. Natural light is valuable, but screens near an uncovered window can become difficult to read because of reflection. Adjustable shades solve more problems than stronger lamps.\n\nE) Booking systems can improve fairness, yet complicated rules discourage use. The most successful systems show availability clearly and cancel reservations when nobody arrives.\n\nF) Students often request longer opening hours, but staffing and transport must also be considered. One campus kept a smaller central room open late rather than operating the entire building overnight.`,
    wordBank: "ABCDEF".split("").map((label) => [label, `Paragraph ${label}`] as [string, string]),
    rows: [
      { stem: "Different learning activities should be given different sound environments.", answer: "A", explanation: "A 段主张按任务区分安静区和小组交流区。" },
      { stem: "A lack of electrical access can determine where students sit.", answer: "C", explanation: "C 段指出插座不足会让学生按电量而非学习需求选座。" },
      { stem: "Window coverings may be more useful than adding stronger lights.", answer: "D", explanation: "D 段说明可调遮光设施能减少屏幕反光。" },
      { stem: "Unused reservations should be released automatically.", answer: "E", explanation: "E 段提出无人到场时取消预约。" },
      { stem: "One university extended access by opening only part of a building.", answer: "F", explanation: "F 段介绍了夜间只开放较小中心房间的做法。" },
    ],
  },
  {
    id: "ai-c6-matching-citizen-science", exam: "CET-6", title: "AI 原创 · 六级匹配 · 公民科学的数据质量", section: "长篇阅读匹配", sectionKey: "matching", difficulty: 2,
    directions: "阅读 A—F 六个段落，为每个题干选择信息所在段落。",
    context: `Making citizen science reliable\n\nA) Citizen-science projects invite members of the public to collect observations that professional researchers could not gather alone. Their scale is valuable, but scale does not automatically produce reliable evidence.\n\nB) Training works best when it uses examples of common mistakes. Volunteers who only read ideal instructions may not recognize a damaged leaf, a distant bird, or a sensor placed in direct sunlight.\n\nC) Requiring a photograph can improve verification, although it may exclude people with older phones or weak internet access. Projects must balance evidence quality with participation.\n\nD) Some observations become more useful when several people report the same event independently. Agreement does not prove accuracy, but disagreement can identify records that need expert review.\n\nE) Volunteers remain engaged when they can see how their observations contribute to findings. A project that only extracts data without returning results is likely to lose participants.\n\nF) Researchers should publish rejected as well as accepted records. Explaining why data were excluded makes the method transparent and helps volunteers improve future observations.`,
    wordBank: "ABCDEF".split("").map((label) => [label, `Paragraph ${label}`] as [string, string]),
    rows: [
      { stem: "A large amount of public participation alone does not ensure trustworthy results.", answer: "A", explanation: "A 段明确指出规模并不自动等于可靠证据。" },
      { stem: "Instruction should expose volunteers to realistic errors.", answer: "B", explanation: "B 段强调用常见错误案例进行培训。" },
      { stem: "Stronger verification requirements may reduce accessibility.", answer: "C", explanation: "C 段说明要求照片可能排除设备或网络条件较差的人。" },
      { stem: "Conflicting independent reports can signal the need for specialist checking.", answer: "D", explanation: "D 段表示分歧可标记需要专家复核的记录。" },
      { stem: "Participants are more likely to stay when projects share outcomes with them.", answer: "E", explanation: "E 段指出看见自身贡献能维持参与度。" },
    ],
  },
  {
    id: "ai-c6-matching-productive-pause", exam: "CET-6", title: "AI 原创 · 六级匹配 · 有价值的停顿", section: "长篇阅读匹配", sectionKey: "matching", difficulty: 3,
    directions: "阅读 A—F 六个段落，为每个题干选择信息所在段落。",
    context: `The productive value of pausing\n\nA) Modern work often treats immediate response as evidence of commitment. Yet speed can hide the difference between reacting to a message and solving the problem behind it.\n\nB) A pause is not necessarily inactivity. During complex work, stepping away allows attention to shift, which can reveal assumptions that remained invisible under continuous effort.\n\nC) Breaks are least useful when they are filled with new streams of information. Moving from a difficult report to dozens of social-media updates changes the task without giving the mind genuine rest.\n\nD) Teams can build reflection into their routines. One design group waits a day between presenting early ideas and choosing among them, preventing the most confident speaker from determining the decision immediately.\n\nE) Delayed decisions also carry risks. When feedback is urgent or easily reversible action is possible, waiting may waste information and opportunity. Pausing should be purposeful, not automatic.\n\nF) The useful question is therefore not whether people should work faster or slower. It is which parts of a task benefit from momentum and which require distance before judgment.`,
    wordBank: "ABCDEF".split("").map((label) => [label, `Paragraph ${label}`] as [string, string]),
    rows: [
      { stem: "Responding quickly may be confused with addressing the real issue.", answer: "A", explanation: "A 段区分了快速反应和真正解决问题。" },
      { stem: "Distance from a demanding task can expose unnoticed beliefs.", answer: "B", explanation: "B 段说明离开复杂任务可显露隐含假设。" },
      { stem: "Consuming other information may prevent a break from being restorative.", answer: "C", explanation: "C 段指出信息流只是换任务，并未真正休息。" },
      { stem: "A waiting period can limit the influence of dominant individuals.", answer: "D", explanation: "D 段的团队隔天决策，避免最自信的人立即主导。" },
      { stem: "Reflection should not delay action in every situation.", answer: "E", explanation: "E 段强调紧急或可逆行动时等待可能有害。" },
    ],
  },
];

const readingSets: ChoiceSet[] = [
  {
    id: "ai-c4-reading-benches", exam: "CET-4", title: "AI 原创 · 四级阅读 · 长椅与社区联系", section: "仔细阅读", sectionKey: "reading", difficulty: 1,
    directions: "阅读短文，选择最符合原文的答案。",
    context: `Public benches appear simple, but their placement can influence how people experience a neighborhood. A bench beside a busy road may technically provide a seat, yet noise and exhaust make it unpleasant. By contrast, a bench near a playground, market, or shaded walking path gives people a reason to remain in a shared space. Older residents can rest during a journey, parents can watch children, and strangers may begin brief conversations.\n\nDesigners once treated benches mainly as objects that had to be strong and easy to maintain. Many cities now consider them part of social infrastructure. This does not mean that adding seats automatically creates a community. The surrounding route must feel safe, and the seat must face something worth observing. Maintenance also communicates whether a place is valued. A damaged bench left unrepaired may discourage use more than having no bench at all.\n\nThe lesson is that small public objects work through relationships. Their value depends on where they are, who can reach them, and what activities happen nearby.`,
    rows: [
      { stem: "Why may a bench beside a busy road be little used?", answer: "B", explanation: "原文指出噪声和尾气会让这种位置令人不适。", options: [["A", "It is too easy to maintain."], ["B", "Noise and exhaust make the location unpleasant."], ["C", "Parents prefer to stand near roads."], ["D", "It faces too many public activities."]] },
      { stem: "What can a well-placed bench help older residents do?", answer: "A", explanation: "长椅可让老年人在途中休息。", options: [["A", "Rest during a journey."], ["B", "Repair public facilities."], ["C", "Avoid every shared space."], ["D", "Supervise city designers."]] },
      { stem: "How has the view of benches changed in many cities?", answer: "D", explanation: "城市开始把长椅视为社会基础设施的一部分。", options: [["A", "They are now built only for children."], ["B", "They are considered private property."], ["C", "Their strength is no longer important."], ["D", "They are seen as part of social infrastructure."]] },
      { stem: "What does an unrepaired bench communicate?", answer: "C", explanation: "维护状况会传达空间是否被重视，破损不修会劝退使用者。", options: [["A", "The route is shorter than expected."], ["B", "The bench is historically important."], ["C", "The place may not be valued."], ["D", "The market is about to close."]] },
      { stem: "What is the passage mainly about?", answer: "B", explanation: "全文强调公共设施的价值依赖位置、可达性和周边活动。", options: [["A", "Why cities should remove old street furniture."], ["B", "How the context of a bench shapes its public value."], ["C", "Why strangers avoid speaking in markets."], ["D", "How to manufacture stronger benches."]] },
    ],
  },
  {
    id: "ai-c4-reading-repairability", exam: "CET-4", title: "AI 原创 · 四级阅读 · 可维修的电子产品", section: "仔细阅读", sectionKey: "reading", difficulty: 2,
    directions: "阅读短文，选择最符合原文的答案。",
    context: `When an electronic device breaks, the decision to repair it is often made before anyone examines the damage. If the case is sealed, replacement parts are unavailable, or instructions are hidden, repair becomes expensive and uncertain. Consumers may then replace a device even when only a small component has failed.\n\nSome manufacturers are changing this pattern. They design products with standard screws, label internal parts, and sell batteries separately. These choices do not make every repair easy, but they reduce the knowledge and tools required for common problems. Repair information also helps independent shops estimate costs before opening a device.\n\nCritics argue that repairable products may be slightly thicker or cost more at first. Supporters respond that purchase price is only one part of cost. A device that lasts longer can save money and reduce waste over time. The real comparison, therefore, is not between two prices on the day of purchase. It is between two possible lifetimes.`,
    rows: [
      { stem: "Why do consumers sometimes replace devices with minor faults?", answer: "C", explanation: "密封外壳、缺少配件和说明使维修昂贵且不确定。", options: [["A", "They always prefer thicker products."], ["B", "Independent shops refuse every repair."], ["C", "The product design makes repair difficult."], ["D", "Small components are more valuable than devices."]] },
      { stem: "What is one feature of a more repairable product?", answer: "A", explanation: "原文列举了标准螺丝、部件标记和单独售卖电池。", options: [["A", "It uses standard screws."], ["B", "It hides all internal labels."], ["C", "It has no replaceable battery."], ["D", "It can only be opened by its maker."]] },
      { stem: "How does repair information help independent shops?", answer: "D", explanation: "它让维修店在拆机前更准确估算费用。", options: [["A", "It allows them to manufacture phones."], ["B", "It guarantees that every repair is simple."], ["C", "It removes the need for replacement parts."], ["D", "It helps them estimate costs in advance."]] },
      { stem: "What concern do critics raise?", answer: "B", explanation: "批评者认为可维修产品可能更厚或初始价格更高。", options: [["A", "Repairable devices create more waste."], ["B", "They may cost more when first purchased."], ["C", "Their batteries last forever."], ["D", "They require no special design."]] },
      { stem: "What comparison does the author consider most meaningful?", answer: "C", explanation: "作者主张比较产品整个使用寿命，而非只比购买当日价格。", options: [["A", "The number of shops in two cities."], ["B", "The thickness of all electronic devices."], ["C", "The total value over different product lifetimes."], ["D", "The price of screws and batteries."]] },
    ],
  },
  {
    id: "ai-c6-reading-scheduling", exam: "CET-6", title: "AI 原创 · 六级阅读 · 算法排班与自主性", section: "仔细阅读", sectionKey: "reading", difficulty: 2,
    directions: "阅读短文，选择最符合原文的答案。",
    context: `Many service companies now use software to predict customer demand and assign employee shifts. The systems can reduce periods of overstaffing and help managers respond to changing patterns. Efficiency, however, depends on what the system is designed to optimize. A schedule that perfectly matches expected demand may still create unstable lives for workers if shifts change with little warning.\n\nSome firms have tried to solve this tension by adding employee preferences to the scheduling model. Workers can mark unavailable times, request a minimum number of hours, or exchange shifts through an app. These features provide flexibility, but they do not automatically create control. If rejecting a suggested shift quietly reduces future hours, the apparent choice is not a meaningful one.\n\nA better measure of scheduling quality includes both operational performance and predictability for workers. This may require companies to accept a small amount of unused capacity in exchange for earlier notice and more stable income. In other words, the most efficient schedule on paper may not be the most effective schedule for the organization as a whole.`,
    rows: [
      { stem: "What can scheduling software help companies reduce?", answer: "A", explanation: "软件可以减少人员配置过多的时段。", options: [["A", "Periods with more staff than needed."], ["B", "All changes in customer demand."], ["C", "Employees' need for stable income."], ["D", "The number of services customers use."]] },
      { stem: "What problem may remain in a demand-matched schedule?", answer: "C", explanation: "频繁临时变动会让员工生活不稳定。", options: [["A", "Managers receive too much notice."], ["B", "Workers are never given enough hours."], ["C", "Employees may face unpredictable shifts."], ["D", "Customer demand becomes impossible to estimate."]] },
      { stem: "Why might the option to reject a shift be meaningless?", answer: "B", explanation: "如果拒绝会暗中导致未来工时减少，选择就不真实。", options: [["A", "The app cannot display working hours."], ["B", "Rejecting it may lead to a hidden penalty."], ["C", "Every shift can be exchanged freely."], ["D", "Workers prefer managers to make all choices."]] },
      { stem: "What trade-off does the author consider reasonable?", answer: "D", explanation: "企业可接受少量闲置能力，以换取更早通知和稳定收入。", options: [["A", "Lower demand in exchange for more software."], ["B", "Fewer workers in exchange for longer shifts."], ["C", "Less information in exchange for more control."], ["D", "Some unused capacity in exchange for predictability."]] },
      { stem: "What is the author's main argument?", answer: "C", explanation: "排班质量不能只看纸面效率，还要考虑员工可预测性和组织整体效果。", options: [["A", "Algorithms should replace every manager."], ["B", "Customer demand should be ignored."], ["C", "Scheduling efficiency must include worker stability."], ["D", "Employees should create schedules without software."]] },
    ],
  },
  {
    id: "ai-c6-reading-uncertainty", exam: "CET-6", title: "AI 原创 · 六级阅读 · 如何表达不确定性", section: "仔细阅读", sectionKey: "reading", difficulty: 3,
    directions: "阅读短文，选择最符合原文的答案。",
    context: `Public communication often rewards certainty. A confident statement is easier to repeat than an explanation containing probabilities, limits, and competing interpretations. Yet in science and policy, removing uncertainty can make information less accurate precisely when audiences most need to judge risk.\n\nThe solution is not to surround every claim with technical qualifications. Too much detail can hide the central message. Effective communicators distinguish between uncertainty that affects the decision and uncertainty that is merely part of the background. They may explain, for example, that several models predict the same direction of change even though they disagree about its exact size.\n\nTrust also depends on whether revisions are treated as evidence of failure. When new data lead to an updated estimate, audiences may believe the earlier statement was dishonest. Communicators can reduce this reaction by explaining in advance what evidence would cause a conclusion to change. Revision then becomes part of the method rather than an embarrassing exception. Honest uncertainty does not ask the public to abandon judgment; it gives people better conditions for exercising it.`,
    rows: [
      { stem: "Why are confident statements often favored in public communication?", answer: "B", explanation: "确定的表达比带概率和限制的解释更容易传播。", options: [["A", "They are always scientifically correct."], ["B", "They are easier to repeat."], ["C", "They contain more technical detail."], ["D", "They eliminate the need for judgment."]] },
      { stem: "What risk comes from removing uncertainty?", answer: "D", explanation: "删去不确定性可能在关键时刻降低信息准确性。", options: [["A", "Audiences will learn too much about models."], ["B", "Policies will never be revised."], ["C", "The central message will become longer."], ["D", "Information may become less accurate."]] },
      { stem: "Which uncertainty should communicators emphasize?", answer: "A", explanation: "应突出真正影响决策的不确定性。", options: [["A", "Uncertainty that changes the decision."], ["B", "Every technical limitation in equal detail."], ["C", "Only disagreement about exact wording."], ["D", "Background uncertainty with no practical effect."]] },
      { stem: "How can communicators make later revisions less damaging to trust?", answer: "C", explanation: "提前说明哪些新证据会改变结论，可让修订成为方法的一部分。", options: [["A", "By refusing to publish early estimates."], ["B", "By presenting every estimate as final."], ["C", "By stating what evidence would change the conclusion."], ["D", "By avoiding any mention of new data."]] },
      { stem: "What does the author believe honest uncertainty provides?", answer: "B", explanation: "诚实的不确定性为公众作判断提供更好的条件。", options: [["A", "A reason to stop making decisions."], ["B", "Better conditions for public judgment."], ["C", "Proof that all models are equally useful."], ["D", "A replacement for a clear central message."]] },
    ],
  },
];

const subjectiveSets: ApprovedAiPracticeQuestion[] = [
  makeWritingSet({ id: "ai-c4-translation-community-library", exam: "CET-4", title: "AI 原创 · 四级翻译 · 社区图书馆", sectionKey: "translation", difficulty: 1, directions: "请将整段中文译成英语；建议用时 25 分钟。", stem: "请将下面段落译成英语：近年来，许多社区图书馆不仅提供图书借阅服务，还开设讲座、亲子阅读和数字技能课程。这些活动为居民创造了交流和学习的空间，也帮助老年人更方便地使用智能设备。为了满足不同人群的需要，一些图书馆延长了周末开放时间，并邀请志愿者参与服务。", explanation: "参考要点：not only provide book-lending services；offer lectures and digital-skills courses；create a space for communication and learning；extend weekend opening hours；invite volunteers to participate。" }),
  makeWritingSet({ id: "ai-c4-translation-green-travel", exam: "CET-4", title: "AI 原创 · 四级翻译 · 绿色出行", sectionKey: "translation", difficulty: 2, directions: "请将整段中文译成英语；建议用时 25 分钟。", stem: "请将下面段落译成英语：随着城市公共交通不断完善，越来越多的人选择乘坐地铁、公交车或骑自行车上班。绿色出行不仅可以减少交通拥堵和空气污染，也有助于培养更加健康的生活方式。许多城市正在建设更多自行车道，并通过实时信息服务帮助乘客合理安排出行时间。", explanation: "参考要点：with the continuous improvement of public transport；choose to commute by subway, bus or bicycle；reduce traffic congestion and air pollution；build more bicycle lanes；real-time information services。" }),
  makeWritingSet({ id: "ai-c4-writing-shared-study-room", exam: "CET-4", title: "AI 原创 · 四级写作 · 共享自习室", sectionKey: "writing", difficulty: 1, directions: "写作时间 30 分钟，建议 120—180 词。", stem: "Suppose your university is collecting opinions on whether unused classrooms should be opened as shared study rooms in the evening. Write an essay to express your view.", explanation: "自评清单：观点明确；说明至少两个好处或风险；提出一项可执行的管理建议；结构完整；语言准确。" }),
  makeWritingSet({ id: "ai-c4-writing-digital-notes", exam: "CET-4", title: "AI 原创 · 四级写作 · 电子笔记", sectionKey: "writing", difficulty: 2, directions: "写作时间 30 分钟，建议 120—180 词。", stem: "Your college newspaper is discussing whether digital note-taking improves learning. Write an essay stating your position and supporting it with reasons and examples.", explanation: "自评清单：给出清晰立场；讨论效率、记忆或分心中的至少两点；包含具体例子；结尾回应主题。" }),
  makeWritingSet({ id: "ai-c6-translation-public-data", exam: "CET-6", title: "AI 原创 · 六级翻译 · 公共数据开放", sectionKey: "translation", difficulty: 2, directions: "请将整段中文译成英语；建议用时 30 分钟。", stem: "请将下面段落译成英语：近年来，一些城市开始向公众开放交通、环境和公共设施等数据。研究人员可以利用这些数据分析城市运行情况，企业也能据此开发便民服务。然而，数据开放并不意味着可以忽视隐私保护。有关部门需要明确使用规则，并对可能涉及个人信息的内容进行妥善处理。", explanation: "参考要点：make data on transport and the environment available to the public；analyze how cities operate；develop convenient public services；does not mean privacy protection can be ignored；establish clear rules for use。" }),
  makeWritingSet({ id: "ai-c6-translation-cultural-restoration", exam: "CET-6", title: "AI 原创 · 六级翻译 · 文化遗产修复", sectionKey: "translation", difficulty: 3, directions: "请将整段中文译成英语；建议用时 30 分钟。", stem: "请将下面段落译成英语：文化遗产修复是一项需要耐心和专业判断的工作。修复人员不仅要了解传统材料和工艺，还要借助现代技术记录文物的状态。修复的目的并不是让文物看起来像全新的一样，而是在尽可能保留历史信息的同时，延长其保存时间，使后人仍能从中了解过去。", explanation: "参考要点：require patience and professional judgment；traditional materials and techniques；record the condition with modern technology；not intended to make an object look brand-new；preserve historical information。" }),
  makeWritingSet({ id: "ai-c6-writing-ai-feedback", exam: "CET-6", title: "AI 原创 · 六级写作 · AI 学习反馈", sectionKey: "writing", difficulty: 2, directions: "写作时间 30 分钟，建议不少于 150 词。", stem: "Some universities are considering the use of AI systems to provide students with immediate feedback on draft assignments. Write an essay discussing the benefits, risks, and conditions for responsible use.", explanation: "自评清单：平衡讨论即时反馈与错误依赖；提出教师监督、隐私或透明度条件；论证连贯；结论明确。" }),
  makeWritingSet({ id: "ai-c6-writing-campus-data", exam: "CET-6", title: "AI 原创 · 六级写作 · 校园数据决策", sectionKey: "writing", difficulty: 3, directions: "写作时间 30 分钟，建议不少于 150 词。", stem: "A university plans to use anonymous data about library visits, classroom occupancy, and campus transport to improve services. Write an essay evaluating this proposal and explaining what safeguards are necessary.", explanation: "自评清单：说明数据决策的潜在价值；讨论匿名化、用途限制和知情透明；给出具体保障措施；避免只列观点不分析。" }),
];

// ---- 去除答案位置规律 ----
// 批量生成的题目曾经每套答案都是 A、B、C、D、A（听力 / 阅读）或 A、B、C、D、E（匹配），可以不读题直接猜中。
// 这里按题目 id 做固定的伪随机重排：同一道题每次得到的顺序相同，线上数据库用 scripts/practice-sync.sql 同步。
function seededOrder(seedText: string, length: number, attempt = 0): number[] {
  let state = 2166136261;
  for (const char of `${seedText}#${attempt}`) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  const order = Array.from({ length }, (_, index) => index);
  for (let index = length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const swap = state % (index + 1);
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

function hasPositionPattern(answers: string[], optionCount: number): boolean {
  if (answers.length < 3) return false;
  const steps = answers.slice(1).map((answer, index) => (answer.charCodeAt(0) - answers[index].charCodeAt(0) + optionCount) % optionCount);
  return steps.every((step) => step === steps[0]) || steps.filter((step) => step === 1).length > steps.length / 2;
}

function removeAnswerPositionPatterns(questions: ApprovedAiPracticeQuestion[]): ApprovedAiPracticeQuestion[] {
  const groups = new Map<string, ApprovedAiPracticeQuestion[]>();
  for (const question of questions) {
    const key = `${question.exam}|${question.sectionKey}|${question.setTitle}`;
    groups.set(key, [...(groups.get(key) ?? []), question]);
  }
  const replaced = new Map<string, ApprovedAiPracticeQuestion>();
  const matchingSequences = new Set<string>();
  for (const [key, group] of groups) {
    const section = group[0].sectionKey;
    if (section !== "listening" && section !== "reading" && section !== "matching") continue;
    if (group.some((question) => !question.options?.length)) continue;
    const optionCount = group[0].options.length;
    if (section !== "matching" && !hasPositionPattern(group.map((question) => question.answer), optionCount)) continue;
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      let candidate: ApprovedAiPracticeQuestion[];
      if (section === "matching") {
        // 段落顺序承载文章逻辑，不能动；改为打乱“题目”的先后顺序（题号 id 不变，题干 / 答案 / 解析整体换位）。
        const order = seededOrder(key, group.length, attempt);
        candidate = group.map((slot, index) => {
          const source = group[order[index]];
          const number = slot.stem.match(/^\d+\./)?.[0] ?? "";
          return { ...slot, stem: source.stem.replace(/^\d+\./, number), answer: source.answer, explanation: source.explanation };
        });
      } else {
        // 听力 / 阅读：逐题打乱四个选项的位置，答案字母随之更新（解析里不引用选项字母）。
        candidate = group.map((question) => {
          const order = seededOrder(question.id, question.options.length, attempt);
          const options = order.map((source, index) => ({ label: question.options[index].label, content: question.options[source].content }));
          const correct = question.options.find((option) => option.label === question.answer)?.content;
          return { ...question, options, answer: options.find((option) => option.content === correct)?.label ?? question.answer };
        });
      }
      const answers = candidate.map((question) => question.answer);
      const sequenceKey = `${group[0].exam}:${answers.join("")}`;
      const ascendingPair = section === "matching" && answers.some((answer, index) => index > 0 && answer.charCodeAt(0) === answers[index - 1].charCodeAt(0) + 1);
      if (!hasPositionPattern(answers, optionCount) && !ascendingPair && (section !== "matching" || !matchingSequences.has(sequenceKey))) {
        if (section === "matching") matchingSequences.add(sequenceKey);
        candidate.forEach((question) => replaced.set(question.id, question));
        break;
      }
    }
    if (section === "matching" && !replaced.has(group[0].id)) throw new Error(`Unable to shuffle matching set: ${key}`);
  }
  return questions.map((question) => replaced.get(question.id) ?? question);
}

export const approvedAiQuestions: ApprovedAiPracticeQuestion[] = removeAnswerPositionPatterns([
  ...listeningSets.flatMap(makeChoiceSet),
  ...clozeSets.flatMap(makeChoiceSet),
  ...matchingSets.flatMap(makeChoiceSet),
  ...readingSets.flatMap(makeChoiceSet),
  ...subjectiveSets,
  ...expandedAiQuestions,
  ...volume3AiQuestions,
  ...examPracticeQuestions,
]);

const approvedAiQuestionsById = new Map(approvedAiQuestions.map((question) => [question.id, question]));

export function findApprovedAiQuestion(id: string) {
  return approvedAiQuestionsById.get(id);
}

export function auditApprovedAiBank(questions: ApprovedAiPracticeQuestion[]) {
  const errors: string[] = [];
  const ids = new Set<string>();
  const sets = new Map<string, ApprovedAiPracticeQuestion[]>();
  for (const question of questions) {
    if (ids.has(question.id)) errors.push(`duplicate id: ${question.id}`);
    ids.add(question.id);
    if (question.contentOrigin !== "ai-original" || question.reviewStatus !== "approved") errors.push(`unapproved question: ${question.id}`);
    if (!question.setTitle.includes("AI 原创") || question.setTitle.includes("真题")) errors.push(`invalid title: ${question.setTitle}`);
    if (question.sourceMaterialId || question.sourceImages?.length || question.audioSrc) errors.push(`material-linked AI question: ${question.id}`);
    if (question.explanation.trim().length < 12) errors.push(`short explanation: ${question.id}`);
    if (question.answerMode !== "self-check") {
      const matchingOptions = question.options.filter((option) => option.label === question.answer);
      if (matchingOptions.length !== 1) errors.push(`answer mismatch: ${question.id}`);
      if (new Set(question.options.map((option) => option.label)).size !== question.options.length) errors.push(`duplicate option label: ${question.id}`);
      if (new Set(question.options.map((option) => option.content)).size !== question.options.length) errors.push(`duplicate option content: ${question.id}`);
    }
    if (["cloze", "matching", "reading"].includes(question.sectionKey) && (question.context?.length ?? 0) < 180) errors.push(`incomplete context: ${question.id}`);
    if (question.sectionKey === "listening" && (question.transcript?.length ?? 0) < 180) errors.push(`incomplete transcript: ${question.id}`);
    const key = `${question.exam}:${question.sectionKey}:${question.setTitle}`;
    sets.set(key, [...(sets.get(key) ?? []), question]);
  }
  for (const exam of ["CET-4", "CET-6"] as const) {
    for (const section of ["listening", "cloze", "matching", "reading", "translation", "writing"] as const) {
      if (!questions.some((question) => question.exam === exam && question.sectionKey === section)) errors.push(`missing section: ${exam}:${section}`);
    }
  }
  for (const [key, items] of sets) {
    const section = items[0].sectionKey;
    if (section === "cloze") {
      const options = new Set(items[0].options.map((option) => option.content.trim().toLowerCase()));
      for (const item of items) {
        for (const match of (item.context ?? "").matchAll(/\[(\d+)\][\s\p{P}]*([a-z]+(?:['’-][a-z]+)*)/giu)) {
          if (options.has(match[2].toLowerCase())) errors.push(`option immediately after blank: ${item.id} [${match[1]}] ${match[2]}`);
        }
      }
    }
    if (section === "matching" && hasPositionPattern(items.map((item) => item.answer), items[0].options.length)) errors.push(`patterned matching answers: ${key}`);
    const expected = items[0].reviewBatch === EXAM_PRACTICE_BATCH
      ? examPracticeSetSizes.get(items[0].id.replace(/-\d+$/, ""))
      : section === "translation" || section === "writing" ? 1 : 5;
    if (items.length !== expected) errors.push(`incomplete set: ${key} (${items.length}/${expected})`);
  }
  if (errors.length) throw new Error(`AI practice bank audit failed:\n${errors.join("\n")}`);
  return { total: questions.length, setCount: sets.size, reviewBatch: REVIEW_BATCH };
}

export const approvedAiAudit = auditApprovedAiBank(approvedAiQuestions);
